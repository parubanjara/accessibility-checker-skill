# Requirements

The skill supports **macOS and Linux on x64 or ARM64**, and **Windows on x64**. Install the complete `accessibility-checker` directory so the skill has its scripts, report assets, `package.json`, and `package-lock.json`.

The agent installs Node.js, npm packages, Chrome for Testing, and ChromeDriver in a local cache when needed. You do not need to install Node.js or Chrome yourself. First use requires internet access and permission to download and run software. Linux must have the system libraries Chrome needs; if they are missing, the agent reports the blocker.

Cached tools use several hundred megabytes of disk space and remain available for later runs unless you ask the agent to remove them. See [Agent permissions](agent-permissions.md) for the access needed to install and run the skill.
