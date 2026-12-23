// Renders the 3D models listed in models.json into sprite atlases for the games.
//
//   npm ci && node bake.cjs [jobName ...]
//
// Models are fetched from Sketchfab into .models/ (gitignored) on first use. The
// Sketchfab API token is read from SKETCHFAB_TOKEN; in the project's cloud
// environment the egress proxy injects it, so no variable is needed there.
// Needs Playwright with a Chromium build (require('playwright')).
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const { execFileSync } = require('child_process');
const { chromium } = require('playwright');

const ROOT = __dirname;
const REPO = path.resolve(ROOT, '../..');
const MODELS = JSON.parse(fs.readFileSync(path.join(ROOT, 'models.json'), 'utf8'));

function get(url, headers = {}) {
  return new Promise((resolve, reject) => {
    https.get(url, { headers }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return resolve(get(res.headers.location));
      if (res.statusCode !== 200) return reject(new Error(url.split('?')[0] + ' -> HTTP ' + res.statusCode));
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => resolve(Buffer.concat(chunks)));
    }).on('error', reject);
  });
}

async function ensureModel(id) {
  const m = MODELS[id];
  const file = path.join(ROOT, '.models', id + '.glb');
  if (fs.existsSync(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (m.url) { // a direct download (curl honours a proxy; node's https does not)
    execFileSync('curl', ['-sSfL', '-o', file, m.url]);
    console.log('downloaded', id);
    return;
  }
  const headers = process.env.SKETCHFAB_TOKEN ? { Authorization: 'Token ' + process.env.SKETCHFAB_TOKEN } : {};
  const info = JSON.parse((await get('https://api.sketchfab.com/v3/models/' + m.uid + '/download', headers)).toString());
  if (!info.glb) throw new Error(id + ': no GLB download offered');
  fs.writeFileSync(file, await get(info.glb.url));
  console.log('downloaded', id);
}

function serve() {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm' };
  const server = http.createServer((req, res) => {
    const p = path.normalize(decodeURIComponent(req.url.split('?')[0])).replace(/^([/\\])+/, '');
    const file = path.join(ROOT, p);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

(async () => {
  const only = process.argv.slice(2);
  const jobDir = path.join(ROOT, 'jobs');
  const jobs = fs.readdirSync(jobDir).filter((f) => f.endsWith('.json')).map((f) => ({ name: f.replace(/\.json$/, ''), ...JSON.parse(fs.readFileSync(path.join(jobDir, f), 'utf8')) }))
    .filter((j) => !only.length || only.includes(j.name));
  const server = await serve();
  const base = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    for (const job of jobs) {
      await ensureModel(job.model);
      for (const a of job.attach || []) await ensureModel(a.model);
      const page = await browser.newPage();
      page.on('pageerror', (e) => console.log('pageerror:', e.message));
      await page.goto(base + '/render.html');
      await page.waitForFunction(() => window.ready);
      await page.evaluate((o) => window.load(o), { ...job.load, url: '/.models/' + job.model + '.glb' });
      for (const a of job.attach || []) await page.evaluate((o) => window.attach(o), { ...a, url: '/.models/' + a.model + '.glb' });
      if (job.kit) { await ensureModel(job.kit); await page.evaluate((u) => window.loadKit(u), '/.models/' + job.kit + '.glb'); }
      const r = await page.evaluate((o) => window.bake(o), job.bake);
      const out = path.join(REPO, job.out);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out + '.webp', Buffer.from(r.url.split(',')[1], 'base64'));
      const meta = { ...r.meta, scale: job.scale || 1, model: MODELS[job.model].name, author: MODELS[job.model].author, source: 'https://sketchfab.com/3d-models/' + MODELS[job.model].uid };
      fs.writeFileSync(out + '.json', JSON.stringify(meta) + '\n');
      console.log(job.name, '->', job.out, r.meta.cols + 'x' + r.meta.rows, 'cells of', r.meta.cell + 'px', (fs.statSync(out + '.webp').size / 1024).toFixed(0) + ' KB');
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
