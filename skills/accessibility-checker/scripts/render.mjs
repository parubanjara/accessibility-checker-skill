import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const severityValues = new Set(['Critical', 'Serious', 'Moderate', 'Minor']);
export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
})[char]);

function safeHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return ['http:', 'https:'].includes(parsed.protocol) ? parsed.href : '';
  } catch { return ''; }
}

function formatWcagTag(tag) {
  const level = /^wcag(2|21|22)(a|aa|aaa)$/i.exec(tag);
  if (level) return `WCAG ${level[1] === '2' ? '2.0' : `2.${level[1][1]}`} ${level[2].toUpperCase()}`;
  const criterion = /^wcag([1-4])(\d)(\d{1,2})$/i.exec(tag);
  if (criterion) return `WCAG ${criterion[1]}.${criterion[2]}.${criterion[3]}`;
  return tag;
}

export function validateAssessment(manifest, assessment) {
  if (!manifest || !Array.isArray(manifest.findings)) throw new Error('Invalid findings.json.');
  if (!assessment || !Array.isArray(assessment.items) || typeof assessment.summary !== 'string') {
    throw new Error('Assessment needs a summary and items array.');
  }
  const expected = new Set(manifest.findings.map((item) => item.id));
  const seenIds = new Set();
  const seenRanks = new Set();
  for (const item of assessment.items) {
    if (!expected.has(item.id) || seenIds.has(item.id)) throw new Error(`Unexpected or duplicate assessment ID: ${item.id}`);
    if (!severityValues.has(item.severity)) throw new Error(`Invalid LLM severity for ${item.id}`);
    if (typeof item.reason !== 'string' || !item.reason.trim() || typeof item.fix !== 'string' || !item.fix.trim()) {
      throw new Error(`Assessment for ${item.id} needs a reason and suggested fix.`);
    }
    if (!Number.isInteger(item.rank) || item.rank < 1 || item.rank > expected.size || seenRanks.has(item.rank)) {
      throw new Error(`Invalid or duplicate priority rank for ${item.id}`);
    }
    seenIds.add(item.id);
    seenRanks.add(item.rank);
  }
  if (seenIds.size !== expected.size) throw new Error(`Assess every finding: expected ${expected.size}, got ${seenIds.size}.`);
  return new Map(assessment.items.map((item) => [item.id, item]));
}

export function renderReport(manifest, assessment, topCount = 10) {
  if (!Number.isInteger(topCount) || topCount < 1) throw new Error('Top count must be a positive integer.');
  const byId = validateAssessment(manifest, assessment);
  const sorted = [...manifest.findings].sort((a, b) => byId.get(a.id).rank - byId.get(b.id).rank);
  const pageUrl = safeHttpUrl(manifest.url);
  const headingUrl = pageUrl ? `<a href="${escapeHtml(pageUrl)}">${escapeHtml(manifest.url)}</a>` : escapeHtml(manifest.url);
  const priorities = sorted.slice(0, topCount).map((item) => {
    const review = byId.get(item.id);
    return `<li><a href="#${escapeHtml(item.id)}">${escapeHtml(item.description)}</a> <span class="badge">${escapeHtml(review.severity)}</span> — ${escapeHtml(review.reason)}</li>`;
  }).join('\n');
  const findings = sorted.map((item) => {
    const review = byId.get(item.id);
    const ruleLink = safeHttpUrl(item.helpUrl);
    const ruleLabel = ruleLink ? `<a href="${escapeHtml(ruleLink)}">${escapeHtml(item.ruleId)}</a>` : escapeHtml(item.ruleId);
    const wcagTags = item.tags.filter((tag) => /^wcag/i.test(tag)).map(formatWcagTag).join(', ') || 'No WCAG tag (axe best practice or other rule)';
    return `<article id="${escapeHtml(item.id)}" class="finding">
      <h3>${escapeHtml(review.rank)}. ${escapeHtml(item.description)}</h3>
      <p><strong>Status:</strong> ${item.kind === 'needs-review' ? 'Needs manual review' : 'Violation'} · <strong>LLM severity:</strong> ${escapeHtml(review.severity)} · <strong>Axe impact:</strong> ${escapeHtml(item.axeImpact || 'Not assigned')}</p>
      <p><strong>Rule:</strong> ${ruleLabel} · <strong>WCAG tags:</strong> ${escapeHtml(wcagTags)}</p>
      <p><strong>Element:</strong> <code>${escapeHtml(JSON.stringify(item.target))}</code></p>
      <pre><code>${escapeHtml(item.html)}</code></pre>
      ${item.failureSummary ? `<p><strong>Axe guidance:</strong> ${escapeHtml(item.failureSummary)}</p>` : ''}
      ${item.checks.length ? `<p><strong>Check details:</strong> ${escapeHtml(item.checks.join(' '))}</p>` : ''}
      <p><strong>LLM reasoning:</strong> ${escapeHtml(review.reason)}</p>
      <p><strong>Suggested fix:</strong> ${escapeHtml(review.fix)}</p>
    </article>`;
  }).join('\n');
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Accessibility report — ${escapeHtml(manifest.url)}</title>
<style>
  :root { color-scheme: light dark; font: 16px/1.5 system-ui, sans-serif; }
  body { max-width: 75rem; margin: 0 auto; padding: 1.5rem; }
  a { text-decoration-thickness: .1em; text-underline-offset: .15em; }
  a:focus-visible { outline: 3px solid #bd5200; outline-offset: 3px; }
  .finding { border: 1px solid currentColor; border-radius: .4rem; padding: 1rem 1.25rem; margin: 1.25rem 0; }
  .badge { border: 1px solid currentColor; border-radius: .3rem; padding: .1rem .35rem; white-space: nowrap; }
  pre { overflow-x: auto; padding: .75rem; border: 1px solid currentColor; }
  code { overflow-wrap: anywhere; }
  li { margin-block: .6rem; }
</style></head><body>
<header><h1>Accessibility report</h1><p><strong>Page:</strong> ${headingUrl}</p><p><strong>Scan time:</strong> ${escapeHtml(manifest.timestamp || 'Unknown')} · <strong>Engine:</strong> ${escapeHtml(manifest.testEngine.name || 'axe')} ${escapeHtml(manifest.testEngine.version || '')}</p></header>
<main>
<section aria-labelledby="scope"><h2 id="scope">Scope and results</h2>
<p>This is an automated scan of one page, followed by LLM assessment of the reported items. It does not establish WCAG conformance. Manual testing is still needed.</p>
<p>${escapeHtml(manifest.counts.violationElements)} affected elements in ${escapeHtml(manifest.counts.violations)} failed rules; ${escapeHtml(manifest.counts.needsReviewElements)} elements need review; ${escapeHtml(manifest.counts.passedRules)} rules passed.</p>
<p><a href="axe-results.json">Download raw axe JSON</a> · <a href="findings.json">Download findings JSON</a> · <a href="assessment.json">Download LLM assessment JSON</a></p></section>
<section aria-labelledby="evaluation"><h2 id="evaluation">LLM evaluation</h2><p>${escapeHtml(assessment.summary)}</p></section>
<section aria-labelledby="priorities"><h2 id="priorities">Top ${Math.min(topCount, sorted.length)} priorities</h2>${priorities ? `<ol>${priorities}</ol>` : '<p>No findings to rank.</p>'}</section>
<section aria-labelledby="all-findings"><h2 id="all-findings">All findings</h2>${findings || '<p>Axe reported no violations or items needing review for this page.</p>'}</section>
</main></body></html>\n`;
}

export async function renderFromDir(dir, topCount = 10) {
  const target = resolve(dir);
  const [manifest, assessment] = await Promise.all([
    readFile(join(target, 'findings.json'), 'utf8').then(JSON.parse),
    readFile(join(target, 'assessment.json'), 'utf8').then(JSON.parse)
  ]);
  const html = renderReport(manifest, assessment, topCount);
  const reportPath = join(target, 'report.html');
  await writeFile(reportPath, html);
  return reportPath;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dir = process.argv[2];
  const topCount = process.argv[3] === undefined ? 10 : Number(process.argv[3]);
  if (!dir) { console.error('Usage: node scripts/render.mjs REPORT_DIR [TOP_COUNT]'); process.exitCode = 1; }
  else renderFromDir(dir, topCount).then((path) => console.log(path)).catch((error) => {
    console.error(error.message); process.exitCode = 1;
  });
}
