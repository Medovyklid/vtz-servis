const fs = require('fs');
const path = require('path');

const root = __dirname;

const fonts = fs.readFileSync(path.join(root, 'src', 'fonts.css'), 'utf8');
const styles = fs.readFileSync(path.join(root, 'src', 'styles.css'), 'utf8');

const buildDir = path.join(root, '.build');
fs.mkdirSync(buildDir, { recursive: true });
const input = path.join(buildDir, 'input.css');
fs.writeFileSync(input, fonts + '\n\n' + styles, 'utf8');

const outDir = path.join(root, 'assets', 'css');
fs.mkdirSync(outDir, { recursive: true });
const out = path.join(outDir, 'site.css');

const { spawnSync } = require('child_process');
const bin = path.join(root, 'tools', process.platform === 'win32' ? 'tailwindcss.exe' : 'tailwindcss');
const args = ['-c', path.join(root, 'tailwind.config.js'), '-i', input, '-o', out, '--minify'];
if (process.argv.includes('--watch')) args.push('--watch');

const res = spawnSync(bin, args, { cwd: root, stdio: 'inherit' });
if (res.status !== 0) {
  console.error('Tailwind build failed with code ' + res.status);
  process.exit(res.status || 1);
}

const bytes = fs.statSync(out).size;
console.log('CSS built: assets/css/site.css (' + bytes + ' B)');
