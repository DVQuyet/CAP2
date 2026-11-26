#!/bin/bash
# Chụp trang xem thử chat AI (dev/chat-preview.html) ở 1280x800 và 390x844, các trạng thái, bằng Chrome headless.
# Ảnh 390px chụp trang trong iframe 390px (?frame=390) ở cửa sổ 600px rồi cắt bằng ffmpeg (như layout-shots.sh).
#   1) cd Frontend && npx vite --port 5199 --strictPort
#   2) bash dev/chat-shots.sh <thư mục ra> [đường dẫn chrome]
out="${1:?Cần thư mục ra}"; mkdir -p "$out"
chrome="${2:-/c/Program Files/Google/Chrome/Application/chrome.exe}"
base="${CHAT_PREVIEW_URL:-http://localhost:5199/dev/chat-preview.html}"
tmproot="${TMPDIR:-${TEMP:-/tmp}}"
shoot() { # tên, cỡ, query
  local file="$out/$1.png" profile
  profile="$(mktemp -d "$tmproot/chat-shots-XXXXXX")"
  command -v cygpath >/dev/null && file="$(cygpath -w "$file")"
  "$chrome" --headless=new --disable-gpu --hide-scrollbars --no-first-run --force-prefers-reduced-motion --user-data-dir="$profile" \
    --window-size="$2" --virtual-time-budget=6000 --screenshot="$file" "$base?$3" >/dev/null 2>&1
  rm -rf "$profile"
}
narrow() { # tên, query
  shoot "$1" 600,1000 "$2&frame=390"
  if command -v ffmpeg >/dev/null; then
    ffmpeg -loglevel error -y -i "$out/$1.png" -vf crop=390:844:0:0 "$out/$1.tmp.png" && mv "$out/$1.tmp.png" "$out/$1.png"
  fi
}
for state in full answer clarify empty loading select; do
  shoot "1280_${state}" 1280,800 "state=$state"
  narrow "390_${state}" "state=$state"
done
shoot "1280_full_en" 1280,800 "state=full&lang=en"
narrow "390_answer_en" "state=answer&lang=en"
ls "$out"
