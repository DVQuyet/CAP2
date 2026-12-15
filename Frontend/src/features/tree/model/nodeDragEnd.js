export function resolveNodeDragAction({ cancelled, moved, deltaX, deltaY }, kind) {
  if (cancelled) return "cancel";
  // Thẻ cá nhân xét độ dời sau khi căn lưới, thẻ hiển thị xét ngưỡng kéo.
  const dragged = kind === "person" ? deltaX || deltaY : moved;
  return dragged ? "move" : "click";
}
