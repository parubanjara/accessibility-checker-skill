export function normalizeResults(raw) {
  const pages = Array.isArray(raw) ? raw : [raw];
  if (pages.length !== 1 || !pages[0] || typeof pages[0] !== 'object') {
    throw new Error('Expected axe results for exactly one page.');
  }
  const page = pages[0];
  if (!Array.isArray(page.violations) || !Array.isArray(page.incomplete)) {
    throw new Error('Axe results must contain violations and incomplete arrays.');
  }
  const findings = [];
  for (const [kind, rules] of [['violation', page.violations], ['needs-review', page.incomplete]]) {
    for (let ruleIndex = 0; ruleIndex < rules.length; ruleIndex += 1) {
      const rule = rules[ruleIndex];
      for (let nodeIndex = 0; nodeIndex < (rule.nodes || []).length; nodeIndex += 1) {
        const node = rule.nodes[nodeIndex];
        findings.push({
          id: `${kind}:${ruleIndex}:${nodeIndex}`,
          kind,
          ruleId: rule.id,
          description: rule.help || rule.description || rule.id,
          axeImpact: node.impact || rule.impact || null,
          tags: rule.tags || [],
          helpUrl: rule.helpUrl || '',
          target: node.target || [],
          html: node.html || '',
          failureSummary: node.failureSummary || '',
          checks: [...(node.any || []), ...(node.all || []), ...(node.none || [])]
            .filter((check) => check.message)
            .map((check) => check.message)
        });
      }
    }
  }
  return {
    url: page.url || '',
    timestamp: page.timestamp || '',
    testEngine: page.testEngine || {},
    counts: {
      violations: page.violations.length,
      violationElements: findings.filter((item) => item.kind === 'violation').length,
      needsReviewElements: findings.filter((item) => item.kind === 'needs-review').length,
      passedRules: Array.isArray(page.passes) ? page.passes.length : 0
    },
    findings
  };
}
