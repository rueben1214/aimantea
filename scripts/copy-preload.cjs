/**
 * 跨平台复制 plugin-net-preload.cjs 到 dist。
 * 独立成文件以避免 package.json 内联 `node -e` 在 Windows / Linux 下的引号差异。
 */
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'packages', 'core', 'worker-runtime', 'plugin-net-preload.cjs');
const destDir = path.join(__dirname, '..', 'dist');
const dest = path.join(destDir, 'plugin-net-preload.cjs');

fs.mkdirSync(destDir, { recursive: true });
fs.copyFileSync(src, dest);
console.log('✓ plugin-net-preload.cjs 已复制到 dist/');
