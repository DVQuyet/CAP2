// Tải bình luận của một bài; trả null khi người dùng đã chuyển sang bài khác trước lúc có phản hồi.
export async function fetchCommentsIfOpen(postId, fetchComments, isOpen) {
  try {
    const data = await fetchComments(postId);
    return isOpen(postId) ? { comments: data.comments || [], error: null } : null;
  } catch (error) {
    return isOpen(postId) ? { comments: [], error } : null;
  }
}
