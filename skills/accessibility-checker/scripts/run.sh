#!/usr/bin/env bash
set -euo pipefail

skill_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
case ${1:-} in
  --help|-h)
    cat <<'HELP'
Usage:
  bash scripts/run.sh URL [REPORT_DIR]
  bash scripts/run.sh --render REPORT_DIR [TOP_COUNT]
  bash scripts/run.sh --prepare

Run from the caller's workspace using the path to this skill's scripts/run.sh.
REPORT_DIR defaults to a timestamped accessibility-reports/ directory.
TOP_COUNT defaults to 10. The tool cache remains for later scans.
HELP
    exit 0
    ;;
  --prepare) [[ $# -eq 1 ]] || { echo 'Usage: bash scripts/run.sh --prepare' >&2; exit 1; } ;;
  --render) [[ $# -ge 2 && $# -le 3 ]] || { echo 'Usage: bash scripts/run.sh --render REPORT_DIR [TOP_COUNT]' >&2; exit 1; } ;;
  *)
    [[ $# -ge 1 && $# -le 2 ]] || { echo 'Usage: bash scripts/run.sh URL [REPORT_DIR]' >&2; exit 1; }
    [[ $1 == http://* || $1 == https://* ]] || { echo 'Provide one absolute http:// or https:// URL.' >&2; exit 1; }
    ;;
esac
if [[ $(uname -s) != Darwin ]]; then
  echo 'Automatic runtime and browser setup currently supports macOS only.' >&2
  exit 1
fi

case $(uname -m) in
  arm64) platform=darwin-arm64; chrome_platform=mac-arm64 ;;
  x86_64) platform=darwin-x64; chrome_platform=mac-x64 ;;
  *) echo "Unsupported macOS architecture: $(uname -m)" >&2; exit 1 ;;
esac

cache_root=${ACCESSIBILITY_CHECKER_CACHE_DIR:-${HOME:?HOME is required}/Library/Caches/accessibility-checker}
[[ $cache_root == /* ]] || cache_root="$PWD/$cache_root"
mkdir -p "$cache_root"
export ACCESSIBILITY_CHECKER_CACHE_DIR=$cache_root

node_version=v24.24.0
node_bin=''
if [[ ${ACCESSIBILITY_CHECKER_FORCE_PRIVATE_NODE:-0} != 1 ]] && command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  if node -e 'const m=Number(process.versions.node.split(".")[0]); process.exit(m >= 22 && m < 27 ? 0 : 1)' >/dev/null 2>&1; then
    node_bin=$(command -v node)
  fi
fi

if [[ -z $node_bin ]]; then
  for required in curl tar shasum awk; do
    command -v "$required" >/dev/null 2>&1 || { echo "Missing bootstrap tool: $required" >&2; exit 1; }
  done
  node_name="node-${node_version}-${platform}"
  node_home="$cache_root/node/$node_version/$platform"
  node_bin="$node_home/$node_name/bin/node"
  if [[ ! -x $node_bin ]]; then
    mkdir -p "$node_home"
    node_archive="$node_home/$node_name.tar.xz"
    checksums="$node_home/SHASUMS256.txt"
    curl -fLsS --retry 2 -o "$node_archive" "https://nodejs.org/download/release/$node_version/$node_name.tar.xz"
    curl -fLsS --retry 2 -o "$checksums" "https://nodejs.org/download/release/$node_version/SHASUMS256.txt"
    bash "$skill_dir/scripts/verify-node.sh" "$node_archive" "$checksums"
    tar -xJf "$node_archive" -C "$node_home"
    rm "$node_archive" "$checksums"
  fi
fi

export PATH="$(dirname "$node_bin"):$PATH"
"$node_bin" --version >/dev/null
command -v npm >/dev/null 2>&1 || { echo 'npm is unavailable with the selected Node.js runtime.' >&2; exit 1; }

if [[ ${1:-} == --render ]]; then
  shift
  exec "$node_bin" "$skill_dir/scripts/render.mjs" "$@"
fi

if [[ -n ${AXE_CHROME_PATH:-} || -n ${AXE_CHROMEDRIVER_PATH:-} ]]; then
  if [[ -z ${AXE_CHROME_PATH:-} || -z ${AXE_CHROMEDRIVER_PATH:-} ]]; then
    echo 'Set both AXE_CHROME_PATH and AXE_CHROMEDRIVER_PATH for a browser override.' >&2
    exit 1
  fi
  [[ $AXE_CHROME_PATH == /* && $AXE_CHROMEDRIVER_PATH == /* ]] || { echo 'Browser override paths must be absolute.' >&2; exit 1; }
else
  for required in curl unzip; do
    command -v "$required" >/dev/null 2>&1 || { echo "Missing browser setup tool: $required" >&2; exit 1; }
  done
  chrome_version=159.0.8154.59
  browser_home="$cache_root/browser/$chrome_version/$chrome_platform"
  mkdir -p "$browser_home"
  chrome_zip="$browser_home/chrome-$chrome_platform.zip"
  driver_zip="$browser_home/chromedriver-$chrome_platform.zip"
  AXE_CHROME_PATH="$browser_home/chrome-$chrome_platform/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"
  AXE_CHROMEDRIVER_PATH="$browser_home/chromedriver-$chrome_platform/chromedriver"
  if [[ ! -x $AXE_CHROME_PATH ]]; then
    curl -fLsS --retry 2 -o "$chrome_zip" "https://storage.googleapis.com/chrome-for-testing-public/$chrome_version/$chrome_platform/chrome-$chrome_platform.zip"
    unzip -oq "$chrome_zip" -d "$browser_home"
    rm "$chrome_zip"
  fi
  if [[ ! -x $AXE_CHROMEDRIVER_PATH ]]; then
    curl -fLsS --retry 2 -o "$driver_zip" "https://storage.googleapis.com/chrome-for-testing-public/$chrome_version/$chrome_platform/chromedriver-$chrome_platform.zip"
    unzip -oq "$driver_zip" -d "$browser_home"
    rm "$driver_zip"
  fi
fi

[[ -x $AXE_CHROME_PATH && -x $AXE_CHROMEDRIVER_PATH ]] || { echo 'Chrome or ChromeDriver is not executable.' >&2; exit 1; }
export AXE_CHROME_PATH AXE_CHROMEDRIVER_PATH
chrome_info=$("$AXE_CHROME_PATH" --version)
driver_info=$("$AXE_CHROMEDRIVER_PATH" --version)
chrome_actual=$(printf '%s\n' "$chrome_info" | awk '{print $NF}')
driver_actual=$(printf '%s\n' "$driver_info" | awk '{print $2}')
if [[ ${chrome_actual%.*} != "${driver_actual%.*}" ]]; then
  echo "Chrome/ChromeDriver version mismatch: $chrome_actual versus $driver_actual" >&2
  exit 1
fi
printf '%s\n%s\n' "$chrome_info" "$driver_info"
"$node_bin" "$skill_dir/scripts/setup.mjs"

if [[ ${1:-} == --prepare ]]; then
  echo "Environment ready in $cache_root"
  exit 0
fi
exec "$node_bin" "$skill_dir/scripts/scan.mjs" "$@"
