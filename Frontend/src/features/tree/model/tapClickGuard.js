// Màn cảm ứng: hộp thoại mở ngay lúc nhấc ngón, rồi trình duyệt mới phát `click` của chính cú chạm đó.
// Cú `click` ấy rơi vào nút vừa hiện dưới ngón tay (vd "Tạo thêm con"), nên phải nuốt đúng một lần.

export const TAP_CLICK_WAIT_MS = 400;
// Dạng đối tượng: EventTarget của Node 22 bỏ qua `true` trần khi gỡ, làm test đỏ trên CI.
const CAPTURE = { capture: true };

// Gọi trong pointerdown của thẻ. Trả về hàm gỡ, hoặc null khi dùng chuột (chuột không bị lỗi này).
export function guardTapClick(target, event, wait = setTimeout) {
  if (!event || !["touch", "pen"].includes(event.pointerType)) return null;
  const release = () => {
    target.removeEventListener("click", swallow, CAPTURE);
    target.removeEventListener("pointerdown", release, CAPTURE);
    target.removeEventListener("pointerup", onUp, CAPTURE);
    target.removeEventListener("pointercancel", release, CAPTURE);
  };
  const swallow = (click) => {
    release();
    click.preventDefault();
    click.stopPropagation();
  };
  // Giữ lâu hoặc kéo thì có thể không có `click`: tự gỡ để không nuốt nhầm lần chạm sau.
  const onUp = () => { wait(release, TAP_CLICK_WAIT_MS); };
  target.addEventListener("click", swallow, CAPTURE);
  target.addEventListener("pointerdown", release, CAPTURE);
  target.addEventListener("pointerup", onUp, CAPTURE);
  target.addEventListener("pointercancel", release, CAPTURE);
  return release;
}
