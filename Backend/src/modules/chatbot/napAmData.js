// Dữ liệu 30 nạp âm, chép nguyên từ bảng đã đối chiếu ngày 26/12/2026. Không thêm diễn giải phong thủy, hợp khắc.
// Cặp thứ k (k từ 0) ứng với hai năm can chi liên tiếp bắt đầu từ Giáp Tý. Chỉ số trong vòng 60 của một năm âm lịch
// = (năm - 4) mod 60 (1984 là Giáp Tý = 0); nạp âm = NAP_AM[floor(chỉ số / 2)].
const NAP_AM = [
    { napAm: 'Hải Trung Kim', nghia: 'Vàng trong biển', hanh: 'Kim' },
    { napAm: 'Lư Trung Hỏa', nghia: 'Lửa trong lò', hanh: 'Hỏa' },
    { napAm: 'Đại Lâm Mộc', nghia: 'Gỗ rừng lớn', hanh: 'Mộc' },
    { napAm: 'Lộ Bàng Thổ', nghia: 'Đất ven đường', hanh: 'Thổ' },
    { napAm: 'Kiếm Phong Kim', nghia: 'Vàng mũi kiếm', hanh: 'Kim' },
    { napAm: 'Sơn Đầu Hỏa', nghia: 'Lửa trên núi', hanh: 'Hỏa' },
    { napAm: 'Giản Hạ Thủy', nghia: 'Nước dưới khe', hanh: 'Thủy' },
    { napAm: 'Thành Đầu Thổ', nghia: 'Đất trên thành', hanh: 'Thổ' },
    { napAm: 'Bạch Lạp Kim', nghia: 'Vàng trong nến sáp', hanh: 'Kim' },
    { napAm: 'Dương Liễu Mộc', nghia: 'Gỗ cây dương liễu', hanh: 'Mộc' },
    { napAm: 'Tuyền Trung Thủy', nghia: 'Nước trong suối', hanh: 'Thủy' },
    { napAm: 'Ốc Thượng Thổ', nghia: 'Đất trên mái nhà', hanh: 'Thổ' },
    { napAm: 'Tích Lịch Hỏa', nghia: 'Lửa sấm sét', hanh: 'Hỏa' },
    { napAm: 'Tùng Bách Mộc', nghia: 'Gỗ cây tùng bách', hanh: 'Mộc' },
    { napAm: 'Trường Lưu Thủy', nghia: 'Dòng nước chảy dài', hanh: 'Thủy' },
    { napAm: 'Sa Trung Kim', nghia: 'Vàng trong cát', hanh: 'Kim' },
    { napAm: 'Sơn Hạ Hỏa', nghia: 'Lửa dưới chân núi', hanh: 'Hỏa' },
    { napAm: 'Bình Địa Mộc', nghia: 'Cây đồng bằng', hanh: 'Mộc' },
    { napAm: 'Bích Thượng Thổ', nghia: 'Đất trên vách tường', hanh: 'Thổ' },
    { napAm: 'Kim Bạch Kim', nghia: 'Vàng pha bạc', hanh: 'Kim' },
    { napAm: 'Phú Đăng Hỏa', nghia: 'Lửa ngọn đèn', hanh: 'Hỏa', tenKhac: 'Phúc Đăng Hỏa' },
    { napAm: 'Thiên Hà Thủy', nghia: 'Nước trên trời', hanh: 'Thủy' },
    { napAm: 'Đại Trạch Thổ', nghia: 'Đất nền nhà lớn', hanh: 'Thổ', tenKhac: 'Đại Dịch Thổ' },
    { napAm: 'Thoa Xuyến Kim', nghia: 'Vàng trang sức', hanh: 'Kim' },
    { napAm: 'Tang Đố Mộc', nghia: 'Gỗ cây dâu', hanh: 'Mộc' },
    { napAm: 'Đại Khê Thủy', nghia: 'Nước khe lớn', hanh: 'Thủy' },
    { napAm: 'Sa Trung Thổ', nghia: 'Đất pha cát', hanh: 'Thổ' },
    { napAm: 'Thiên Thượng Hỏa', nghia: 'Lửa trên trời', hanh: 'Hỏa' },
    { napAm: 'Thạch Lựu Mộc', nghia: 'Gỗ cây thạch lựu', hanh: 'Mộc' },
    { napAm: 'Đại Hải Thủy', nghia: 'Nước biển lớn', hanh: 'Thủy' },
];

const cycleIndex = (lunarYear) => (((lunarYear - 4) % 60) + 60) % 60;
const napAmOf = (lunarYear) => NAP_AM[Math.floor(cycleIndex(lunarYear) / 2)];

module.exports = { NAP_AM, cycleIndex, napAmOf };
