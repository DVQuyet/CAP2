// Hàm thuần cho bảng tin: vá từng bài theo sự kiện realtime, không vứt các trang đã "Tải thêm".

const sameId = (a, b) => String(a) === String(b);

// Thứ tự feed của máy chủ: created_at giảm dần, rồi id giảm dần.
function isOlder(post, pivot) {
  const time = Date.parse(post.created_at) - Date.parse(pivot.created_at);
  return time ? time < 0 : Number(post.id) < Number(pivot.id);
}

export function patchPost(feed, postId, getUpdates) {
  return { ...feed, posts: feed.posts.map((post) => (sameId(post.id, postId) ? { ...post, ...getUpdates(post) } : post)) };
}

// Bài bị xóa đúng là con trỏ trang kế thì lùi con trỏ về bài cuối còn lại (máy chủ cần bài đó tồn tại).
export function removePost(feed, postId) {
  const posts = feed.posts.filter((post) => !sameId(post.id, postId));
  const cursorGone = feed.nextBeforeId && sameId(feed.nextBeforeId, postId);
  return { posts, nextBeforeId: cursorGone ? posts[posts.length - 1]?.id || null : feed.nextBeforeId };
}

// Trộn trang 1 mới tải vào feed: phần đầu theo máy chủ, giữ các bài cũ hơn trang 1 và con trỏ của chúng.
export function mergeFeedHead(current, head) {
  const headIds = new Set(head.posts.map((post) => String(post.id)));
  const overlaps = current.posts.some((post) => headIds.has(String(post.id)));
  if (!head.nextBeforeId || !overlaps) return head;
  const last = head.posts[head.posts.length - 1];
  const tail = current.posts.filter((post) => !headIds.has(String(post.id)) && isOlder(post, last));
  return tail.length ? { posts: [...head.posts, ...tail], nextBeforeId: current.nextBeforeId } : head;
}

// Tham số lấy lại đúng một bài đang có trong feed (bài ngay sau bài đứng trước nó); null nếu feed không có bài.
export function singlePostQuery(posts, postId) {
  const index = posts.findIndex((post) => sameId(post.id, postId));
  if (index < 0) return null;
  return index ? { limit: 1, beforeId: posts[index - 1].id } : { limit: 1 };
}

export function applyLikeEvent(feed, payload, accountId) {
  const mine = accountId && sameId(payload.actor_account_id, accountId);
  return patchPost(feed, payload.post_id, () => ({
    like_count: payload.like_count,
    ...(mine ? { liked_by_me: Boolean(payload.liked) } : {}),
  }));
}

// Bình luận của chính mình đến hai lần (phản hồi API và socket): mỗi comment id chỉ đếm một lần.
export function markCommentCounted(countedIds, commentId) {
  const key = String(commentId);
  if (countedIds.has(key)) return false;
  countedIds.add(key);
  return true;
}

export function addComment(feed, postId) {
  return patchPost(feed, postId, (post) => ({ comment_count: Number(post.comment_count || 0) + 1 }));
}
