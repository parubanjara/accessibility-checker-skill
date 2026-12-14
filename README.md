# Accessibility Checker Skill

This repository contains a skill that scans **one web page** with Deque's local `@axe-core/cli` and creates a standalone HTML accessibility report. It preserves axe's JSON results and adds a separate, reasoned LLM severity assessment for every reported element using axe's impact levels. The default summary highlights the **top 10** priorities. The project uses [WCAG 2.1](https://www.w3.org/TR/WCAG21/) as its reference.

## Table of contents

- [Install the skill](#install-the-skill)
- [Use the skill](#use-the-skill)
- [Understanding the results](#understanding-the-results)
- [Agent permissions](#agent-permissions)
- [Test](#test)

## Install the skill

<details>
<summary>Codex installation command</summary>

Give Codex this prompt:

> Use $skill-installer to install the `accessibility-checker` skill from `https://github.com/parubanjara/accessibility-checker-skills`, using the `accessibility-checker` directory in that repository. Tell me when the skill will be available.

</details>

<details>
<summary>Claude Code installation command</summary>

Give Claude Code this prompt:

> Install the `accessibility-checker` directory from `https://github.com/parubanjara/accessibility-checker-skills` as a personal skill at `~/.claude/skills/accessibility-checker/`. Keep the entire directory, including its scripts and package files. Tell me when `/accessibility-checker` is available.

Claude Code loads [personal skills](https://code.claude.com/docs/en/skills#choose-where-skills-load) from `~/.claude/skills/`.

</details>

Both agents should install the entire skill directory, including `SKILL.md`, `LICENSE`, `package.json`, `package-lock.json`, and `scripts/`.

The skill currently supports **macOS**. The agent installs its tools when first used, so you do not need to set up Node.js or Chrome. First use needs internet access and permission to download and run software. Cached tools use several hundred megabytes of disk space and remain available for later runs unless you ask the agent to remove them. Linux and Windows setup is not yet supported.

## Use the skill

Use these parts to construct your prompt:

| Part | Placeholder | What to provide | Default |
| --- | --- | --- | --- |
| Page to scan | `{URL}` | One absolute `http://` or `https://` URL, including `localhost`. | Required |
| Report location | `{REPORT_DIR}` | Directory for the HTML report and JSON files. | Timestamped folder in `accessibility-reports/` under the current workspace |
| Priority count | `{TOP_N}` | Number of issues to highlight. | 10 |
| Page context | `{PAGE_CONTEXT}` | Page purpose, important user tasks, or a state to inspect. | No additional context |
| Cache action | `{CACHE_ACTION}` | Keep cached tools, or ask the agent to remove them after the scan. | Keep cached tools |

Replace `{URL}` in either prompt; replace or omit the optional sentences.

<details>
<summary>Codex usage command</summary>

> Use $accessibility-checker to scan `{URL}`. Save the report in `{REPORT_DIR}`. Highlight the top `{TOP_N}` priorities. Page context: `{PAGE_CONTEXT}`. When finished, `{CACHE_ACTION}`.

Example:

> Use $accessibility-checker to scan `http://localhost:3000/checkout`. Save the report in `accessibility-reports/checkout-audit`. Highlight the top 6 priorities. This page's main task is completing a purchase. Keep cached tools for later scans.

</details>

<details>
<summary>Claude Code usage command</summary>

> /accessibility-checker Scan `{URL}`. Save the report in `{REPORT_DIR}`. Highlight the top `{TOP_N}` priorities. Page context: `{PAGE_CONTEXT}`. When finished, `{CACHE_ACTION}`.

Example:

> /accessibility-checker Scan `http://localhost:3000/checkout`. Save the report in `accessibility-reports/checkout-audit`. Highlight the top 6 priorities. This page's main task is completing a purchase. Keep cached tools for later scans.

Claude Code uses [`/skill-name` to invoke a skill](https://code.claude.com/docs/en/skills). Enter the slash command at the start of the message.

</details>

The agent runs the local axe tool, assesses the results, and renders the report. By default, it gives you the HTML report and links to the raw JSON files: `axe-results.json`, `findings.json`, and `assessment.json`.

## Understanding the results

An automated scan can identify many issues, but it cannot establish WCAG conformance. The report distinguishes axe impact from the LLM's severity judgment and flags findings that need manual review.

## Agent permissions

The agent needs permission for these specific operations. Approval prompts and sandbox settings vary by agent; in Claude Code, review them with [`/permissions`](https://code.claude.com/docs/en/permissions).

| Operation | Access needed | When |
| --- | --- | --- |
| Install the skill | Download from `github.com` (and possibly `codeload.github.com` for a GitHub archive); write the complete skill directory to the agent's skill location, such as `~/.codex/skills/accessibility-checker/` or `~/.claude/skills/accessibility-checker/`. | Once, or when updating the skill |
| Run the scanner | Read the installed skill files; execute `bash` and the bundled scripts, `node`, `npm`, Chrome for Testing, and ChromeDriver. The launcher also calls macOS tools including `curl`, `tar`, `unzip`, `shasum`, and `awk`. | Each scan; downloads and installation occur only when a tool is missing from the cache |
| Download runtime and tools | Make HTTPS requests to `nodejs.org` if a compatible Node.js runtime is unavailable, `registry.npmjs.org` when installing the locked npm packages, and `storage.googleapis.com` for Chrome for Testing and ChromeDriver unless both browser paths are supplied. | First use or a cache miss |
| Open the page | Make HTTP(S) requests to the requested URL, including `localhost` or another loopback address, and to any origins used by that page's resources. | Each scan |
| Save results | Write to `~/Library/Caches/accessibility-checker/` (or `ACCESSIBILITY_CHECKER_CACHE_DIR`) and the chosen report directory; read the resulting JSON to assess findings and render the report. The default report directory is `accessibility-reports/` in the current workspace. | Each scan; cache writes occur when installing tools |

The automated scan does not require `sudo`, global npm installation, macOS Screen Recording, Accessibility control of the desktop, or Claude Code's browser integration. Cache deletion is needed only when you explicitly request it.

## Test

For tests in this repository, save reports under `accessibility-reports/`. That directory is ignored by Git.
