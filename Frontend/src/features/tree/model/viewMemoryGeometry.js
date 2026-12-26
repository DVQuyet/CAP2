// Mức thu phóng đang đúng bằng mức cây tự canh thì không có gì riêng để nhớ (mở lại ở cửa sổ cỡ khác vẫn canh vừa khung).
export function isDefaultScale(scale, fitScale, tolerance = 0.011) {
  const a = Number(scale);
  const b = Number(fitScale);
  return Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tolerance;
}

// Đổi mức thu phóng của một khung nhìn {x, y, scale} mà giữ nguyên điểm đang ở giữa khung (size: { width, height }).
export function rescaleAroundCenter(fit, size, scale) {
  const from = Number(fit?.scale);
  const to = Number(scale);
  if (!(from > 0) || !(to > 0) || !Number.isFinite(to)) return fit;
  const centerX = (Number(size?.width) || 0) / 2;
  const centerY = (Number(size?.height) || 0) / 2;
  const ratio = to / from;
  return { x: centerX - (centerX - fit.x) * ratio, y: centerY - (centerY - fit.y) * ratio, scale: to };
}
