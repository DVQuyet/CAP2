// Mức nén khi quay ngay trên trang: khoảng 1,1 Mbit/giây, giới hạn 5,9 MB quay được chừng 45 giây.
// Không đặt thì trình duyệt tự chọn 2,5 Mbit/giây trở lên và vượt giới hạn sau vài chục giây.
export const RECORDING_OPTIONS = { videoBitsPerSecond: 1_000_000, audioBitsPerSecond: 64_000 };

// Còn đủ chỗ cho đoạn kế tiếp và phần đuôi máy quay trả thêm lúc dừng (mỗi phần tính bằng đoạn lớn nhất đã nhận).
export const fitsNextChunk = ({ total, largest }, limit) => total + 3 * largest <= limit;
