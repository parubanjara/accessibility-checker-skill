# Accessibility Checker Skill

This repository contains a skill that scans **one web page** with Deque's local `@axe-core/cli` and creates a standalone HTML accessibility report. It preserves axe's JSON results and adds a separate, **reasoned LLM severity assessment** for every reported element using axe's impact levels. The default summary highlights the **top 10** priorities. The project uses [WCAG 2.1](https://www.w3.org/TR/WCAG21/) as its reference.

## Example report

<a href="https://parubanjara.github.io/repos/accessibility-checker-skill/report.html">
  <img src="images/preview_600x844.jpg" alt="Example accessibility report with scan results, LLM evaluation, and a priority table comparing axe impact with LLM severity" width="300" align="right" hspace="10">
</a>

[Explore the LSA homepage accessibility report](https://parubanjara.github.io/repos/accessibility-checker-skill/report.html). It shows the top five priorities in a table comparing axe impact, LLM severity, and a brief rationale. Each priority links to its full evidence, reasoning, and suggested fix.

## Table of contents

- [Example report](#example-report)
- [Install the skill](#install-the-skill)
  - [What's included](#whats-included)
- [Use the skill](#use-the-skill)
- [Understanding the results](#understanding-the-results)
- [Requirements](docs/requirements.md)
- [Agent permissions](docs/agent-permissions.md)
- [Test](#test)

## Install the skill

### Codex

Give Codex this prompt:

> Use $skill-installer to install the `accessibility-checker` skill from `https://github.com/parubanjara/accessibility-checker-skill`, using the `accessibility-checker` directory in that repository. Tell me when the skill will be available.

### Claude Code

Give Claude Code this prompt:

> Install the `accessibility-checker` directory from `https://github.com/parubanjara/accessibility-checker-skill` as a personal skill at `~/.claude/skills/accessibility-checker/`. Keep the entire directory, including its scripts and package files. Tell me when `/accessibility-checker` is available.

Claude Code loads [personal skills](https://code.claude.com/docs/en/skills#choose-where-skills-load) from `~/.claude/skills/`.

### What's included

These files, steps, and guides support the installation:

| Item                                   | Purpose                                                                                |
| -------------------------------------- | -------------------------------------------------------------------------------------- |
| Installation                           | The agent installs the complete skill directory and sets up its tools when first used. |
| `SKILL.md`                             | Instructions the agent follows to scan and assess a page.                              |
| `scripts/`                             | Launchers, setup, scanning, and report rendering.                                      |
| `assets/`                              | HTML and CSS used to render standalone reports.                                        |
| `package.json` and `package-lock.json` | Pinned npm dependencies.                                                               |
| `LICENSE`                              | MIT license for the installed skill.                                                   |
| [Requirements](docs/requirements.md)   | Supported platforms and setup needs.                                                   |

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

The agent runs the local axe tool, assesses the results, and renders the report. The priority table compares axe impact and LLM severity, includes a brief LLM rationale, and links each finding to its full detail below. By default, the agent gives you the HTML report and links to the raw JSON files: `axe-results.json`, `findings.json`, and `assessment.json`.

### Codex

> Use $accessibility-checker to scan `{URL}`. Save the report in `{REPORT_DIR}`. Highlight the top `{TOP_N}` priorities. Page context: `{PAGE_CONTEXT}`. When finished, `{CACHE_ACTION}`.

Example:

> Use $accessibility-checker to scan `http://localhost:3000/checkout`. Save the report in `accessibility-reports/checkout-audit`. Highlight the top 6 priorities. This page's main task is completing a purchase. Keep cached tools for later scans.

### Claude Code

> /accessibility-checker Scan `{URL}`. Save the report in `{REPORT_DIR}`. Highlight the top `{TOP_N}` priorities. Page context: `{PAGE_CONTEXT}`. When finished, `{CACHE_ACTION}`.

Example:

> /accessibility-checker Scan `http://localhost:3000/checkout`. Save the report in `accessibility-reports/checkout-audit`. Highlight the top 6 priorities. This page's main task is completing a purchase. Keep cached tools for later scans.

## Understanding the results

An automated scan can identify many issues, but it cannot establish WCAG conformance. The report distinguishes axe impact from the LLM's severity judgment and flags findings that need manual review.

## Test

Run the local tests with `npm test --prefix accessibility-checker`.

The [cross-platform CI workflow](.github/workflows/cross-platform.yml) runs only when started manually; pushes and pull requests do not start it. To run it, open **Actions → Cross-platform checks → Run workflow** in GitHub and choose a branch. If you use GitHub CLI, run `gh workflow run cross-platform.yml --ref main`. View results on the workflow's Actions page.

For tests in this repository, save reports under `accessibility-reports/`. That directory is ignored by Git.
