// Ghép nội dung trang chủ do admin quản lý (từ API) với nội dung i18n mặc định.
// Quy tắc: API trả null/lỗi => dùng mặc định; chữ trống trong DB => dùng mặc định; danh sách chỉ lấy từ DB khi items_custom.
// Hàm thuần, không phụ thuộc React để kiểm thử được.

export * from "./landingSections.js";
export * from "./landingDefaults.js";
export * from "./landingMedia.js";
