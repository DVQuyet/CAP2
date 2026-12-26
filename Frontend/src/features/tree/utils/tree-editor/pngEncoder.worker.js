// Nén PNG ngoài luồng giao diện. Trên trang chính, trình duyệt chỉ nén lúc rảnh nên ảnh lớn chờ lâu gấp nhiều lần.
self.onmessage = async ({ data: bitmap }) => {
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    canvas.getContext("bitmaprenderer").transferFromImageBitmap(bitmap);
    self.postMessage(await canvas.convertToBlob({ type: "image/png" }));
  } catch {
    self.postMessage(null);
  }
};
