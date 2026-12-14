# Accessibility Checker Skill

This repository contains a skill that scans **one web page** with Deque's local `@axe-core/cli` and creates a standalone HTML accessibility report. It preserves axe's JSON results and adds a separate, reasoned LLM severity assessment for every reported element using axe's impact levels. The default summary highlights the **top 10** priorities. The project uses [WCAG 2.1](https://www.w3.org/TR/WCAG21/) as its reference.

## Table of contents

- [Install the skill](#install-the-skill)
- [Use the skill](#use-the-skill)
- [Test](#test)

## Install the skill

Once this repository is published on GitHub, give your agent this instruction:

> Install the `accessibility-checker` skill from `https://github.com/parubanjara/accessibility-checker-skills`. The skill is in `skills/accessibility-checker`. Use this agent's supported skill installation location, and tell me when it is ready.

The agent should install the entire skill directory, including `SKILL.md`, `LICENSE`, `package.json`, `package-lock.json`, and `scripts/`. The installation location varies by agent.

The skill currently supports **macOS**. The agent installs its tools when first used, so you do not need to set up Node.js or Chrome. First use needs internet access and permission to download and run software. Cached tools use several hundred megabytes of disk space and remain available for later runs unless you ask the agent to remove them. Linux and Windows setup is not yet supported.

## Use the skill

After loading the `accessibility-checker` skill, use these parts to construct your prompt:

| Part | Placeholder | What to provide | Default |
| --- | --- | --- | --- |
| Page to scan | `{URL}` | One absolute `http://` or `https://` URL, including `localhost`. | Required |
| Report location | `{REPORT_DIR}` | Directory for the HTML report and JSON files. | Timestamped folder in `accessibility-reports/` under the current workspace |
| Priority count | `{TOP_N}` | Number of issues to highlight. | 10 |
| Page context | `{PAGE_CONTEXT}` | Page purpose, important user tasks, or a state to inspect. | No additional context |
| Cache action | `{CACHE_ACTION}` | Keep cached tools, or ask the agent to remove them after the scan. | Keep cached tools |

Prompt template (replace `{URL}` and either replace or omit each optional sentence):

> Load the `accessibility-checker` skill and scan `{URL}`. Save the report in `{REPORT_DIR}`. Highlight the top `{TOP_N}` priorities. Page context: `{PAGE_CONTEXT}`. Preserve axe's impact rating and add a reasoned LLM severity assessment for every finding. When finished, `{CACHE_ACTION}`. Give me the HTML report and raw JSON.

Example with values:

> Load the accessibility-checker skill and scan `http://localhost:3000/checkout`. Save the report in `accessibility-reports/checkout-audit`. Highlight the top 6 priorities. This page's main task is completing a purchase. Preserve axe's impact rating and add your own reasoned severity assessment for every finding. Keep cached tools for later scans. Give me the HTML report and raw JSON.

The agent runs the local axe tool, assesses the results, and renders the report. The generated directory contains `axe-results.json`, `findings.json`, `assessment.json`, and `report.html`.

An automated scan can identify many issues, but it cannot establish WCAG conformance. The report distinguishes axe impact from the LLM's severity judgment and flags findings that need manual review.

## Test

For tests in this repository, save reports under `accessibility-reports/`. That directory is ignored by Git.
