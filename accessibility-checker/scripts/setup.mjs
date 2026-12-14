import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { access, copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const skillDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

export async function toolsDir() {
  if (process.env.ACCESSIBILITY_CHECKER_TOOLS_DIR) return resolve(process.env.ACCESSIBILITY_CHECKER_TOOLS_DIR);
  const lock = await readFile(join(skillDir, 'package-lock.json'));
  const hash = createHash('sha256').update(lock).digest('hex').slice(0, 16);
  if (process.env.ACCESSIBILITY_CHECKER_CACHE_DIR) return join(resolve(process.env.ACCESSIBILITY_CHECKER_CACHE_DIR), 'npm', hash);
  const localBin = join(skillDir, 'node_modules', '@axe-core', 'cli', 'dist', 'src', 'bin', 'cli.js');
  if (await exists(localBin)) return skillDir;
  return join(tmpdir(), 'accessibility-checker-tools', hash);
}

export async function ensureTools() {
  const target = await toolsDir();
  const axeBin = join(target, 'node_modules', '@axe-core', 'cli', 'dist', 'src', 'bin', 'cli.js');
  const readyMarker = join(target, '.install-complete');
  if (await exists(axeBin) && (target === skillDir || await exists(readyMarker))) return target;
  await mkdir(target, { recursive: true });
  await Promise.all(['package.json', 'package-lock.json'].map((name) =>
    copyFile(join(skillDir, name), join(target, name))));
  await new Promise((resolveInstall, rejectInstall) => {
    const child = spawn(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['ci', '--no-audit', '--no-fund'], {
      cwd: target, stdio: 'inherit', shell: process.platform === 'win32'
    });
    child.on('error', (error) => rejectInstall(new Error(`npm is required to install axe dependencies: ${error.message}`)));
    child.on('close', (code) => code === 0 ? resolveInstall() : rejectInstall(new Error(`npm ci failed (exit ${code}).`)));
  });
  if (!await exists(axeBin)) throw new Error('npm ci finished without installing the axe CLI.');
  await writeFile(readyMarker, 'Installed from the skill package-lock.json.\n');
  return target;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  ensureTools().then((dir) => console.log(`axe dependencies ready: ${dir}`)).catch((error) => {
    console.error(error.message); process.exitCode = 1;
  });
}
