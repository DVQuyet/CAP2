// Mỗi lần kéo chỉ kết thúc một lần. Khi gỡ cây chỉ dọn tài nguyên, không cập nhật state.
export function trackPointer(target, pointerId, { move, up, cancel, cleanup }) {
  let active = true;
  const matches = (event) => pointerId == null || event.pointerId === pointerId;
  const onMove = (event) => {
    if (matches(event)) move?.(event);
  };
  const onDown = (event) => {
    if (!matches(event)) abort();
  };
  const finish = (event) => {
    if (!matches(event)) return;
    if (event.type === "pointercancel") abort();
    else if (dispose(true)) up?.(event);
  };
  const abort = () => {
    if (dispose()) cancel?.();
  };
  function dispose(committed = false) {
    if (!active) return false;
    active = false;
    target.removeEventListener("pointermove", onMove);
    target.removeEventListener("pointerup", finish);
    target.removeEventListener("pointercancel", finish);
    target.removeEventListener("pointerdown", onDown, true);
    target.removeEventListener("blur", abort);
    cleanup?.(committed);
    return true;
  }
  if (move) target.addEventListener("pointermove", onMove, { passive: false });
  target.addEventListener("pointerup", finish);
  target.addEventListener("pointercancel", finish);
  // Bắt cả ngón thứ hai trên thẻ chặn nổi bọt sự kiện.
  target.addEventListener("pointerdown", onDown, true);
  target.addEventListener("blur", abort);
  return { dispose, abort, finish };
}

// Chỉ hoàn tác phần đã vẽ tạm. Giữ các cập nhật từ máy chủ đến trong lúc kéo.
export function restorePreview(current, original, preview) {
  if (!preview) return current;
  const next = { ...current };
  for (const [key, value] of Object.entries(preview)) {
    if (!Object.is(current?.[key], value)) continue;
    if (Object.hasOwn(original ?? {}, key)) next[key] = original[key];
    else delete next[key];
  }
  return next;
}

export function restoreLinePreview(current, original, familyId, painted) {
  if (!current[familyId]) return current;
  const routes = restorePreview(current[familyId], original[familyId], painted);
  const next = { ...current, [familyId]: routes };
  if (!original[familyId] && !Object.keys(routes).length) delete next[familyId];
  return next;
}
