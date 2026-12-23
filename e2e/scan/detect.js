// Chạy trong trang (page.evaluate). Trả về danh sách dấu hiệu lỗi bố cục. Chỉ đọc DOM, không sửa gì.
// Dùng: const findings = await page.evaluate(detectLayoutIssues)
export function detectLayoutIssues() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const out = { overflowX: null, offscreen: [], covered: [], nestedInteractive: [], clippedText: [], smallTargets: [], fixedOverlap: [], nestedScroll: [], brokenImages: [], duplicateIds: [], emptyButtons: [] };

  const label = (el) => {
    if (!el || !el.tagName) return "";
    const cls = typeof el.className === "string" ? el.className.trim().split(/\s+/).slice(0, 3).join(".") : "";
    const text = (el.getAttribute("aria-label") || el.innerText || el.value || "").trim().replace(/\s+/g, " ").slice(0, 40);
    return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ""}${cls ? `.${cls}` : ""}${text ? ` "${text}"` : ""}`;
  };
  const visible = (el) => {
    const s = getComputedStyle(el);
    if (s.display === "none" || s.visibility !== "visible" || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const push = (arr, item, max = 25) => { if (arr.length < max) arr.push(item); };
  const rect = (r) => `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)}`;

  // 1. Tràn ngang cả trang.
  const doc = document.documentElement;
  if (doc.scrollWidth > vw + 1) out.overflowX = { scrollWidth: doc.scrollWidth, viewport: vw };

  // Tổ tiên có cuộn ngang/ẩn tràn: phần tử lòi ra ngoài trong đó là chủ ý.
  const clippedByAncestor = (el) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const s = getComputedStyle(p);
      if (/(auto|scroll|hidden|clip)/.test(s.overflowX)) return true;
    }
    return false;
  };

  const all = Array.from(document.body.querySelectorAll("*")).filter(visible);

  // 2. Phần tử lòi ra ngoài mép màn hình.
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if ((r.right > vw + 2 || r.left < -2) && r.width <= vw * 3 && !clippedByAncestor(el)) {
      const pos = getComputedStyle(el).position;
      if (pos === "fixed" || el.children.length === 0 || out.overflowX) push(out.offscreen, { el: label(el), rect: rect(r), position: pos }, 15);
    }
  }

  // 3. Nút/link/ô nhập bị phần tử khác che (xét những cái đang nằm trong khung nhìn).
  const interactiveSel = 'a[href], button, input:not([type="hidden"]), select, textarea, [role="button"], [role="tab"], [role="menuitem"], [tabindex]:not([tabindex="-1"])';
  const interactive = Array.from(document.querySelectorAll(interactiveSel)).filter(visible);
  for (const el of interactive) {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    if (cx < 0 || cy < 0 || cx > vw || cy > vh) continue;
    if (el.disabled || getComputedStyle(el).pointerEvents === "none") continue;
    const top = document.elementFromPoint(cx, cy);
    if (!top || top === el || el.contains(top) || top.contains(el)) continue;
    const lab = top.closest("label");
    if (lab && (lab.control === el || lab.contains(el))) continue;
    push(out.covered, { el: label(el), rect: rect(r), by: label(top), byPosition: getComputedStyle(top).position, byZ: getComputedStyle(top).zIndex });
  }

  // 4. Phần tử tương tác lồng nhau (HTML không hợp lệ, bấm ra hành vi khó đoán).
  document.querySelectorAll('a a, a button, button a, button button, button input, button select, a input, [role="button"] button, button [role="button"], label label').forEach((el) => {
    if (visible(el)) push(out.nestedInteractive, { inner: label(el), outer: label(el.parentElement.closest('a, button, [role="button"], label')) });
  });

  // 5. Chữ bị cắt mà không có dấu "…".
  for (const el of all) {
    if (el.children.length > 0 || !(el.textContent || "").trim()) continue;
    const s = getComputedStyle(el);
    const cutX = el.scrollWidth > el.clientWidth + 1 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== "ellipsis";
    const cutY = el.scrollHeight > el.clientHeight + 2 && /(hidden|clip)/.test(s.overflowY) && !s.webkitLineClamp?.match(/\d/);
    if (cutX || cutY) push(out.clippedText, { el: label(el), rect: rect(el.getBoundingClientRect()), cut: cutX ? "ngang" : "dọc" }, 15);
  }

  // 6. Vùng chạm nhỏ (chỉ có nghĩa trên điện thoại).
  if (vw <= 480) {
    for (const el of interactive) {
      const r = el.getBoundingClientRect();
      if (r.top > vh * 3) continue;
      if ((r.width < 32 || r.height < 32) && !(el.tagName === "A" && getComputedStyle(el).display === "inline")) push(out.smallTargets, { el: label(el), size: `${Math.round(r.width)}x${Math.round(r.height)}` }, 20);
    }
  }

  // 7. Các phần tử fixed/sticky đè lên nhau.
  const pinned = all.filter((el) => /(fixed|sticky)/.test(getComputedStyle(el).position) && el.getBoundingClientRect().width > 8);
  for (let i = 0; i < pinned.length; i += 1) {
    for (let j = i + 1; j < pinned.length; j += 1) {
      const a = pinned[i]; const b = pinned[j];
      if (a.contains(b) || b.contains(a)) continue;
      const ra = a.getBoundingClientRect(); const rb = b.getBoundingClientRect();
      const w = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      const h = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
      if (w > 4 && h > 4) push(out.fixedOverlap, { a: label(a), aRect: rect(ra), aZ: getComputedStyle(a).zIndex, b: label(b), bRect: rect(rb), bZ: getComputedStyle(b).zIndex, overlap: `${Math.round(w)}x${Math.round(h)}` }, 12);
    }
  }

  // 8. Vùng cuộn lồng trong vùng cuộn (dễ kẹt cuộn trên điện thoại).
  const scrollers = all.filter((el) => /(auto|scroll)/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight + 4);
  for (const el of scrollers) {
    const parent = scrollers.find((p) => p !== el && p.contains(el));
    if (parent) push(out.nestedScroll, { inner: label(el), outer: label(parent) }, 10);
  }

  // 9. Ảnh hỏng, id trùng, nút không có tên.
  document.querySelectorAll("img").forEach((img) => { if (img.complete && img.naturalWidth === 0 && visible(img)) push(out.brokenImages, img.getAttribute("src")?.slice(0, 80), 10); });
  const ids = {};
  document.querySelectorAll("[id]").forEach((el) => { ids[el.id] = (ids[el.id] || 0) + 1; });
  out.duplicateIds = Object.entries(ids).filter(([, n]) => n > 1).map(([id, n]) => `${id} x${n}`).slice(0, 15);
  for (const el of interactive) {
    if (!/^(BUTTON|A)$/.test(el.tagName)) continue;
    const name = (el.getAttribute("aria-label") || el.getAttribute("title") || el.innerText || "").trim();
    const iconOnly = el.querySelector(".material-symbols-outlined, .material-icons") && name === (el.querySelector(".material-symbols-outlined, .material-icons")?.textContent || "").trim();
    if (!name || (iconOnly && !el.getAttribute("aria-label") && !el.getAttribute("title"))) push(out.emptyButtons, label(el), 15);
  }

  return out;
}
