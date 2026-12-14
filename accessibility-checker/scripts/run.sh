#!/usr/bin/env bash
set -euo pipefail

skill_dir=$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)
if [[ ${1:-} == --help || ${1:-} == -h ]]; then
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
fi

case $(uname -s) in
  Darwin)
    cache_default="${HOME:?HOME is required}/Library/Caches/accessibility-checker"
    node_os=darwin
    ;;
  Linux)
    cache_default="${XDG_CACHE_HOME:-${HOME:?HOME is required}/.cache}/accessibility-checker"
    node_os=linux
    ;;
  *) echo 'Automatic setup supports macOS and Linux with this launcher. Use run.ps1 on Windows.' >&2; exit 1 ;;
esac
case $(uname -m) in
  arm64|aarch64) node_arch=arm64 ;;
  x86_64|amd64) node_arch=x64 ;;
  *) echo "Unsupported architecture: $(uname -m)" >&2; exit 1 ;;
esac

cache_root=${ACCESSIBILITY_CHECKER_CACHE_DIR:-$cache_default}
[[ $cache_root == /* ]] || cache_root="$PWD/$cache_root"
mkdir -p "$cache_root"
export ACCESSIBILITY_CHECKER_CACHE_DIR=$cache_root

node_version=v24.24.0
node_bin=''
if [[ ${ACCESSIBILITY_CHECKER_FORCE_PRIVATE_NODE:-0} != 1 ]] && command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1; then
  if node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit((a>22 || a===22 && b>=12) && a<27 ? 0 : 1)' >/dev/null 2>&1; then
    node_bin=$(command -v node)
  fi
fi

if [[ -z $node_bin ]]; then
  for required in curl tar awk; do
    command -v "$required" >/dev/null 2>&1 || { echo "Missing Node bootstrap tool: $required" >&2; exit 1; }
  done
  node_name="node-${node_version}-${node_os}-${node_arch}"
  node_home="$cache_root/node/$node_version/$node_os-$node_arch"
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
exec "$node_bin" "$skill_dir/scripts/runner.mjs" "$@"
