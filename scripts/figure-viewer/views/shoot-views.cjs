// Saves a 3D-only cast member's body views and expression portraits as flat art.
// Run 'npx vite scripts/figure-viewer --port 5199' in one shell, then
//   node scripts/figure-viewer/views/shoot-views.cjs <cast id> <art name>
// It writes assets/characters/<art name>-<view>.png and assets/portraits/set-5/<art name>-<expression>.png.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
(async () => {
  const [id, name] = process.argv.slice(2);
  const root = path.resolve(__dirname, '../../..');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1312, height: 1536 } });
  await p.goto(`http://localhost:5199/views/?id=${id}`);
  await p.waitForFunction(() => window.ready, null, { timeout: 180000 });
  const save = (url, file) => fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
  for (const view of ['front', 'back', 'side-left', 'side-right'])
    save(await p.evaluate((view) => window.shot({ view }), view), path.join(root, 'assets/characters', `${name}-${view}.png`));
  for (const mood of ['neutral', 'suspicious', 'caught-lying', 'nervous', 'angry', 'smug', 'scared'])
    save(await p.evaluate((mood) => window.shot({ view: 'portrait', mood: mood === 'neutral' ? null : mood }), mood), path.join(root, 'assets/portraits/set-5', `${name}-${mood}.png`));
  await b.close();
})();
