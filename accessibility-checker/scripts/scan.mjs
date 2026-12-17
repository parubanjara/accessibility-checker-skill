import { spawn } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { normalizeResults } from './findings.mjs';
import { ensureTools, skillDir } from './setup.mjs';

export function validateUrl(value) {
  let url;
  try { url = new URL(value); } catch { throw new Error('Provide one absolute http:// or https:// URL.'); }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new Error('Only http:// and https:// URLs are supported.');
  }
  return url.href;
}

export function defaultOutputDir(now = new Date()) {
  return resolve(process.cwd(), 'accessibility-reports', now.toISOString().replace(/[:.]/g, '-'));
}

export async function runScan(url, outputDir, axeBin) {
  const checkedUrl = validateUrl(url);
  const targetDir = resolve(outputDir || defaultOutputDir());
  await mkdir(targetDir, { recursive: true });
  const installedDir = axeBin ? skillDir : await ensureTools();
  const executable = axeBin || join(installedDir, 'node_modules', '@axe-core', 'cli', 'dist', 'src', 'bin', 'cli.js');
  const output = await new Promise((resolveRun, rejectRun) => {
    const driverPath = process.env.AXE_CHROMEDRIVER_PATH || join(installedDir, 'node_modules', 'chromedriver', 'lib', 'chromedriver', 'chromedriver');
    const args = ['--stdout', '--chromedriver-path', driverPath];
    if (process.env.AXE_CHROME_PATH) args.push('--chrome-path', process.env.AXE_CHROME_PATH);
    if (process.env.ACCESSIBILITY_CHECKER_CHROME_NO_SANDBOX === '1') args.push('--chrome-options', 'no-sandbox');
    args.push(checkedUrl);
    const child = spawn(axeBin ? executable : process.execPath, axeBin ? args : [executable, ...args], {
      cwd: installedDir, windowsHide: true
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', (error) => rejectRun(new Error(`Could not start axe. Check Node/npm and the installed dependencies. ${error.message}`)));
    child.on('close', (code) => {
      if (code !== 0) rejectRun(new Error(`Axe scan failed (exit ${code}): ${stderr.trim() || stdout.trim()}`));
      else resolveRun(stdout);
    });
  });
  let raw;
  try { raw = JSON.parse(output); } catch { throw new Error('Axe did not return valid JSON.'); }
  const findings = normalizeResults(raw);
  await Promise.all(['assessment.json', 'report.html'].map((name) =>
    rm(join(targetDir, name), { force: true })));
  await writeFile(join(targetDir, 'axe-results.json'), JSON.stringify(raw, null, 2) + '\n');
  await writeFile(join(targetDir, 'findings.json'), JSON.stringify(findings, null, 2) + '\n');
  return { targetDir, findings };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [url, outputDir] = process.argv.slice(2);
  runScan(url, outputDir).then(({ targetDir, findings }) => {
    console.log(`Saved ${findings.findings.length} findings to ${targetDir}`);
  }).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
