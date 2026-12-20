/**
 * Sestaví nasaditelnou složku `dist/` obsahující pouze soubory,
 * které patří na hosting (bez zdrojů, bez nástrojů, bez QA souborů),
 * a zabalí ji do `vtz-servis-web.zip` se správnými cestami (lomítka).
 *
 * Použití:  node pack.cjs
 * Výstup:   dist/  +  vtz-servis-web.zip
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const root = __dirname;
const dist = path.join(root, 'dist');
const zipPath = path.join(root, 'vtz-servis-web.zip');

const FILES = ['index.html', 'admin.html', '404.html', 'checklist.html', 'robots.txt', 'sitemap.xml', '.htaccess', '_headers'];

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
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

/* ---------- minimální ZIP zapisovač (deflate, UTF-8 názvy, lomítka) ---------- */
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = -1;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function dosDateTime(date) {
  const time = ((date.getHours() & 31) << 11) | ((date.getMinutes() & 63) << 5) | ((date.getSeconds() / 2) & 31);
  const day = (((date.getFullYear() - 1980) & 127) << 9) | (((date.getMonth() + 1) & 15) << 5) | (date.getDate() & 31);
  return { time, day };
}

function makeZip(baseDir, entries, outPath) {
  const locals = [];
  const centrals = [];
  let offset = 0;

  for (const rel of entries) {
    const abs = path.join(baseDir, rel);
    const data = fs.readFileSync(abs);
    const name = Buffer.from(rel, 'utf8');
    const deflated = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = deflated.length < data.length;
    const payload = useDeflate ? deflated : data;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(data);
    const { time, day } = dosDateTime(fs.statSync(abs).mtime);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);          // verze
    local.writeUInt16LE(0x0800, 6);      // UTF-8 názvy
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(day, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    locals.push(local, name, payload);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(day, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);

    centrals.push(central, name);
    offset += local.length + name.length + payload.length;
  }

  const centralBuf = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralBuf.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  fs.writeFileSync(outPath, Buffer.concat([...locals, centralBuf, end]));
}

/* ---------- build ---------- */
fs.rmSync(dist, { recursive: true, force: true });
fs.mkdirSync(dist, { recursive: true });

for (const file of FILES) {
  const src = path.join(root, file);
  if (!fs.existsSync(src)) throw new Error('Chybí soubor: ' + file);
  fs.copyFileSync(src, path.join(dist, file));
}

copyDir(path.join(root, 'assets'), path.join(dist, 'assets'));

// do dist nepatří nic, co stránka nepoužívá
const unused = ['assets/css/site.css.map'];
for (const rel of unused) {
  const p = path.join(dist, rel);
  if (fs.existsSync(p)) fs.unlinkSync(p);
}

const files = walk(dist);
const total = files.reduce((sum, rel) => sum + fs.statSync(path.join(dist, rel)).size, 0);

console.log('dist/ obsahuje ' + files.length + ' souborů, ' + (total / 1024 / 1024).toFixed(2) + ' MB');
for (const rel of files) console.log('  ' + rel);

makeZip(dist, files, zipPath);
console.log('ZIP: ' + path.basename(zipPath) + ' (' + (fs.statSync(zipPath).size / 1024).toFixed(0) + ' kB)');

// rychlá kontrola, že na sebe soubory odkazují relativně
const html = fs.readFileSync(path.join(dist, 'index.html'), 'utf8');
const refs = Array.from(html.matchAll(/(?:href|src)="(assets\/[^"]+)"/g)).map((m) => m[1]);
const missing = Array.from(new Set(refs)).filter((rel) => !fs.existsSync(path.join(dist, rel)));
console.log(missing.length ? 'CHYBÍ: ' + missing.join(', ') : 'Všechny odkazy na assets existují (' + new Set(refs).size + ').');
if (missing.length) process.exit(1);
