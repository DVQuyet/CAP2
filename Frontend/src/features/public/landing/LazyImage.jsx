import "./LazyImage.css";

// Ảnh nằm dưới màn hình đầu: chỉ tải khi người xem cuộn gần tới, giải mã không chặn luồng chính.
// width/height (mặc định 512x512, đúng cỡ hai ảnh mặc định của trang chủ) giữ sẵn khung để trang không xô lệch;
// .lazy-image trả chiều cao về tỉ lệ thật khi CSS của trang không tự đặt chiều cao.
export default function LazyImage({ src, alt, width = 512, height = 512 }) {
  return <img className="lazy-image" loading="lazy" decoding="async" width={width} height={height} src={src} alt={alt} />;
}
