import test from "node:test";
import assert from "node:assert/strict";
import {
  filterPendingUsers, filterPendingPosts, filterPendingProfiles, filterPendingMemories,
  isImageDataUrl, isImageUrl, isVideoUrl, pendingTabs, pendingSummary, safeText, truncateText,
} from "../src/features/manager/model/pendingApprovals.js";

const t = (key) => key;
const pending = {
  pendingUsers: [{ surname: "Nguyễn", first_name: "Hà" }, { email: "test@example.org" }],
  pendingPosts: [{ author_email: "test@example.org", description: "mới" }],
  pendingProfiles: [{ person_id: 9, pending_bio: "mới" }],
  pendingMemories: [{ original_filename: "Hà.mp4" }],
};

test("tìm theo họ tên hoặc email, giữ thứ tự khi bỏ trống", () => {
  const { pendingUsers } = pending;
  assert.deepEqual(filterPendingUsers(pendingUsers, " nguyen ha "), [pendingUsers[0]]);
  assert.deepEqual(filterPendingUsers(pendingUsers, "EXAMPLE"), [pendingUsers[1]]);
  assert.deepEqual(filterPendingUsers(pendingUsers, "  "), pendingUsers);
});

test("lọc theo trường riêng của bài viết, hồ sơ và kỷ niệm", () => {
  const { pendingPosts, pendingProfiles, pendingMemories } = pending;
  assert.deepEqual(filterPendingPosts(pendingPosts, "EXAMPLE"), pendingPosts);
  assert.deepEqual(filterPendingPosts(pendingPosts, "moi"), pendingPosts);
  assert.deepEqual(filterPendingProfiles(pendingProfiles, "9"), pendingProfiles);
  assert.deepEqual(filterPendingProfiles(pendingProfiles, "moi"), pendingProfiles);
  assert.deepEqual(filterPendingMemories(pendingMemories, "ha.mp4"), pendingMemories);
  assert.deepEqual(filterPendingMemories(pendingMemories, "moi"), []);
});

test("thứ tự tab và thẻ tổng hợp, tổng bao gồm cả hồ sơ", () => {
  assert.deepEqual(pendingTabs(pending, t).map(({ key, count }) => [key, count]), [
    ["users", 2], ["posts", 1], ["profiles", 1], ["memories", 1],
  ]);
  assert.deepEqual(pendingSummary(pending, t).map(({ label, value }) => [label, value]), [
    ["manager.pending.summary.total", 5], ["manager.pending.summary.users", 2],
    ["manager.pending.summary.posts", 1], ["manager.pending.summary.memories", 1],
  ]);
});

test("nhận dạng tệp và giữ cách hiển thị văn bản trống hoặc bị cắt", () => {
  assert.equal(isVideoUrl("/api/media/9?media=video"), true);
  assert.equal(isVideoUrl("Hà.mp4"), true);
  assert.equal(isVideoUrl("Hà.png"), false);
  assert.equal(isImageDataUrl("data:image/png"), true);
  assert.equal(isImageUrl("/api/media/9"), true);
  assert.equal(isImageUrl("Hà.mp4"), false);
  assert.equal(safeText("", "N/A"), "N/A");
  assert.equal(safeText(0, "N/A"), 0);
  assert.equal(truncateText("Hà", 2), "Hà");
  assert.equal(truncateText("Hà.mp4", 2), "Hà...");
});
