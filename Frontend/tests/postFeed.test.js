import test from "node:test";
import assert from "node:assert/strict";

import {
  addComment, applyLikeEvent, markCommentCounted, mergeFeedHead, patchPost, removePost, singlePostQuery,
} from "../src/features/posts/model/postFeed.js";
import { fetchCommentsIfOpen } from "../src/features/posts/model/postComments.js";

const post = (id, extra = {}) => ({ id, created_at: `2026-01-${String(id).padStart(2, "0")}T00:00:00.000Z`, like_count: 0, ...extra });
const ids = (feed) => feed.posts.map((item) => item.id);
const loaded = { posts: [6, 5, 4, 3, 2].map((id) => post(id)), nextBeforeId: 2 };

test("lượt thích chỉ vá đúng bài, giữ các trang đã tải và con trỏ", () => {
  const next = applyLikeEvent(loaded, { post_id: "3", like_count: 7, liked: true, actor_account_id: 9 }, 1);
  assert.deepEqual(ids(next), [6, 5, 4, 3, 2]);
  assert.equal(next.nextBeforeId, 2);
  assert.equal(next.posts[3].like_count, 7);
  assert.equal(next.posts[3].liked_by_me, undefined);
  assert.equal(next.posts[0], loaded.posts[0]);
});

test("lượt thích của chính mình ở tab khác vá cả liked_by_me", () => {
  const next = applyLikeEvent(loaded, { post_id: 3, like_count: 1, liked: true, actor_account_id: 9 }, "9");
  assert.equal(next.posts[3].liked_by_me, true);
});

test("bình luận đến từ cả API và socket chỉ đếm một lần", () => {
  const counted = new Set();
  assert.equal(markCommentCounted(counted, 11), true);
  assert.equal(markCommentCounted(counted, "11"), false);
  assert.equal(addComment(loaded, 5).posts[1].comment_count, 1);
});

test("bài mới trộn vào đầu, không mất trang đã tải", () => {
  const next = mergeFeedHead(loaded, { posts: [post(7), post(6, { like_count: 4 })], nextBeforeId: 6 });
  assert.deepEqual(ids(next), [7, 6, 5, 4, 3, 2]);
  assert.equal(next.posts[1].like_count, 4);
  assert.equal(next.nextBeforeId, 2);
});

test("bài đã mất trong phạm vi trang 1 thì bỏ, không dồn xuống cuối", () => {
  const next = mergeFeedHead(loaded, { posts: [post(7), post(6), post(4)], nextBeforeId: 4 });
  assert.deepEqual(ids(next), [7, 6, 4, 3, 2]);
});

test("trang 1 là toàn bộ feed, hoặc không giao với feed cũ, thì thay hẳn", () => {
  const whole = { posts: [post(6)], nextBeforeId: null };
  assert.equal(mergeFeedHead(loaded, whole), whole);
  const gap = { posts: [post(20), post(19)], nextBeforeId: 19 };
  assert.equal(mergeFeedHead(loaded, gap), gap);
});

test("xóa bài là con trỏ thì lùi con trỏ về bài cuối còn lại", () => {
  assert.deepEqual(removePost(loaded, "2"), { posts: loaded.posts.slice(0, 4), nextBeforeId: 3 });
  assert.equal(removePost(loaded, 5).nextBeforeId, 2);
});

test("lấy lại một bài: đi từ bài đứng ngay trước", () => {
  assert.deepEqual(singlePostQuery(loaded.posts, 6), { limit: 1 });
  assert.deepEqual(singlePostQuery(loaded.posts, "4"), { limit: 1, beforeId: 5 });
  assert.equal(singlePostQuery(loaded.posts, 99), null);
  assert.equal(patchPost(loaded, 4, () => ({ content: "mới" })).posts[2].content, "mới");
});

test("bình luận của bài A về muộn không ghi đè bài B đang mở", async () => {
  let openId = "A";
  let answerA;
  const isOpen = (id) => id === openId;
  const slowA = fetchCommentsIfOpen("A", () => new Promise((resolve) => { answerA = resolve; }), isOpen);
  openId = "B";
  const b = await fetchCommentsIfOpen("B", async () => ({ comments: [{ id: 2 }] }), isOpen);
  answerA({ comments: [{ id: 1 }] });
  assert.deepEqual(b.comments, [{ id: 2 }]);
  assert.equal(await slowA, null);
});

test("lỗi tải bình luận của bài đã rời đi cũng bị bỏ qua", async () => {
  const fail = async () => { throw new Error("mạng"); };
  assert.equal(await fetchCommentsIfOpen("A", fail, () => false), null);
  assert.equal((await fetchCommentsIfOpen("A", fail, () => true)).error.message, "mạng");
});
