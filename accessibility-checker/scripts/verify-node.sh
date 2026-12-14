#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 2 ]]; then
  echo 'Usage: bash verify-node.sh ARCHIVE SHASUMS256_FILE' >&2
  exit 1
fi
archive=$1
checksums=$2
name=$(basename "$archive")
expected=$(awk -v name="$name" '$2 == name {print $1}' "$checksums")
actual=$(shasum -a 256 "$archive" | awk '{print $1}')
if [[ -z $expected || $actual != "$expected" ]]; then
  echo 'Node.js download failed SHA-256 verification.' >&2
  exit 1
fi
