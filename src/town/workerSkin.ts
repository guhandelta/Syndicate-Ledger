import * as THREE from 'three';
import type { Outfit, WorkerExpression } from './workerActions';

/**
 * Painterly 512x512 procedural character texture atlas for shop workers.
 * Matches the warm illustrated art style of Port Calder's shops and main cast.
 *
 * UV layout (u in 0..1, v in 0..1 where v=1 is canvas top y=0):
 *   Top-left     (u 0.00..0.50, v 0.50..1.00) -> Head & Face (equirectangular, front +Z at u = 0.25)
 *   Top-right    (u 0.50..1.00, v 0.50..1.00) -> Upper Torso & Sleeves (front at u = 0.75)
 *   Bottom-left  (u 0.00..0.50, v 0.00..0.50) -> Lower Body / Trousers / Saree Skirt & Shoes
 *   Bottom-right (u 0.50..1.00, v 0.00..0.50) -> Bare Skin (Neck, Forearms, Hands, Ankles) & Accents
 */

function makeRng(seed: number) {
  let a = Math.floor(seed * 9301 + 49297) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const css = (c: number) => `#${(c & 0xffffff).toString(16).padStart(6, '0')}`;
const shade = (c: number, k: number) => {
  const ch = (s: number) => Math.max(0, Math.min(255, Math.round(((c >> s) & 255) * k)));
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};

export function makeWorkerAtlas(o: Outfit, skinHex: number, seed: number): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext?.('2d');
  if (!g) return null;

  const rnd = makeRng(seed + 101);
  const woman = !!o.skirt;

  // Fill entire canvas with warm base skin so UV seams never bleed black
  g.fillStyle = css(skinHex);
  g.fillRect(0, 0, 512, 512);

  paintHeadFace(g, o, skinHex, woman, rnd);
  paintUpperClothing(g, o, woman, rnd);
  paintLowerClothing(g, o, woman, rnd);
  paintBareSkin(g, skinHex, rnd);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Top-left quadrant (x: 0..256, y: 0..256): illustrated painterly head & face. Front (+Z) is centered at x = 128. */
function paintHeadFace(g: CanvasRenderingContext2D, o: Outfit, skinHex: number, woman: boolean, rnd: () => number) {
  g.save();
  g.beginPath();
  g.rect(0, 0, 256, 256);
  g.clip();

  // Warm sculpted base skin gradient (forehead sunlit -> jaw/neck ambient shadow)
  const bg = g.createLinearGradient(0, 0, 0, 256);
  bg.addColorStop(0, css(shade(skinHex, 1.12)));
  bg.addColorStop(0.45, css(skinHex));
  bg.addColorStop(0.82, css(shade(skinHex, 0.88)));
  bg.addColorStop(1, css(shade(skinHex, 0.72)));
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);

  // Subtle side-of-head & temple shading for 3D roundness
  const sideGrad = g.createLinearGradient(0, 0, 256, 0);
  sideGrad.addColorStop(0, 'rgba(30,16,8,0.22)');
  sideGrad.addColorStop(0.28, 'rgba(30,16,8,0)');
  sideGrad.addColorStop(0.5, 'rgba(255,235,210,0.08)');
  sideGrad.addColorStop(0.72, 'rgba(30,16,8,0)');
  sideGrad.addColorStop(1, 'rgba(30,16,8,0.22)');
  g.fillStyle = sideGrad;
  g.fillRect(0, 0, 256, 256);

  // Hairline & back-of-head hair coverage
  g.fillStyle = css(o.hair);
  g.fillRect(0, 0, 256, 68);
  // Sides & back hair (x < 68 and x > 188)
  g.fillRect(0, 62, 66, 136);
  g.fillRect(190, 62, 66, 136);
  // Soft rounded hairline over forehead
  const hairlineY = o.hairStyle === 'receding' ? 62 : 76;
  g.beginPath();
  g.moveTo(64, 66);
  g.quadraticCurveTo(128, hairlineY + 14, 192, 66);
  g.lineTo(192, 40);
  g.lineTo(64, 40);
  g.closePath();
  g.fill();

  // Soft cheek warmth (subsurface scattering feel)
  for (const cx of [100, 156]) {
    const blush = g.createRadialGradient(cx, 152, 2, cx, 152, 22);
    blush.addColorStop(0, woman ? 'rgba(188,78,66,0.28)' : 'rgba(165,72,56,0.16)');
    blush.addColorStop(1, 'rgba(165,72,56,0)');
    g.fillStyle = blush;
    g.beginPath();
    g.arc(cx, 152, 22, 0, Math.PI * 2);
    g.fill();
  }

  // Painted nose bridge highlight & soft under-nose shadow
  const noseW = o.nose === 'broad' ? 11 : o.nose === 'button' ? 7 : 8;
  g.fillStyle = 'rgba(255,236,214,0.16)';
  g.beginPath();
  g.ellipse(128, 138, noseW * 0.45, 16, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(38,20,10,0.26)';
  g.beginPath();
  g.ellipse(128, 156, noseW, 4.5, 0, 0, Math.PI * 2);
  g.fill();
  // Nostrils
  g.fillStyle = 'rgba(28,14,8,0.42)';
  g.beginPath();
  g.ellipse(128 - noseW * 0.55, 155, 2.6, 1.8, -0.2, 0, Math.PI * 2);
  g.ellipse(128 + noseW * 0.55, 155, 2.6, 1.8, 0.2, 0, Math.PI * 2);
  g.fill();

  // Painted expressive eyes (almond sclera, shaded iris, pupil, lash line, catchlights)
  const expr: WorkerExpression = o.expression;
  for (const side of [-1, 1]) {
    const ex = 128 + side * 22;
    const ey = 124;

    // Soft eye socket ambient shadow
    const sock = g.createRadialGradient(ex, ey, 3, ex, ey, 16);
    sock.addColorStop(0, 'rgba(42,22,12,0.28)');
    sock.addColorStop(1, 'rgba(42,22,12,0)');
    g.fillStyle = sock;
    g.beginPath();
    g.arc(ex, ey, 16, 0, Math.PI * 2);
    g.fill();

    // Almond sclera
    g.fillStyle = '#f5f1e8';
    g.beginPath();
    g.moveTo(ex - 11, ey + 1);
    g.quadraticCurveTo(ex, ey - 8, ex + 11, ey + 1);
    g.quadraticCurveTo(ex, ey + 7, ex - 11, ey + 1);
    g.closePath();
    g.fill();

    // Iris + pupil + catchlight
    const irisGrad = g.createRadialGradient(ex, ey + 1, 1, ex, ey, 6);
    irisGrad.addColorStop(0, '#4a2e1b');
    irisGrad.addColorStop(1, '#1a110c');
    g.fillStyle = irisGrad;
    g.beginPath();
    g.arc(ex, ey, 5.4, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = '#0a0807';
    g.beginPath();
    g.arc(ex, ey, 2.7, 0, Math.PI * 2);
    g.fill();

    // Crisp specular catchlight
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(ex - 1.8, ey - 1.8, 1.6, 0, Math.PI * 2);
    g.fill();

    // Upper eyelid crease & lash line
    g.strokeStyle = '#18110d';
    g.lineWidth = woman ? 2.6 : 2.1;
    g.beginPath();
    g.moveTo(ex - 11.5, ey + 1);
    g.quadraticCurveTo(ex, ey - 8.5, ex + 11.5, ey + 1);
    g.stroke();

    // Eyebrow angled by expression
    const tilt = expr === 'cheerful' ? -2.5 : expr === 'focused' ? 3.5 : expr === 'stern' ? 4.5 : expr === 'poised' ? -1 : -1.5;
    g.strokeStyle = css(o.hair);
    g.lineWidth = woman ? 3.2 : 4.2;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(ex - side * 12, ey - 13 - tilt * 0.5);
    g.quadraticCurveTo(ex, ey - 17, ex + side * 11, ey - 12 + tilt);
    g.stroke();
  }

  // Traditional bindi / pottu
  if (o.bindi) {
    g.fillStyle = css(o.bindi);
    g.beginPath();
    g.ellipse(128, 108, 3.2, 4.2, 0, 0, Math.PI * 2);
    g.fill();
  }

  // Stubble or full beard shading along the jawline
  if (o.stubble || o.beard) {
    const bAlpha = o.beard ? 0.85 : 0.28;
    const bGrad = g.createLinearGradient(0, 158, 0, 214);
    bGrad.addColorStop(0, `rgba(26,20,16,${bAlpha * 0.3})`);
    bGrad.addColorStop(0.35, `rgba(26,20,16,${bAlpha})`);
    bGrad.addColorStop(1, `rgba(26,20,16,${bAlpha})`);
    g.fillStyle = bGrad;
    g.beginPath();
    g.moveTo(82, 154);
    g.quadraticCurveTo(128, 174, 174, 154);
    g.lineTo(178, 218);
    g.lineTo(78, 218);
    g.closePath();
    g.fill();
  }

  // Painted sculpted lips with expression
  const smileY = expr === 'cheerful' ? -5 : expr === 'relaxed' ? -2.5 : expr === 'stern' ? 3 : 0;
  const mouthW = expr === 'cheerful' ? 16 : 13;
  // Upper & lower lip fill
  g.fillStyle = css(shade(skinHex, woman ? 0.72 : 0.75));
  g.beginPath();
  g.moveTo(128 - mouthW, 176 + smileY);
  g.quadraticCurveTo(128, 172, 128 + mouthW, 176 + smileY);
  g.quadraticCurveTo(128, 186, 128 - mouthW, 176 + smileY);
  g.closePath();
  g.fill();
  // Lip parting line
  g.strokeStyle = css(shade(skinHex, 0.45));
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(128 - mouthW, 176 + smileY);
  g.quadraticCurveTo(128, 178 - smileY * 0.25, 128 + mouthW, 176 + smileY);
  g.stroke();

  // Painted moustache detail to reinforce the sculpted moustache
  if (o.moustache) {
    g.fillStyle = css(o.hair);
    g.beginPath();
    g.moveTo(128, 162);
    g.quadraticCurveTo(110, 160, 102, 172);
    g.quadraticCurveTo(116, 170, 128, 168);
    g.quadraticCurveTo(140, 170, 154, 172);
    g.quadraticCurveTo(146, 160, 128, 162);
    g.fill();
  }

  // Elder age lines & laugh creases
  if (o.ageLines) {
    g.strokeStyle = 'rgba(38,20,10,0.28)';
    g.lineWidth = 1.5;
    for (const fy of [92, 98]) {
      g.beginPath();
      g.moveTo(106, fy);
      g.quadraticCurveTo(128, fy - 2, 150, fy);
      g.stroke();
    }
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(128 + side * 16, 152);
      g.quadraticCurveTo(128 + side * 22, 166, 128 + side * 18, 180);
      g.stroke();
    }
  }

  // Fine painterly skin grain
  for (let i = 0; i < 240; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,245,230,0.035)' : 'rgba(24,12,6,0.045)';
    g.fillRect(rnd() * 256, rnd() * 256, 2, 2);
  }

  g.restore();
}

/** Top-right quadrant (x: 256..512, y: 0..256): painterly shirt / blouse / apron / saree pallu. Front center is x = 384. */
function paintUpperClothing(g: CanvasRenderingContext2D, o: Outfit, woman: boolean, rnd: () => number) {
  g.save();
  g.beginPath();
  g.rect(256, 0, 256, 256);
  g.clip();

  // Base woven cloth with top-to-bottom ambient occlusion
  const cloth = g.createLinearGradient(0, 0, 0, 256);
  cloth.addColorStop(0, css(shade(o.top, 1.08)));
  cloth.addColorStop(0.5, css(o.top));
  cloth.addColorStop(1, css(shade(o.top, 0.78)));
  g.fillStyle = cloth;
  g.fillRect(256, 0, 256, 256);

  // Subtle woven linen grain
  for (let y = 0; y < 256; y += 4) {
    g.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.035)';
    g.fillRect(256, y, 256, 1.5);
  }
  for (let x = 256; x < 512; x += 6) {
    g.fillStyle = 'rgba(0,0,0,0.025)';
    g.fillRect(x, 0, 1, 256);
  }

  // Painted fabric folds around waist and chest
  g.strokeStyle = 'rgba(20,16,14,0.16)';
  g.lineWidth = 3;
  for (const fy of [90, 140, 185, 222]) {
    g.beginPath();
    g.moveTo(270, fy);
    g.quadraticCurveTo(384, fy + (rnd() - 0.5) * 14, 498, fy);
    g.stroke();
  }

  if (woman) {
    // Saree blouse neckline + diagonal woven pallu with gold zari border
    g.fillStyle = css(shade(o.top, 0.76));
    g.beginPath();
    g.moveTo(310, 256);
    g.lineTo(405, 0);
    g.lineTo(448, 0);
    g.lineTo(366, 256);
    g.closePath();
    g.fill();

    // Gold zari trim stripe along the pallu edge
    g.strokeStyle = '#d4aa54';
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(314, 256);
    g.lineTo(408, 0);
    g.stroke();
  } else {
    // Collared shirt V-opening, button placket, buttons, and chest pocket
    g.fillStyle = css(shade(o.top, 0.84));
    g.fillRect(378, 36, 12, 210);
    // Buttons
    g.fillStyle = css(shade(o.top, 0.45));
    for (const by of [62, 102, 142, 182, 220]) {
      g.beginPath();
      g.arc(384, by, 3, 0, Math.PI * 2);
      g.fill();
    }
    // Left chest pocket
    g.strokeStyle = css(shade(o.top, 0.65));
    g.lineWidth = 2;
    g.strokeRect(410, 76, 30, 32);
    // Collar shadow
    g.fillStyle = 'rgba(18,14,10,0.22)';
    g.fillRect(256, 0, 256, 18);
  }

  // Painted apron front & tie straps if worn
  if (o.apron) {
    g.fillStyle = css(o.apron);
    g.fillRect(334, 68, 100, 188);
    g.strokeStyle = css(shade(o.apron, 0.65));
    g.lineWidth = 3;
    g.strokeRect(336, 70, 96, 184);
    // Apron pocket & neck straps
    g.strokeRect(354, 168, 60, 44);
    g.fillStyle = css(shade(o.apron, 0.85));
    g.fillRect(344, 0, 10, 72);
    g.fillRect(414, 0, 10, 72);
  }

  // Painted measuring tape draped around neck for tailor / suitMaker
  if (o.tape) {
    g.fillStyle = css(o.tape);
    g.fillRect(348, 0, 11, 188);
    g.fillRect(409, 0, 11, 188);
    g.fillStyle = '#22201a';
    for (let ty = 12; ty < 184; ty += 12) {
      g.fillRect(348, ty, 5, 2);
      g.fillRect(409, ty, 5, 2);
    }
  }

  // Waist belt band along the bottom of the upper torso
  if (!woman && !o.apron) {
    g.fillStyle = '#2a211a';
    g.fillRect(256, 234, 256, 22);
    g.fillStyle = '#b49452';
    g.fillRect(376, 237, 16, 16);
  }

  g.restore();
}

/** Bottom-left quadrant (x: 0..256, y: 256..512): trousers or pleated saree skirt with ornate zari hem. */
function paintLowerClothing(g: CanvasRenderingContext2D, o: Outfit, woman: boolean, rnd: () => number) {
  g.save();
  g.beginPath();
  g.rect(0, 256, 256, 256);
  g.clip();

  const grad = g.createLinearGradient(0, 256, 0, 512);
  grad.addColorStop(0, css(shade(o.bottom, 0.92)));
  grad.addColorStop(0.5, css(o.bottom));
  grad.addColorStop(1, css(shade(o.bottom, 0.72)));
  g.fillStyle = grad;
  g.fillRect(0, 256, 256, 256);

  if (woman) {
    // Vertical saree pleat shading
    for (let x = 0; x < 256; x += 16) {
      const pg = g.createLinearGradient(x, 0, x + 16, 0);
      pg.addColorStop(0, 'rgba(0,0,0,0.18)');
      pg.addColorStop(0.5, 'rgba(255,255,255,0.06)');
      pg.addColorStop(1, 'rgba(0,0,0,0.18)');
      g.fillStyle = pg;
      g.fillRect(x, 256, 16, 220);
    }
    // Ornate contrast zari hem border along bottom of saree
    g.fillStyle = css(shade(o.bottom, 0.55));
    g.fillRect(0, 466, 256, 46);
    g.fillStyle = '#d4aa54';
    g.fillRect(0, 466, 256, 5);
    g.fillRect(0, 496, 256, 4);
    for (let x = 8; x < 256; x += 16) {
      g.beginPath();
      g.moveTo(x, 475);
      g.lineTo(x + 5, 483);
      g.lineTo(x, 491);
      g.lineTo(x - 5, 483);
      g.closePath();
      g.fill();
    }
  } else {
    // Trouser fabric texture, side seams & subtle knee crease
    for (let i = 0; i < 320; i++) {
      g.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.04)';
      g.fillRect(rnd() * 256, 256 + rnd() * 256, 2, 3);
    }
    g.strokeStyle = 'rgba(0,0,0,0.22)';
    g.lineWidth = 2;
    for (const sx of [64, 192]) {
      g.beginPath();
      g.moveTo(sx, 256);
      g.lineTo(sx, 512);
      g.stroke();
    }
    // Subtle dark cuff at ankle
    g.fillStyle = 'rgba(0,0,0,0.18)';
    g.fillRect(0, 496, 256, 16);
  }

  g.restore();
}

/** Bottom-right quadrant (x: 256..512, y: 256..512): warm shaded bare skin for forearms, hands, neck, ankles. */
function paintBareSkin(g: CanvasRenderingContext2D, skinHex: number, rnd: () => number) {
  g.save();
  g.beginPath();
  g.rect(256, 256, 256, 256);
  g.clip();

  const grad = g.createLinearGradient(0, 256, 0, 512);
  grad.addColorStop(0, css(shade(skinHex, 1.06)));
  grad.addColorStop(0.55, css(skinHex));
  grad.addColorStop(1, css(shade(skinHex, 0.86)));
  g.fillStyle = grad;
  g.fillRect(256, 256, 256, 256);

  for (let i = 0; i < 200; i++) {
    g.fillStyle = rnd() > 0.5 ? 'rgba(255,240,220,0.04)' : 'rgba(30,15,8,0.05)';
    g.fillRect(256 + rnd() * 256, 256 + rnd() * 256, 2, 2);
  }
  g.restore();
}
