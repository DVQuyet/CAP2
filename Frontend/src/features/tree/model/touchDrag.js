// Hàm thuần cho thao tác chạm/kéo thẻ và giới hạn zoom trên cây gia phả.

export const TOUCH_DRAG_THRESHOLD_PX = 10;

// Bỏ qua kéo thẻ khi là ngón thứ hai (đang chụm zoom) hoặc không phải chuột trái.
export function shouldSkipNodeDrag(event) {
  if (!event) return true;
  if (event.isPrimary === false) return true;
  if (event.button != null && event.button !== 0) return true;
  return false;
}

// Trên màn cảm ứng cần ngưỡng dịch lớn hơn để bấm chọn thẻ không vô tình làm xê dịch thẻ.
export function resolveDragThreshold(pointerType, baseThreshold = 0) {
  const base = Number(baseThreshold) || 0;
  return pointerType === "touch" ? Math.max(base, TOUCH_DRAG_THRESHOLD_PX) : base;
}

export function isScaleAtBound(scale, minScale = 0.12, maxScale = 2.6, epsilon = 0.005) {
  const value = Number(scale);
  if (!Number.isFinite(value)) return { atMin: false, atMax: false };
  return {
    atMin: value <= minScale + epsilon,
    atMax: value >= maxScale - epsilon,
  };
}
