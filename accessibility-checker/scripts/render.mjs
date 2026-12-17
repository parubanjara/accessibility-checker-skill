import { readFileSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const severityValues = new Set(['Critical', 'Serious', 'Moderate', 'Minor']);
const reportTemplate = readFileSync(new URL('../assets/report-template.html', import.meta.url), 'utf8');
const reportCss = readFileSync(new URL('../assets/report.css', import.meta.url), 'utf8');
const sentenceSegmenter = new Intl.Segmenter('en', { granularity: 'sentence' });
const impactValues = new Set(['critical', 'serious', 'moderate', 'minor']);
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

function formatScanTime(value) {
  const date = new Date(value);
  if (!value || Number.isNaN(date.getTime())) return escapeHtml(value || 'Unknown');
  const iso = date.toISOString();
  return `<time datetime="${escapeHtml(iso)}">${escapeHtml(iso.slice(0, 16).replace('T', ' '))} UTC</time>`;
}

function firstSentence(value) {
  return sentenceSegmenter.segment(value)[Symbol.iterator]().next().value?.segment.trim() || value;
}

function impactCell(value) {
  const impact = String(value || '').toLowerCase();
  const cssClass = impactValues.has(impact) ? `severity-${impact}` : 'severity-neutral';
  const label = value ? impact[0].toUpperCase() + impact.slice(1) : 'Not assigned';
  return `<td class="severity-cell ${cssClass}">${escapeHtml(label)}</td>`;
}

function priorityTable(rows, count) {
  if (!rows) return '<p>No findings to rank.</p>';
  return `<p class="table-hint">Scroll the table horizontally to compare both ratings and read the rationale.</p>
<div class="table-scroll" role="region" aria-label="Priority comparison table" tabindex="0">
  <table class="priority-table">
    <caption class="sr-only">Top ${count} findings with axe impact, LLM severity, and a brief LLM rationale</caption>
    <colgroup><col class="rank-col"><col class="finding-col"><col class="rating-col"><col class="rating-col"><col class="rationale-col"></colgroup>
    <thead><tr><th scope="col">Rank</th><th scope="col">Finding</th><th scope="col">Axe impact</th><th scope="col">LLM severity</th><th scope="col">LLM rationale</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
</div>`;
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
    if (item.shortReason !== undefined && (typeof item.shortReason !== 'string' || !item.shortReason.trim())) {
      throw new Error(`Assessment for ${item.id} needs a nonempty shortReason when supplied.`);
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
    const status = item.kind === 'needs-review' ? 'Needs review' : 'Violation';
    const rationale = review.shortReason || firstSentence(review.reason);
    return `<tr><td class="rank-cell">${escapeHtml(review.rank)}</td><th scope="row" class="finding-cell"><a href="#${escapeHtml(item.id)}">${escapeHtml(item.description)}</a><span class="finding-status">${status}</span></th>${impactCell(item.axeImpact)}${impactCell(review.severity)}<td class="rationale-cell">${escapeHtml(rationale)}</td></tr>`;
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
  const slots = {
    PAGE_TITLE: escapeHtml(manifest.url),
    CSS: reportCss,
    PAGE_LINK: headingUrl,
    SCAN_TIME: formatScanTime(manifest.timestamp),
    ENGINE: `${escapeHtml(manifest.testEngine.name || 'axe')} ${escapeHtml(manifest.testEngine.version || '')}`,
    VIOLATION_ELEMENTS: escapeHtml(manifest.counts.violationElements),
    VIOLATIONS: escapeHtml(manifest.counts.violations),
    NEEDS_REVIEW_ELEMENTS: escapeHtml(manifest.counts.needsReviewElements),
    PASSED_RULES: escapeHtml(manifest.counts.passedRules),
    ASSESSMENT_SUMMARY: escapeHtml(assessment.summary),
    TOP_COUNT: Math.min(topCount, sorted.length),
    PRIORITY_CONTENT: priorityTable(priorities, Math.min(topCount, sorted.length)),
    FINDING_CONTENT: findings || '<p>Axe reported no violations or items needing review for this page.</p>'
  };
  return reportTemplate.replace(/\{\{([A-Z_]+)\}\}/g, (_match, key) => {
    if (!(key in slots)) throw new Error(`Unknown report template slot: ${key}`);
    return slots[key];
  });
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
