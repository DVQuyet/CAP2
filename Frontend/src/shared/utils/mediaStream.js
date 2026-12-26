// Xin quyền camera/micro mà không để thiết bị bật sau khi người dùng đã rời trang hoặc hủy.

export function stopMediaStream(stream) {
  stream?.getTracks?.().forEach((track) => track.stop());
}

// Thử lần lượt từng bộ ràng buộc. Trả null nếu isActive() = false khi có kết quả (stream vừa mở được dừng ngay).
export async function acquireMediaStream(
  constraintsList,
  isActive,
  getUserMedia = (constraints) => navigator.mediaDevices.getUserMedia(constraints),
) {
  let lastError = null;
  for (const constraints of constraintsList) {
    try {
      const stream = await getUserMedia(constraints);
      if (isActive()) return stream;
      stopMediaStream(stream);
      return null;
    } catch (error) {
      if (!isActive()) return null;
      lastError = error;
    }
  }
  throw lastError;
}
