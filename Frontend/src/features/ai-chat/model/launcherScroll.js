const STEP_PX = 10; // cuộn dưới mức này là rung tay, chưa tính là đổi hướng
const TOP_PX = 48;

// Nút trợ lý trên màn hẹp: cuộn xuống thì ẩn để không đè nội dung ở mép dưới, cuộn lên hoặc về đầu trang thì hiện lại.
// last là vị trí của lần đổi hướng gần nhất; trả lại đúng đối tượng cũ khi chưa có gì đổi.
export function nextLauncherScroll(state, y) {
  if (y <= TOP_PX) return state.away || state.last !== y ? { away: false, last: y } : state;
  if (Math.abs(y - state.last) < STEP_PX) return state;
  return { away: y > state.last, last: y };
}
