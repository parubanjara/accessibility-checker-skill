import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { access, mkdir } from 'node:fs/promises';
import { join, isAbsolute } from 'node:path';

export const chromeVersion = '159.0.8154.59';

async function exists(path) {
  try { await access(path); return true; } catch { return false; }
}

function legacyMacPaths(cacheRoot) {
  if (process.platform !== 'darwin') return null;
  const platform = process.arch === 'arm64' ? 'mac-arm64' : 'mac-x64';
  const home = join(cacheRoot, 'browser', chromeVersion, platform);
  return {
    chrome: join(home, `chrome-${platform}`, 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing'),
    driver: join(home, `chromedriver-${platform}`, 'chromedriver')
  };
}

function versionOutput(path) {
  return new Promise((resolve, reject) => {
    const child = spawn(path, ['--version'], { windowsHide: true, timeout: 15000 });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    child.on('error', reject);
    child.on('close', (code) => code === 0 ? resolve(output.trim()) : reject(new Error(`${path} --version failed: ${output.trim() || `exit ${code}`}`)));
  });
}

export async function verifyBrowserVersions({ chrome, driver }, managed = false) {
  const driverText = await versionOutput(driver);
  const driverVersion = /\b\d+\.\d+\.\d+\.\d+\b/.exec(driverText)?.[0];
  if (!driverVersion) throw new Error(`Could not read ChromeDriver version: ${driverText}`);
  let chromeText = '';
  let chromeVersionFound = '';
  try {
    chromeText = await versionOutput(chrome);
    chromeVersionFound = /\b\d+\.\d+\.\d+\.\d+\b/.exec(chromeText)?.[0] || '';
  } catch (error) {
    if (process.platform !== 'win32') throw new Error(`Chrome could not start. On Linux, check the system browser libraries. ${error.message}`);
  }
  if (chromeVersionFound && chromeVersionFound.split('.').slice(0, 3).join('.') !== driverVersion.split('.').slice(0, 3).join('.')) {
    throw new Error(`Chrome/ChromeDriver version mismatch: ${chromeVersionFound} versus ${driverVersion}`);
  }
  if (!chromeVersionFound && !managed) throw new Error('Could not read Chrome version to compare it with ChromeDriver.');
  if (managed && driverVersion !== chromeVersion) throw new Error(`ChromeDriver version mismatch: expected ${chromeVersion}, got ${driverVersion}`);
  console.log(chromeText || `Chrome for Testing ${chromeVersion} (managed installation)`);
  console.log(driverText);
}

export async function ensureBrowser(cacheRoot, toolsDirectory) {
  const chromeOverride = process.env.AXE_CHROME_PATH;
  const driverOverride = process.env.AXE_CHROMEDRIVER_PATH;
  if (chromeOverride || driverOverride) {
    if (!chromeOverride || !driverOverride) throw new Error('Set both AXE_CHROME_PATH and AXE_CHROMEDRIVER_PATH for a browser override.');
    if (!isAbsolute(chromeOverride) || !isAbsolute(driverOverride)) throw new Error('Browser override paths must be absolute.');
    if (!await exists(chromeOverride) || !await exists(driverOverride)) throw new Error('Browser override path does not exist.');
    const result = { chrome: chromeOverride, driver: driverOverride };
    await verifyBrowserVersions(result);
    return result;
  }

  if (process.platform === 'win32' && process.arch !== 'x64') {
    throw new Error('Managed Chrome for Testing on Windows currently supports x64 only.');
  }
  const legacy = legacyMacPaths(cacheRoot);
  if (legacy && await exists(legacy.chrome) && await exists(legacy.driver)) {
    await verifyBrowserVersions(legacy, true);
    return legacy;
  }

  const require = createRequire(join(toolsDirectory, 'package.json'));
  const { Browser, computeExecutablePath, detectBrowserPlatform, install } = require('@puppeteer/browsers');
  const platform = detectBrowserPlatform();
  if (!platform) throw new Error(`Unsupported browser platform: ${process.platform}/${process.arch}`);
  const browserCache = join(cacheRoot, 'browser');
  await mkdir(browserCache, { recursive: true });
  const options = { buildId: chromeVersion, cacheDir: browserCache, platform };
  const chrome = computeExecutablePath({ ...options, browser: Browser.CHROME });
  const driver = computeExecutablePath({ ...options, browser: Browser.CHROMEDRIVER });
  if (!await exists(chrome)) await install({ ...options, browser: Browser.CHROME });
  if (!await exists(driver)) await install({ ...options, browser: Browser.CHROMEDRIVER });
  if (!await exists(chrome) || !await exists(driver)) throw new Error('Chrome or ChromeDriver installation is incomplete.');
  const result = { chrome, driver };
  await verifyBrowserVersions(result, true);
  return result;
}
