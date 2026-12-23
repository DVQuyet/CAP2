import { isSafeLink } from "./landingContent.js";

// Nút chưa có link: lấy link mặc định cùng vị trí; vẫn không có đích thì bỏ, không để nút bấm không có tác dụng.
export function withLinks(items, defaults = []) {
  return items
    .map((item, index) => (isSafeLink(item.link_url) ? item : { ...item, link_url: defaults[index]?.link_url || "" }))
    .filter((item) => isSafeLink(item.link_url));
}
