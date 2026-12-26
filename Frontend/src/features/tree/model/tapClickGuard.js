// Màn cảm ứng: hộp thoại mở ngay lúc nhấc ngón, rồi trình duyệt mới phát `click` của chính cú chạm đó.
// Cú `click` ấy rơi vào nút vừa hiện dưới ngón tay (vd "Tạo thêm con"), nên phải nuốt đúng một lần.

export const TAP_CLICK_WAIT_MS = 400;

// Gọi trong pointerdown của thẻ. Trả về hàm gỡ, hoặc null khi dùng chuột (chuột không bị lỗi này).
export function guardTapClick(target, event, wait = setTimeout) {
  if (!event || !["touch", "pen"].includes(event.pointerType)) return null;
  const release = () => {
    target.removeEventListener("click", swallow, true);
    target.removeEventListener("pointerdown", release, true);
    target.removeEventListener("pointerup", onUp, true);
    target.removeEventListener("pointercancel", release, true);
  };
  const swallow = (click) => {
    release();
    click.preventDefault();
    click.stopPropagation();
  };
  // Giữ lâu hoặc kéo thì có thể không có `click`: tự gỡ để không nuốt nhầm lần chạm sau.
  const onUp = () => { wait(release, TAP_CLICK_WAIT_MS); };
  target.addEventListener("click", swallow, true);
  target.addEventListener("pointerdown", release, true);
  target.addEventListener("pointerup", onUp, true);
  target.addEventListener("pointercancel", release, true);
  return release;
}
