// Khóa cuộn trang nền khi có hộp thoại. Đếm số hộp đang mở: chỉ hộp cuối cùng đóng mới trả lại cuộn,
// nên nhiều hộp đóng cùng lúc theo thứ tự bất kỳ cũng không làm trang bị kẹt.
let openCount = 0;
let previousOverflow = "";

export function lockPageScroll(body = document.body) {
  if (openCount === 0) {
    previousOverflow = body.style.overflow;
    body.style.overflow = "hidden";
  }
  openCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openCount -= 1;
    if (openCount === 0) body.style.overflow = previousOverflow;
  };
}
