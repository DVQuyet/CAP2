#!/bin/bash
# Chụp trang xem thử bộ ui-* (dev/ui-preview.html) ở 1280x800 và 390x844, từng phần, bằng Chrome headless.
# Ảnh 390px chụp trang trong iframe 390px (?frame=390) ở cửa sổ 600px rồi cắt bằng ffmpeg (như chat-shots.sh).
# Ảnh cao hơn màn hình: đặt UI_SHOT_TALL=1 để chụp cả phần (cửa sổ cao 2200px / 390px cao 2200px) thay vì đúng 800/844.
#   1) cd Frontend && npx vite --port 5199 --strictPort
#   2) bash dev/ui-shots.sh <thư mục ra> [đường dẫn chrome] [390_confirm_en để chỉ chụp ảnh đó]
out="${1:?Cần thư mục ra}"; mkdir -p "$out"
chrome="${2:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
base="${UI_PREVIEW_URL:-http://localhost:5199/dev/ui-preview.html}"
tmproot="${TMPDIR:-${TEMP:-/tmp}}"
tall="${UI_SHOT_TALL:-0}"
h1280=800; h390=844
if [ "$tall" = "1" ]; then h1280=2200; h390=2200; fi
shoot() { # tên, cỡ, query
  local file="$out/$1.png" profile
  profile="$(mktemp -d "$tmproot/ui-shots-XXXXXX")"
  command -v cygpath >/dev/null && file="$(cygpath -w "$file")"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --no-first-run --force-prefers-reduced-motion --user-data-dir="$profile" \
    --window-size="$2" --virtual-time-budget=6000 --screenshot="$file" "$base?$3" >/dev/null 2>&1
  rm -rf "$profile"
}
narrow() { # tên, query
  shoot "$1" "600,$h390" "$2&frame=390"
  if command -v ffmpeg >/dev/null; then
    ffmpeg -loglevel error -y -i "$out/$1.png" -vf "crop=390:$h390:0:0" "$out/$1.tmp.png" && mv "$out/$1.tmp.png" "$out/$1.png"
  fi
}
if [ "${3:-}" = "390_confirm_en" ]; then
  command -v cygpath >/dev/null && { out="$(cygpath -w "$out")"; chrome="$(cygpath -w "$chrome")"; }
  TREE_PREVIEW_URL="$base" exec node "$(dirname "$0")/tree-shots.mjs" "$out" "$chrome" confirm
fi
for section in buttons fields chips nav toast modal confirm; do
  shoot "1280_${section}" "1280,$h1280" "section=$section"
  narrow "390_${section}" "section=$section"
done
shoot "1280_chips_en" "1280,$h1280" "section=chips&lang=en"
narrow "390_confirm_en" "section=confirm&lang=en"
ls "$out"
