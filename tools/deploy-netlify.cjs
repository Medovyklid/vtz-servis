/**
 * Nasadí složku `dist/` na Netlify přes API (bez CLI, bez závislostí).
 *
 * Použití:
 *   $env:NETLIFY_AUTH_TOKEN = "nfp_…"
 *   node tools\deploy-netlify.cjs
 *
 * Volitelně:
 *   NETLIFY_TEAM=bistrosvehlovka
 *   NETLIFY_SITE_NAME=vtz-servis
 *
 * Postup: spočítá SHA1 všech souborů → oznámí je Netlify → nahraje jen ty,
 * které ještě nemá → počká na stav "ready". Cesty jsou vždy s lomítky,
 * takže se soubory nasadí tam, kam patří (na rozdíl od ZIPu z Windows).
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const TOKEN = (process.env.NETLIFY_AUTH_TOKEN || process.argv[2] || '').trim();
const TEAM = (process.env.NETLIFY_TEAM || 'bistrosvehlovka').trim();
const SITE_NAME = (process.env.NETLIFY_SITE_NAME || 'vtz-servis').trim();
const DIST = path.join(__dirname, '..', 'dist');
const API = 'https://api.netlify.com/api/v1';

if (!TOKEN) {
  console.error('Chybí token. Nastavte NETLIFY_AUTH_TOKEN.');
  process.exit(1);
}
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('Chybí dist/index.html (spusťte node pack.cjs)');
  process.exit(1);
}

async function api(p, opts = {}) {
  const res = await fetch(API + p, {
    ...opts,
    headers: Object.assign({ Authorization: 'Bearer ' + TOKEN }, opts.headers || {})
  });
  const text = await res.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = text; }
  if (!res.ok) {
    const msg = body && body.message ? body.message : (typeof body === 'string' ? body.slice(0, 300) : 'HTTP ' + res.status);
    const err = new Error(p + ' -> ' + res.status + ' ' + msg);
    err.status = res.status;
    throw err;
  }
  return body;
}

function walk(dir, base = dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(p, base));
    else out.push(path.relative(base, p).split(path.sep).join('/'));
  }
  return out;
}

(async () => {
  console.log('1/4  Ověřuji token…');
  const accounts = await api('/accounts');
  const account = (accounts || []).find((a) => a.slug === TEAM) || (accounts || [])[0];
  if (!account) throw new Error('Token nevidí žádný tým.');
  console.log('     tým: ' + account.name + ' (' + account.slug + ')');

  console.log('2/4  Hledám web "' + SITE_NAME + '"…');
  let site = null;
  const sites = await api('/sites?per_page=100');
  site = (sites || []).find((s) => s.name === SITE_NAME && s.account_slug === account.slug) || null;
  if (!site) {
    console.log('     web neexistuje, zakládám…');
    site = await api('/sites', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: SITE_NAME, account_slug: account.slug })
    });
  }
  console.log('     site_id: ' + site.id);

  console.log('3/4  Počítám otisky souborů…');
  const rels = walk(DIST);
  const files = {};
  const byHash = new Map();
  for (const rel of rels) {
    const buf = fs.readFileSync(path.join(DIST, rel));
    const sha = crypto.createHash('sha1').update(buf).digest('hex');
    files['/' + rel] = sha;
    byHash.set(sha, { rel, buf });
  }
  console.log('     ' + rels.length + ' souborů');

  let deploy = await api('/sites/' + site.id + '/deploys', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ files, functions: {} })
  });
  console.log('     deploy_id: ' + deploy.id);

  const required = new Set(deploy.required || []);
  const toUpload = rels.filter((rel) => required.has(files['/' + rel]));
  console.log('     nahrávám ' + toUpload.length + ' z ' + rels.length + ' souborů');

  for (const rel of toUpload) {
    const item = byHash.get(files['/' + rel]);
    await api('/deploys/' + deploy.id + '/files/' + encodeURI('/' + rel), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: item.buf
    });
  }

  console.log('4/4  Čekám na dokončení…');
  for (let i = 0; i < 90; i++) {
    if (deploy.state === 'ready') break;
    if (deploy.state === 'error') throw new Error('Deploy selhal: ' + (deploy.error_message || 'neznámá chyba'));
    await new Promise((r) => setTimeout(r, 1500));
    deploy = await api('/deploys/' + deploy.id);
  }
  if (deploy.state !== 'ready') throw new Error('Deploy nedokončen (stav ' + deploy.state + ').');

  const url = site.ssl_url || site.url;
  console.log('');
  console.log('HOTOVO');
  console.log('  web:      ' + url);
  console.log('  admin:    https://app.netlify.com/sites/' + site.name + '/overview');
  console.log('  formulář: https://app.netlify.com/sites/' + site.name + '/forms');
  console.log('');
  console.log('Dál ručně v administraci: Forms → Form notifications → Email notification.');
})().catch((e) => {
  console.error('CHYBA: ' + e.message);
  process.exit(1);
});
