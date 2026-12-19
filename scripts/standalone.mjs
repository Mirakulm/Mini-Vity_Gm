import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

/**
 * Bundles `dist/` (JS, CSS, hero/mob WebP sheets & manifests) into a single portable HTML file
 * (`Southwind_GM4.html`) suitable for offline single-player testing or local LAN `coop/server.mjs`.
 */
const data = {};
for (const dir of ['heroes', 'mobs']) {
  const fullDir = `dist/assets/${dir}`;
  if (!existsSync(fullDir)) continue;
  for (const file of readdirSync(fullDir)) {
    const rel = `assets/${dir}/${file}`;
    // Skip legacy heavy PNG sheets if WebP sheet exists
    if (dir === 'mobs' && file.endsWith('.png')) continue;
    if (dir === 'heroes' && file.endsWith('.png')) continue;
    const mime = file.endsWith('.json')
      ? 'application/json'
      : file.endsWith('.webp')
        ? 'image/webp'
        : 'image/png';
    data[`./${rel}`] = `data:${mime};base64,${readFileSync(`dist/${rel}`).toString('base64')}`;
  }
}

let html = readFileSync('dist/index.html', 'utf8');
const jsMatches = [...html.matchAll(/<script[^>]*type="module"[^>]*src="\.\/(assets\/[^"]+\.js)"[^>]*><\/script>/g)];
const preloadMatches = [...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="\.\/(assets\/[^"]+\.js)"[^>]*>/g)];
const cssMatch = html.match(/href="\.\/(assets\/index-[^"]+\.css)"/);

const bundleChunks = [];
for (const m of preloadMatches) {
  bundleChunks.push(readFileSync(`dist/${m[1]}`, 'utf8'));
}
for (const m of jsMatches) {
  bundleChunks.push(readFileSync(`dist/${m[1]}`, 'utf8'));
}

const css = cssMatch ? readFileSync(`dist/${cssMatch[1]}`, 'utf8') : '';
const boot =
  'window.southwindAssets={};for(const [k,v] of Object.entries(' +
  JSON.stringify(data) +
  ')){const [meta,body]=v.split(",");const bytes=Uint8Array.from(atob(body),c=>c.charCodeAt(0));window.southwindAssets[k]=URL.createObjectURL(new Blob([bytes],{type:meta.slice(5,-7)}));}';

// Note: Multi-chunk ESM (three.js split) runs cleanly via Blob URL import map so zero server is needed!
const chunkMap = {};
for (const m of preloadMatches) {
  chunkMap[m[1]] = readFileSync(`dist/${m[1]}`, 'utf8');
}
for (const m of jsMatches) {
  chunkMap[m[1]] = readFileSync(`dist/${m[1]}`, 'utf8');
}

const mainEntry = jsMatches[0]?.[1] ?? '';
const mainJs = chunkMap[mainEntry] ?? '';
const threeKey = Object.keys(chunkMap).find((k) => k.includes('three-'));
const threeJs = threeKey ? chunkMap[threeKey] : '';

html = html
  .replace(/<script[^>]*type="module"[^>]*><\/script>/g, '')
  .replace(/<link[^>]*rel="modulepreload"[^>]*>/g, '')
  .replace(/<link[^>]*rel="stylesheet"[^>]*>/, () => `<style>${css}</style>`)
  .replace(
    './assets/heroes/knight_avatar.webp',
    data['./assets/heroes/knight_avatar.webp'] ?? './assets/heroes/knight_avatar.webp',
  )
  .replace(
    './assets/heroes/knight_avatar.png',
    data['./assets/heroes/knight_avatar.webp'] ?? './assets/heroes/knight_avatar.png',
  );

const loaderScript = threeKey
  ? `
<script>${boot}</script>
<script type="module">
const threeUrl = URL.createObjectURL(new Blob([${JSON.stringify(threeJs)}], { type: 'text/javascript' }));
const mainCode = ${JSON.stringify(mainJs)}.replace(/from\\s*['"]\\.\\/${threeKey.split('/').pop()}['"]/g, () => 'from ' + JSON.stringify(threeUrl));
const mainUrl = URL.createObjectURL(new Blob([mainCode], { type: 'text/javascript' }));
import(mainUrl);
</script>`
  : `
<script>${boot}</script>
<script type="module">${mainJs.replace(/<\/script/gi, '<\\/script')}</script>`;

html = html.replace('</body>', () => `${loaderScript}</body>`);
writeFileSync('Southwind_GM4.html', html);
console.log(`Built Southwind_GM4.html (${(html.length / 1024 / 1024).toFixed(2)} MB, ${Object.keys(data).length} embedded assets)`);
