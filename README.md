# Accessibility Checker Skill

This repository contains an agent skill that you can use to evaluate the accessibility of a webpage. It scans the page with Deque's `@axe-core/cli` and creates a standalone HTML accessibility report. Axe runs its default rules, including WCAG-tagged and best-practice checks. The report displays Axe's results along with a separate, **reasoned LLM severity assessment** for every reported element, using Axe's impact levels.

## Table of contents

- [Example report](#example-report)
- [Install the skill](#install-the-skill)
- [Use the skill](#use-the-skill)
- [Understanding the results](#understanding-the-results)
- [Requirements](docs/requirements.md)
- [Agent permissions](docs/agent-permissions.md)
- [Test](#test)

## Example report

[Explore the LSA homepage accessibility report](https://parubanjara.github.io/repos/accessibility-checker-skill/report.html). It shows the top five priorities in a table comparing Axe impact, LLM severity, and a brief rationale. Each priority links to its full evidence, reasoning, and suggested fix.

The first two printed pages show the scan overview, LLM evaluation, and priority table. Select either image to open the full report.

<p align="center">
  <a href="https://parubanjara.github.io/repos/accessibility-checker-skill/report.html"><img src="images/report-page-1.jpg" alt="Example report page 1: scan overview with four summary counts" width="300"></a>
  <a href="https://parubanjara.github.io/repos/accessibility-checker-skill/report.html"><img src="images/report-page-2.jpg" alt="Example report page 2: LLM evaluation and top five priorities comparing Axe impact with LLM severity" width="300"></a>
</p>

## Install the skill

See the system [Requirements](docs/requirements.md) before installing the skill.

### Codex

Give Codex this prompt:

> Use $skill-installer to install the `accessibility-checker` skill from `https://github.com/parubanjara/accessibility-checker-skill`, using the `accessibility-checker` directory in that repository. Tell me when the skill will be available.

### Claude Code

Give Claude Code this prompt:

> Install the `accessibility-checker` directory from `https://github.com/parubanjara/accessibility-checker-skill` as a personal skill at `~/.claude/skills/accessibility-checker/`. Keep the entire directory, including its scripts and package files. Tell me when `/accessibility-checker` is available.

### What's included

The installed `accessibility-checker/` directory contains:

| File or directory                      | Purpose                                        |
| -------------------------------------- | ---------------------------------------------- |
| `SKILL.md`                             | Instructions to scan and assess a page.        |
| `scripts/`                             | Setup, scanning, and report rendering scripts. |
| `assets/`                              | HTML and CSS for standalone reports.           |
| `test/`                                | Mock page and automated tests.                 |
| `package.json` and `package-lock.json` | Pinned npm dependencies.                       |
| `LICENSE`                              | MIT license for the installed skill.           |

## Use the skill

Use these parts to construct your prompt:

| Part            | Placeholder      | What to provide                                                    | Default                                                                    |
| --------------- | ---------------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| Page to scan    | `{URL}`          | One absolute `http://` or `https://` URL, including `localhost`.   | Required                                                                   |
| Report location | `{REPORT_DIR}`   | Directory for the HTML report and JSON files.                      | Timestamped folder in `accessibility-reports/` under the current workspace |
| Priority count  | `{TOP_N}`        | Number of issues to highlight.                                     | 10                                                                         |
| Page context    | `{PAGE_CONTEXT}` | Page purpose, important user tasks, or a state to inspect.         | No additional context                                                      |
| Cache action    | `{CACHE_ACTION}` | Keep cached tools, or ask the agent to remove them after the scan. | Keep cached tools                                                          |

Replace `{URL}` in either prompt; replace or omit the optional sentences.

The agent runs the local Axe tool, assesses the results, and renders the report. The priority table compares Axe impact and LLM severity, includes a brief LLM rationale, and links each finding to its full detail below. By default, the agent gives you the HTML report and links to the raw JSON files: `axe-results.json`, `findings.json`, and `assessment.json`.

### Codex

> Use $accessibility-checker to scan `{URL}`. Save the report in `{REPORT_DIR}`. Highlight the top `{TOP_N}` priorities. Page context: `{PAGE_CONTEXT}`. When finished, `{CACHE_ACTION}`.

Example:

> Use $accessibility-checker to scan `http://localhost:3000/checkout`. Save the report in `accessibility-reports/checkout-audit`. Highlight the top 6 priorities. This page's main task is completing a purchase. Keep cached tools for later scans.

### Claude Code

> /accessibility-checker Scan `{URL}`. Save the report in `{REPORT_DIR}`. Highlight the top `{TOP_N}` priorities. Page context: `{PAGE_CONTEXT}`. When finished, `{CACHE_ACTION}`.

Example:

> /accessibility-checker Scan `http://localhost:3000/checkout`. Save the report in `accessibility-reports/checkout-audit`. Highlight the top 6 priorities. This page's main task is completing a purchase. Keep cached tools for later scans.

## Understanding the results

An automated scan can identify many issues, but it cannot establish WCAG conformance. The report distinguishes Axe impact from the LLM's severity judgment and flags findings that need manual review.

## Test

Run the local tests with `npm test --prefix accessibility-checker`.

The [cross-platform CI workflow](.github/workflows/cross-platform.yml) runs only when started manually; pushes and pull requests do not start it. To run it, open **Actions → Cross-platform checks → Run workflow** in GitHub and choose a branch. If you use GitHub CLI, run `gh workflow run cross-platform.yml --ref main`. View results on the workflow's Actions page.

For tests in this repository, save reports under `accessibility-reports/`. That directory is ignored by Git.
