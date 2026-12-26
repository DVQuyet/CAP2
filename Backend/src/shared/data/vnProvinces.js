// Bản CommonJS của Frontend/src/shared/data/vnProvinces.js: sửa cả hai file cùng lúc (test: chatbot.hometown.test.js).
// 34 đơn vị hành chính cấp tỉnh từ 01/7/2025 (Nghị quyết 202/2025/QH15) và các tỉnh, thành đã nhập vào từng đơn vị.
// Gia phả thường ghi quê theo tên cũ, nên danh sách gợi ý gồm cả 63 tên trước sáp nhập.
// city: thành phố trực thuộc trung ương. mergedFrom: tỉnh, thành cũ nhập vào (không kể chính nó).
const PROVINCES = [
  { name: "Hà Nội", city: true, mergedFrom: [] },
  { name: "Cao Bằng", mergedFrom: [] },
  { name: "Tuyên Quang", mergedFrom: ["Hà Giang"] },
  { name: "Điện Biên", mergedFrom: [] },
  { name: "Lai Châu", mergedFrom: [] },
  { name: "Sơn La", mergedFrom: [] },
  { name: "Lào Cai", mergedFrom: ["Yên Bái"] },
  { name: "Thái Nguyên", mergedFrom: ["Bắc Kạn"] },
  { name: "Lạng Sơn", mergedFrom: [] },
  { name: "Quảng Ninh", mergedFrom: [] },
  { name: "Bắc Ninh", mergedFrom: ["Bắc Giang"] },
  { name: "Phú Thọ", mergedFrom: ["Vĩnh Phúc", "Hòa Bình"] },
  { name: "Hải Phòng", city: true, mergedFrom: ["Hải Dương"] },
  { name: "Hưng Yên", mergedFrom: ["Thái Bình"] },
  { name: "Ninh Bình", mergedFrom: ["Hà Nam", "Nam Định"] },
  { name: "Thanh Hóa", mergedFrom: [] },
  { name: "Nghệ An", mergedFrom: [] },
  { name: "Hà Tĩnh", mergedFrom: [] },
  { name: "Quảng Trị", mergedFrom: ["Quảng Bình"] },
  { name: "Huế", city: true, mergedFrom: [] },
  { name: "Đà Nẵng", city: true, mergedFrom: ["Quảng Nam"] },
  { name: "Quảng Ngãi", mergedFrom: ["Kon Tum"] },
  { name: "Gia Lai", mergedFrom: ["Bình Định"] },
  { name: "Khánh Hòa", mergedFrom: ["Ninh Thuận"] },
  { name: "Đắk Lắk", mergedFrom: ["Phú Yên"] },
  { name: "Lâm Đồng", mergedFrom: ["Đắk Nông", "Bình Thuận"] },
  { name: "Đồng Nai", mergedFrom: ["Bình Phước"] },
  { name: "Tây Ninh", mergedFrom: ["Long An"] },
  { name: "Hồ Chí Minh", city: true, mergedFrom: ["Bình Dương", "Bà Rịa - Vũng Tàu"] },
  { name: "Đồng Tháp", mergedFrom: ["Tiền Giang"] },
  { name: "Vĩnh Long", mergedFrom: ["Bến Tre", "Trà Vinh"] },
  { name: "An Giang", mergedFrom: ["Kiên Giang"] },
  { name: "Cần Thơ", city: true, mergedFrom: ["Sóc Trăng", "Hậu Giang"] },
  { name: "Cà Mau", mergedFrom: ["Bạc Liêu"] },
];

// Tên cũ hơn nữa vẫn hay gặp trong gia phả. year: năm đổi; renamed: chỉ đổi tên/cấp, không nhập vào nơi khác.
const HISTORICAL_PROVINCES = [
  { name: "Hà Tây", into: "Hà Nội", year: 2008 },
  { name: "Thừa Thiên Huế", into: "Huế", year: 2025, renamed: true },
];

const MERGER_YEAR = 2025;

module.exports = { PROVINCES, HISTORICAL_PROVINCES, MERGER_YEAR };
