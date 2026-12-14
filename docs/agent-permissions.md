# Agent permissions

The agent needs permission for these specific operations. Approval prompts and sandbox settings vary by agent; in Claude Code, review them with [`/permissions`](https://code.claude.com/docs/en/permissions).

| Operation | Access needed | When |
| --- | --- | --- |
| Install the skill | Download from `github.com` (and possibly `codeload.github.com` for a GitHub archive); write the complete skill directory to the agent's skill location, such as `~/.codex/skills/accessibility-checker/` or `~/.claude/skills/accessibility-checker/`. | Once, or when updating the skill |
| Run the scanner | Read the installed skill files; execute the bundled scripts with `bash` on macOS/Linux or PowerShell on Windows, plus `node`, `npm`, Chrome for Testing, and ChromeDriver. The macOS/Linux launcher uses `curl`, `tar`, `awk`, and `sha256sum` or `shasum`; the Windows launcher uses PowerShell download, archive, and hash commands. The shared setup uses `@puppeteer/browsers` to install Chrome and ChromeDriver. | Each scan; downloads and installation occur only when a tool is missing from the cache |
| Download runtime and tools | Make HTTPS requests to `nodejs.org` if a compatible Node.js runtime is unavailable, `registry.npmjs.org` when installing the locked npm packages, and `storage.googleapis.com` for Chrome for Testing and ChromeDriver unless both browser paths are supplied. | First use or a cache miss |
| Open the page | Make HTTP(S) requests to the requested URL, including `localhost` or another loopback address, and to any origins used by that page's resources. | Each scan |
| Save results | Write to the platform cache (`~/Library/Caches/accessibility-checker/` on macOS, `${XDG_CACHE_HOME:-~/.cache}/accessibility-checker/` on Linux, or `%LOCALAPPDATA%\accessibility-checker\` on Windows), or `ACCESSIBILITY_CHECKER_CACHE_DIR`, and the chosen report directory; read the resulting JSON to assess findings and render the report. The default report directory is `accessibility-reports/` in the current workspace. | Each scan; cache writes occur when installing tools |

The automated scan does not require `sudo` or administrator access, global npm installation, macOS Screen Recording, Accessibility control of the desktop, or Claude Code's browser integration. Some Linux installations need additional system Chrome libraries; the agent should report them rather than installing OS packages without authorization. Cache deletion is needed only when you explicitly request it.

Some Linux hosts block Chrome's sandbox. If Chrome reports `No usable sandbox`, the agent may retry with `ACCESSIBILITY_CHECKER_CHROME_NO_SANDBOX=1` after explaining that this disables Chrome's browser sandbox for the scan. The default keeps the sandbox enabled.
