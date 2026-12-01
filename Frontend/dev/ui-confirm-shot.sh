#!/bin/bash
# Chụp riêng 390_confirm_en (hộp xác nhận tiếng Anh, 390x844) bằng tree-shots.mjs vì hộp nằm trên cùng của trang.
#   1) cd Frontend && npx vite --port 5199 --strictPort
#   2) bash dev/ui-confirm-shot.sh <thư mục ra> [đường dẫn chrome]
out="${1:?Cần thư mục ra}"; mkdir -p "$out"
chrome="${2:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
if command -v cygpath >/dev/null; then out="$(cygpath -w "$out")"; chrome="$(cygpath -w "$chrome")"; fi
TREE_PREVIEW_URL="${UI_PREVIEW_URL:-http://localhost:5199/dev/ui-preview.html}" exec node "$(dirname "$0")/tree-shots.mjs" "$out" "$chrome" confirm
