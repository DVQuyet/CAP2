#!/bin/bash
# Chụp trang dev/tree-preview.html ở đúng 390x844 và 1280x800 (không cắt cửa sổ Chrome).
#   1) cd Frontend && npx vite --port 5199 --strictPort
#   2) bash dev/tree-shots.sh <thư mục ra> [đường dẫn Chrome]
#   3) node dev/tree-shots-compare.mjs ../docs/anh/cay-A1/sau <thư mục ra> <thư mục diff>
# Truyền thêm "menu" ở cuối để chụp hai menu quản trị/quản lý tại 390px.
set -e
out="${1:?Cần thư mục ra}"
chrome="${2:-C:/Program Files/Google/Chrome/Application/chrome.exe}"
if command -v cygpath >/dev/null; then
  out="$(cygpath -w "$out")"
  chrome="$(cygpath -w "$chrome")"
fi
exec node "$(dirname "$0")/tree-shots.mjs" "$out" "$chrome" "${3:-}"
