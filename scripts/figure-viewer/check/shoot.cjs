// Face check for a 3D cast member: run 'npx vite scripts/figure-viewer --port 5199' in one shell, then
// node scripts/figure-viewer/check/shoot.cjs out.png '[{"cam":0,"look":0.9,"label":"head turned"}]' [columns] [cast id]
// cam: camera angle round her (0 = in front); look: head turn; nod: extra head pitch; mood; dist; y (metres)
const { chromium } = require('playwright');
const fs = require('fs');
(async () => {
  const [out, specJson, colsArg, id] = process.argv.slice(2);
  const specs = JSON.parse(specJson);
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 420, height: 420 } });
  p.on('console', (m) => console.log('page:', m.text()));
  await p.goto(`http://localhost:5199/check/?id=${id || 'kavya'}`);
  await p.waitForFunction(() => window.ready, null, { timeout: 120000 });
  const urls = [];
  for (const s of specs) urls.push(await p.evaluate((s) => window.shot(s), s));
  const cols = +(colsArg || specs.length);
  const html = `<body style="margin:0;background:#fff;font:14px sans-serif"><div style="display:grid;grid-template-columns:repeat(${cols},420px)">${urls.map((u, i) => `<div><div style="height:20px;padding:2px 6px">${specs[i].label || ''}</div><img src="${u}"></div>`).join('')}</div></body>`;
  const p2 = await b.newPage({ viewport: { width: 420 * cols, height: 100 } });
  await p2.setContent(html);
  await p2.screenshot({ path: out, fullPage: true });
  await b.close();
})();
