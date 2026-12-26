// Quyết định khi nào cây tự canh cho vừa khung, và nhường cho lệnh "đưa tới một người" (tìm người, ?focus=, đường quan hệ).
// Lệnh đó thường mở nhánh đang thu gọn, làm chữ ký đổi; không nhường thì lần tự canh ghi đè chỗ vừa đưa tới.
const GROWTH_RATIO = 2;
const GROWTH_FLOOR = 10;

export function createAutoFitGuard() {
  let current = { signature: "", count: 0 };
  let settled = { signature: null, count: 0 };
  let held = false;
  let moves = 0;

  return {
    // Gọi mỗi khi cây vẽ xong: signature là các thứ do người dùng đổi (nhánh thu gọn, kiểu xem...), count là số thẻ.
    track(signature, count) { current = { signature, count }; },
    // Tải lại có thêm vài người thì giữ nguyên chỗ đang xem; chỉ canh lại khi cây lớn lên hẳn (nhập GEDCOM).
    needsFit: () => !held && (settled.signature !== current.signature || current.count > settled.count * GROWTH_RATIO + GROWTH_FLOOR),
    // Trả hàm cho biết lần tự canh vừa hẹn đã bị một lệnh đưa tới người thay thế chưa.
    begin() {
      const startedAt = moves;
      return () => held || moves !== startedAt;
    },
    isSettled: () => !held && settled.signature === current.signature,
    settle() { settled = current; },
    hold() { held = true; moves += 1; },
    release() { held = false; settled = current; },
  };
}
