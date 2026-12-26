// Mỗi khung hình chỉ vẽ giá trị mới nhất. Khi thả, bỏ khung chờ để không ghi đè kết quả cuối.
export function dragPreview(paint, frames = window) {
  let frame = null;
  let latest;
  function draw() {
    frame = null;
    paint(latest);
  }
  function schedule(value) {
    latest = value;
    if (frame === null) frame = frames.requestAnimationFrame(draw);
  }
  function cancel() {
    if (frame !== null) frames.cancelAnimationFrame(frame);
    frame = null;
  }
  function flush() {
    if (frame === null) return;
    cancel();
    draw();
  }
  return { schedule, cancel, flush };
}
