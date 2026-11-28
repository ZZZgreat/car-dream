// 构建单文件版：把 src 全部代码、three.js 与样式打包内联进一个 HTML，
// 这样直接双击 HTML 也能运行（file:// 下不允许加载 ES Module）。
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const tempDir = mkdtempSync(join(tmpdir(), 'cardream-'));
const bundlePath = join(tempDir, 'bundle.js');

const command = [
  'npx --yes esbuild code/src/main.js --bundle --format=iife --target=es2020',
  '--minify-syntax',
  '--alias:three=./code/lib/three.module.js',
  '--alias:three/addons=./code/lib/addons',
  `--outfile="${bundlePath}"`,
  '--log-level=warning'
].join(' ');

const build = spawnSync(command, { cwd: root, stdio: 'inherit', shell: true });

if (build.status !== 0) {
  rmSync(tempDir, { recursive: true, force: true });
  console.error('打包失败');
  process.exit(build.status || 1);
}

const html = readFileSync(join(root, 'code/index.html'), 'utf8');
const css = readFileSync(join(root, 'code/styles/main.css'), 'utf8');
const js = readFileSync(bundlePath, 'utf8').replace(/<\/script/gi, '<\\/script');
rmSync(tempDir, { recursive: true, force: true });

const linkTag = '<link rel="stylesheet" href="./styles/main.css" />';
const moduleTag = '<script type="module" src="./src/main.js"></script>';
if (!html.includes(linkTag) || !html.includes(moduleTag)) {
  console.error('index.html 结构已变化，请同步更新构建脚本的匹配标签');
  process.exit(1);
}

const output = html
  .replace(/<script type="importmap">[\s\S]*?<\/script>\s*/, '')
  .replace(linkTag, `<style>\n${css}\n</style>`)
  .replace(moduleTag, `<script>\n${js}\n</script>`);

const target = join(root, '车梦工坊.html');
writeFileSync(target, output, 'utf8');
console.log(`已生成 ${target}（${(output.length / 1024 / 1024).toFixed(2)} MB）`);
