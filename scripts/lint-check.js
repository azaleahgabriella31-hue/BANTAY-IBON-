import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

const root = process.cwd();
const errors = [];

function checkJsSyntax(filePath) {
  try {
    execFileSync(process.execPath, ['--check', filePath], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`Syntax error in ${path.relative(root, filePath)}: ${err.stderr?.toString() || err.message}`);
  }
}

function walkJs(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const full = path.resolve(dir, entry.name);
    if (entry.isDirectory()) {
      walkJs(full);
    } else if (entry.name.endsWith('.js')) {
      checkJsSyntax(full);
    }
  }
}

for (const group of ['src/pages', 'src/admin']) {
  const groupDir = path.resolve(root, group);
  if (!fs.existsSync(groupDir)) continue;
  for (const folder of fs.readdirSync(groupDir)) {
    const folderDir = path.resolve(groupDir, folder);
    if (!fs.statSync(folderDir).isDirectory()) continue;
    if (fs.existsSync(path.resolve(folderDir, 'index.html'))) {
      errors.push(`Forbidden index.html found in ${group}/${folder}`);
    }
    for (const ext of ['html', 'css', 'js']) {
      const target = path.resolve(folderDir, `${folder}.${ext}`);
      if (!fs.existsSync(target)) {
        errors.push(`Missing required file ${group}/${folder}/${folder}.${ext}`);
      }
    }
  }
}

walkJs(path.resolve(root, 'src'));
if (fs.existsSync(path.resolve(root, 'server.js'))) {
  checkJsSyntax(path.resolve(root, 'server.js'));
}

if (errors.length > 0) {
  console.error('Lint check failed:\n' + errors.map((e) => ` - ${e}`).join('\n'));
  process.exit(1);
}

console.log('Lint check passed: all JavaScript modules and page structures verified.');
