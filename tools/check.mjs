// 모든 JS 파일 문법 검사 (npm run check)
import { execFileSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import path from 'node:path';
const roots = ['api', 'public/assets/js', 'server.js', 'tools'];
const files = [];
const walk = (p) => (statSync(p).isDirectory() ? readdirSync(p).forEach((f) => walk(path.join(p, f))) : /\.m?js$/.test(p) && files.push(p));
roots.forEach(walk);
for (const f of files) execFileSync(process.execPath, ['--check', f], { stdio: 'inherit' });
console.log(`문법 검사 통과: ${files.length}개 파일`);
