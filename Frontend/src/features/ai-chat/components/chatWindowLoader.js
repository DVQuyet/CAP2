// Một điểm import động duy nhất cho cửa sổ trò chuyện: Vite tách nó thành chunk riêng, chỉ tải khi hàm này chạy.
export const importChatWindow = () => import("./ChatWindow");

// Rê chuột hoặc chạm vào nút mở thì tải trước, bấm xong là có cửa sổ.
export const preloadChatWindow = () => {
  importChatWindow().catch(() => {});
};
