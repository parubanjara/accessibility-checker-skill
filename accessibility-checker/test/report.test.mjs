import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, rm, writeFile, chmod, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { stat } from 'node:fs/promises';
import { Browser, computeExecutablePath, detectBrowserPlatform } from '@puppeteer/browsers';
import { normalizeResults } from '../scripts/findings.mjs';
import { defaultCacheRoot } from '../scripts/runner.mjs';
import { renderReport, validateAssessment } from '../scripts/render.mjs';
import { validateUrl } from '../scripts/scan.mjs';

const fixturePath = fileURLToPath(new URL('./mock-page.html', import.meta.url));
const launcher = fileURLToPath(new URL(process.platform === 'win32' ? '../scripts/run.ps1' : '../scripts/run.sh', import.meta.url));
const launcherProgram = process.platform === 'win32' ? 'powershell.exe' : 'bash';
const launcherArgs = (...args) => process.platform === 'win32'
  ? ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', launcher, ...args]
  : [launcher, ...args];

async function runCommand(program, args, env = process.env) {
  return new Promise((done, fail) => {
    const child = spawn(program, args, { env });
    let stdout = ''; let stderr = '';
    child.stdout.on('data', (data) => { stdout += data; });
    child.stderr.on('data', (data) => { stderr += data; });
    child.on('error', fail);
    child.on('close', (code) => done({ code, stdout, stderr }));
  });
}

test('verifies a downloaded Node archive against the published checksum', async (t) => {
  if (process.platform === 'win32') { t.skip('PowerShell verifies the Windows Node archive during fresh bootstrap.'); return; }
  const dir = await mkdtemp(join(tmpdir(), 'accessibility-checksum-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const archive = join(dir, 'node-test.tar.xz');
  const checksums = join(dir, 'SHASUMS256.txt');
  const data = 'test archive content';
  await writeFile(archive, data);
  const hash = createHash('sha256').update(data).digest('hex');
  await writeFile(checksums, `${hash}  node-test.tar.xz\n`);
  const verifier = fileURLToPath(new URL('../scripts/verify-node.sh', import.meta.url));
  assert.equal((await runCommand('bash', [verifier, archive, checksums])).code, 0);
  await writeFile(archive, 'tampered');
  const bad = await runCommand('bash', [verifier, archive, checksums]);
  assert.equal(bad.code, 1);
  assert.match(bad.stderr, /SHA-256 verification/);
});

test('rejects a browser and driver version mismatch', async (t) => {
  if (process.platform === 'win32') { t.skip('The executable mock uses POSIX shell.'); return; }
  const dir = await mkdtemp(join(tmpdir(), 'accessibility-browser-version-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const chrome = join(dir, 'chrome');
  const driver = join(dir, 'chromedriver');
  await writeFile(chrome, '#!/bin/sh\necho "Google Chrome for Testing 159.0.8154.59"\n');
  await writeFile(driver, '#!/bin/sh\necho "ChromeDriver 158.0.0.0"\n');
  await Promise.all([chmod(chrome, 0o755), chmod(driver, 0o755)]);
  const result = await runCommand(launcherProgram, launcherArgs('--prepare'), {
    ...process.env, AXE_CHROME_PATH: chrome, AXE_CHROMEDRIVER_PATH: driver
  });
  assert.equal(result.code, 1);
  assert.match(result.stderr, /version mismatch/);
});

test('accepts one web URL and rejects other schemes', () => {
  assert.equal(validateUrl('http://localhost:8080/test'), 'http://localhost:8080/test');
  assert.throws(() => validateUrl('file:///tmp/page.html'), /Only http/);
  assert.throws(() => validateUrl('not-a-url'), /absolute/);
});

test('normalizes rule results per affected element', () => {
  const result = normalizeResults({
    url: 'https://example.test/', timestamp: '2026-01-01',
    violations: [{ id: 'image-alt', help: 'Images need text', impact: 'critical', tags: ['wcag111'],
      nodes: [{ target: ['img'], html: '<img>', impact: 'serious', failureSummary: 'Add alt' }] }],
    incomplete: [], passes: []
  });
  assert.equal(result.findings.length, 1);
  assert.equal(result.findings[0].axeImpact, 'serious');
  assert.equal(result.findings[0].kind, 'violation');
});

test('requires a reasoned assessment for every finding', () => {
  const manifest = { findings: [{ id: 'a' }, { id: 'b' }] };
  assert.throws(() => validateAssessment(manifest, {
    summary: '', items: [{ id: 'a', severity: 'Serious', reason: 'Blocked flow', fix: 'Label it', rank: 1 }]
  }), /Assess every finding/);
});

test('uses axe impact levels for the LLM rating', () => {
  assert.throws(() => validateAssessment({ findings: [{ id: 'a' }] }, {
    summary: 'Summary', items: [{ id: 'a', severity: 'High', reason: 'Blocked flow', fix: 'Label it', rank: 1 }]
  }), /Invalid LLM severity/);
});

test('renders supplied page content as text and separates ratings', () => {
  const manifest = {
    url: 'https://example.test/?q=<script>', timestamp: '2026-01-01', testEngine: { name: 'axe', version: '4' },
    counts: { violations: 1, violationElements: 1, needsReviewElements: 0, passedRules: 0 },
    findings: [{ id: 'violation:0:0', kind: 'violation', ruleId: 'image-alt', description: '<script>alert(1)</script> {{CSS}}',
      axeImpact: 'serious', tags: ['wcag111'], helpUrl: 'javascript:alert(1)', target: ['img'],
      html: '<img src=x>', failureSummary: 'Add alt', checks: [] }]
  };
  const assessment = { summary: 'Summary', items: [{ id: 'violation:0:0', severity: 'Minor',
    shortReason: 'The image appears decorative, but its purpose needs confirmation.',
    reason: 'The image appears decorative in context. Confirm its purpose before changing the text alternative.',
    fix: 'Confirm whether the image conveys meaning.', rank: 1 }] };
  const html = renderReport(manifest, assessment);
  assert.match(html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.match(html, /\{\{CSS\}\}/);
  assert.doesNotMatch(html, /<script>/);
  assert.doesNotMatch(html, /href="javascript:/);
  assert.match(html, /<th scope="col">Axe impact<\/th><th scope="col">LLM severity<\/th><th scope="col">LLM rationale<\/th>/);
  assert.match(html, /href="#violation:0:0"/);
  assert.match(html, /severity-cell severity-serious">Serious<\/td><td class="severity-cell severity-minor">Minor<\/td>/);
  assert.match(html, /The image appears decorative, but its purpose needs confirmation/);
  assert.match(html, /LLM severity:<\/strong> Minor/);
  assert.match(html, /Axe impact:<\/strong> serious/);
});

test('keeps older assessments renderable when shortReason is absent', () => {
  const manifest = {
    url: 'https://example.test/', timestamp: '2026-01-01', testEngine: { name: 'axe', version: '4' },
    counts: { violations: 1, violationElements: 1, needsReviewElements: 0, passedRules: 0 },
    findings: [{ id: 'violation:0:0', kind: 'violation', ruleId: 'image-alt', description: 'Image needs alt',
      axeImpact: 'serious', tags: [], helpUrl: '', target: ['img'], html: '<img>', failureSummary: '', checks: [] }]
  };
  const assessment = { summary: 'Summary', items: [{ id: 'violation:0:0', severity: 'Serious',
    reason: 'The image conveys meaning. Its text alternative is missing.', fix: 'Add alt text.', rank: 1 }] };
  const html = renderReport(manifest, assessment);
  assert.match(html, /<td class="rationale-cell">The image conveys meaning\.<\/td>/);
  assert.match(html, /LLM reasoning:<\/strong> The image conveys meaning\. Its text alternative is missing\./);
});

test('renders the empty report state with the same standalone layout', () => {
  const manifest = {
    url: 'https://example.test/', timestamp: '2026-01-01T12:00:00Z',
    testEngine: { name: 'axe-core', version: '4' },
    counts: { violations: 0, violationElements: 0, needsReviewElements: 0, passedRules: 32 },
    findings: []
  };
  const html = renderReport(manifest, { summary: 'No findings from this scan.', items: [] });
  assert.match(html, /Top 0 priorities/);
  assert.match(html, /No findings to rank/);
  assert.match(html, /Axe reported no violations or items needing review/);
  assert.match(html, /<style>[\s\S]*<\/style>/);
  assert.match(html, /<time datetime="2026-01-01T12:00:00\.000Z">/);
});

test('scans an actual local mock page with axe and saves JSON', async (t) => {
  const page = await readFile(fixturePath);
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    response.end(page);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => server.close());
  const dir = await mkdtemp(join(tmpdir(), 'accessibility-checker-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const url = `http://127.0.0.1:${server.address().port}/`;
  const env = { ...process.env, ACCESSIBILITY_CHECKER_FORCE_PRIVATE_NODE: '1' };
  if (process.env.ACCESSIBILITY_CHECKER_FRESH_BOOTSTRAP_TEST === '1') {
    env.ACCESSIBILITY_CHECKER_CACHE_DIR = await mkdtemp(join(tmpdir(), 'accessibility-bootstrap-'));
    t.after(() => rm(env.ACCESSIBILITY_CHECKER_CACHE_DIR, { recursive: true, force: true }));
  }
  const scan = await runCommand(launcherProgram, launcherArgs(url, dir), env);
  const cache = env.ACCESSIBILITY_CHECKER_CACHE_DIR || defaultCacheRoot();
  const browserCache = join(cache, 'browser');
  const platform = detectBrowserPlatform();
  let chrome = computeExecutablePath({ browser: Browser.CHROME, buildId: '159.0.8154.59', platform, cacheDir: browserCache });
  let driver = computeExecutablePath({ browser: Browser.CHROMEDRIVER, buildId: '159.0.8154.59', platform, cacheDir: browserCache });
  if (process.platform === 'darwin' && !process.env.ACCESSIBILITY_CHECKER_FRESH_BOOTSTRAP_TEST) {
    const macPlatform = process.arch === 'arm64' ? 'mac-arm64' : 'mac-x64';
    const legacy = join(browserCache, '159.0.8154.59', macPlatform);
    const legacyChrome = join(legacy, `chrome-${macPlatform}`, 'Google Chrome for Testing.app', 'Contents', 'MacOS', 'Google Chrome for Testing');
    try {
      await stat(legacyChrome);
      chrome = legacyChrome;
      driver = join(legacy, `chromedriver-${macPlatform}`, 'chromedriver');
    } catch { /* New installations use the Puppeteer cache layout. */ }
  }
  if (scan.code !== 0 && process.platform === 'linux') {
    const chromeArgs = ['--headless', '--disable-gpu', '--dump-dom', 'about:blank'];
    if (env.ACCESSIBILITY_CHECKER_CHROME_NO_SANDBOX === '1') chromeArgs.push('--no-sandbox');
    const preflight = await runCommand(chrome, chromeArgs, env);
    assert.equal(scan.code, 0, `${scan.stderr}\nChrome preflight (exit ${preflight.code}): ${preflight.stderr}`);
  }
  assert.equal(scan.code, 0, scan.stderr);
  const before = [await stat(chrome), await stat(driver)];
  const prepareEnv = { ...env };
  if (process.platform !== 'win32') {
    const offlineBin = join(dir, 'offline-bin');
    await mkdir(offlineBin);
    const offlineCurl = join(offlineBin, 'curl');
    await writeFile(offlineCurl, '#!/bin/sh\necho "Unexpected download" >&2\nexit 99\n');
    await chmod(offlineCurl, 0o755);
    prepareEnv.PATH = `${offlineBin}:${env.PATH}`;
  }
  const prepareAgain = await runCommand(launcherProgram, launcherArgs('--prepare'), prepareEnv);
  assert.equal(prepareAgain.code, 0, prepareAgain.stderr);
  assert.doesNotMatch(prepareAgain.stderr, /Unexpected download/);
  const after = [await stat(chrome), await stat(driver)];
  assert.deepEqual(after.map((item) => item.mtimeMs), before.map((item) => item.mtimeMs));
  const manifest = JSON.parse(await readFile(join(dir, 'findings.json'), 'utf8'));
  assert.equal(manifest.url, url);
  assert.ok(manifest.findings.some((finding) => finding.ruleId === 'image-alt'));
  assert.ok(manifest.findings.some((finding) => finding.ruleId === 'button-name'));
  assert.ok(Array.isArray(JSON.parse(await readFile(join(dir, 'axe-results.json'), 'utf8'))));
  const assessment = {
    summary: 'The mock page has unlabeled controls and an image without alternative text.',
    items: manifest.findings.map((finding, index) => ({
      id: finding.id, severity: 'Serious', shortReason: 'This element may block an assistive technology user.',
      reason: 'The element may be unusable with assistive technology.',
      fix: 'Provide an accessible name or text alternative.', rank: index + 1
    }))
  };
  await writeFile(join(dir, 'assessment.json'), JSON.stringify(assessment));
  const render = await runCommand(launcherProgram, launcherArgs('--render', dir), env);
  assert.equal(render.code, 0, render.stderr);
  const html = await readFile(join(dir, 'report.html'), 'utf8');
  assert.match(html, /Top \d+ priorities/);
  assert.match(html, /image-alt/);
  assert.match(html, /button-name/);
});
