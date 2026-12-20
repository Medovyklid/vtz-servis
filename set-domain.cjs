/**
 * Nastaví veřejnou adresu webu na jednom místě.
 *
 * Použití:
 *   node set-domain.cjs https://vtz-servis.netlify.app
 *   node set-domain.cjs vtz-servis.netlify.app
 *   node set-domain.cjs https://www.vtz-servis.cz
 *
 * Co přepíše:
 *   - index.html  → canonical, og:url, og:image, twitter:image, "url" v JSON-LD
 *   - robots.txt  → řádek Sitemap:
 *   - sitemap.xml → <loc> a <lastmod> (dnešní datum)
 *
 * Po spuštění je vhodné pustit `node pack.cjs` (obnoví dist/ i zip).
 */
const fs = require('fs');
const path = require('path');

const root = __dirname;
const arg = (process.argv[2] || '').trim();

if (!arg) {
  console.error('Použití: node set-domain.cjs https://vase-adresa.cz');
  process.exit(1);
}

let base = arg.replace(/\/+$/, '');
if (!/^https?:\/\//i.test(base)) base = 'https://' + base;
if (!/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(base)) {
  console.error('Adresa nevypadá jako doména: ' + arg);
  process.exit(1);
}

const today = new Date().toISOString().slice(0, 10);

/* ---------- index.html ---------- */
const htmlPath = path.join(root, 'index.html');
let html = fs.readFileSync(htmlPath, 'utf8');

// canonical – z komentáře na skutečný tag (a při dalším běhu jen přepíše adresu)
if (/<!--\s*<link rel="canonical"[^>]*>\s*-->/.test(html)) {
  html = html.replace(
    /<!--\s*<link rel="canonical"[^>]*>\s*-->/,
    '<link rel="canonical" href="' + base + '/">'
  );
  html = html.replace(/\s*<!-- DOPLNIT: doménu až bude spuštěná -->\s*\n/, '\n');
} else {
  html = html.replace(/<link rel="canonical" href="[^"]*">/, '<link rel="canonical" href="' + base + '/">');
}

html = html.replace(
  /<meta property="og:image" content="[^"]*">/,
  '<meta property="og:image" content="' + base + '/assets/img/og-cover.png">'
);
html = html.replace(
  /<meta property="og:url" content="[^"]*">/,
  '<meta property="og:url" content="' + base + '/">'
);
html = html.replace(
  /<meta name="twitter:image" content="[^"]*">/,
  '<meta name="twitter:image" content="' + base + '/assets/img/og-cover.png">'
);
html = html.replace(/\s*<!-- DOPLNIT: po spuštění nahraďte doménu v og:image skutečnou adresou -->\s*\n/, '\n');

// JSON-LD ProfessionalService – doplní "url", pokud tam ještě není
const ldStart = html.indexOf('"@type": "ProfessionalService"');
if (ldStart !== -1) {
  const ldEnd = html.indexOf('</script>', ldStart);
  const block = html.slice(ldStart, ldEnd);
  if (!/"url"\s*:/.test(block)) {
    const patched = block.replace(
      /("name":\s*"VTZ SERVIS",\n)/,
      '$1    "url": "' + base + '/",\n'
    );
    html = html.slice(0, ldStart) + patched + html.slice(ldEnd);
  } else {
    const patched = block.replace(/"url"\s*:\s*"[^"]*"/, '"url": "' + base + '/"');
    html = html.slice(0, ldStart) + patched + html.slice(ldEnd);
  }
}

fs.writeFileSync(htmlPath, html, 'utf8');

/* ---------- robots.txt ---------- */
const robotsPath = path.join(root, 'robots.txt');
let robots = fs.readFileSync(robotsPath, 'utf8');
robots = robots.replace(/\n*# DOPLNIT:[^\n]*\n/, '\n');
if (/^Sitemap:/m.test(robots)) {
  robots = robots.replace(/^Sitemap:.*$/m, 'Sitemap: ' + base + '/sitemap.xml');
} else {
  robots = robots.replace(/\s*$/, '\n\nSitemap: ' + base + '/sitemap.xml\n');
}
fs.writeFileSync(robotsPath, robots.replace(/\n{3,}/g, '\n\n'), 'utf8');

/* ---------- sitemap.xml ---------- */
const sitemapPath = path.join(root, 'sitemap.xml');
let sitemap = fs.readFileSync(sitemapPath, 'utf8');
sitemap = sitemap.replace(/\s*<!-- DOPLNIT:[^>]*-->\s*\n/, '\n');
sitemap = sitemap.replace(/<loc>[^<]*<\/loc>/, '<loc>' + base + '/</loc>');
sitemap = sitemap.replace(/<lastmod>[^<]*<\/lastmod>/, '<lastmod>' + today + '</lastmod>');
fs.writeFileSync(sitemapPath, sitemap, 'utf8');

console.log('Veřejná adresa nastavena na: ' + base);
console.log('  index.html   canonical, og:url, og:image, twitter:image, JSON-LD url');
console.log('  robots.txt   Sitemap: ' + base + '/sitemap.xml');
console.log('  sitemap.xml  <loc>' + base + '/</loc>, lastmod ' + today);
console.log('');
console.log('Teď spusťte:  node pack.cjs');
