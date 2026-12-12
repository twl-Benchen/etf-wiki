#!/usr/bin/env bash
# 桌機與手機尺寸各跑一次所有冒煙腳本 (需要先照 smoke_node.mjs 開頭的說明準備 three.js)
set -eo pipefail
cd "$(dirname "$0")/.."
python3 build.py > /dev/null
node tests/smoke_node.mjs 3
for s in tests/smoke/*.mjs; do
  echo "== $s (桌機)"; SMOKE_SCRIPT="$PWD/$s" node tests/smoke_node.mjs 2 | tail -1
  echo "== $s (手機)"; TOUCH=1 W=390 H=844 SMOKE_SCRIPT="$PWD/$s" node tests/smoke_node.mjs 2 | tail -1
done
SEARCH='?tour=1' node tests/smoke_node.mjs 3 | tail -1
SEARCH='?cine=1' node tests/smoke_node.mjs 3 | tail -1
