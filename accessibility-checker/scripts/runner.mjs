import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, join, resolve } from 'node:path';
import { ensureBrowser } from './browser.mjs';
import { renderFromDir } from './render.mjs';
import { validateUrl, runScan } from './scan.mjs';
import { ensureTools } from './setup.mjs';

export function defaultCacheRoot(platform = process.platform, env = process.env) {
  const home = homedir();
  if (platform === 'darwin') return join(home, 'Library', 'Caches', 'accessibility-checker');
  if (platform === 'linux') return join(env.XDG_CACHE_HOME || join(home, '.cache'), 'accessibility-checker');
  if (platform === 'win32') return join(env.LOCALAPPDATA || join(home, 'AppData', 'Local'), 'accessibility-checker');
  throw new Error(`Unsupported operating system: ${platform}`);
}

function usage() {
  return 'Usage: URL [REPORT_DIR] | --render REPORT_DIR [TOP_COUNT] | --prepare';
}

export async function main(args = process.argv.slice(2)) {
  if (args[0] === '--help' || args[0] === '-h') { console.log(usage()); return; }
  if (args[0] === '--render') {
    if (args.length < 2 || args.length > 3) throw new Error(usage());
    const path = await renderFromDir(args[1], args[2] === undefined ? 10 : Number(args[2]));
    console.log(path);
    return;
  }
  if (args[0] === '--prepare' && args.length !== 1) throw new Error(usage());
  if (args[0] !== '--prepare' && (args.length < 1 || args.length > 2)) throw new Error(usage());
  const url = args[0] === '--prepare' ? null : validateUrl(args[0]);

  const setting = process.env.ACCESSIBILITY_CHECKER_CACHE_DIR || defaultCacheRoot();
  const cacheRoot = isAbsolute(setting) ? setting : resolve(setting);
  await mkdir(cacheRoot, { recursive: true });
  process.env.ACCESSIBILITY_CHECKER_CACHE_DIR = cacheRoot;
  const toolsDirectory = await ensureTools();
  const { chrome, driver } = await ensureBrowser(cacheRoot, toolsDirectory);
  process.env.AXE_CHROME_PATH = chrome;
  process.env.AXE_CHROMEDRIVER_PATH = driver;

  if (!url) { console.log(`Environment ready in ${cacheRoot}`); return; }
  const { targetDir, findings } = await runScan(url, args[1]);
  console.log(`Saved ${findings.findings.length} findings to ${targetDir}`);
}

if (process.argv[1] && process.argv[1].endsWith('runner.mjs')) {
  main().catch((error) => { console.error(error.message); process.exitCode = 1; });
}
