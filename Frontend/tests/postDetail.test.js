// Hộp chi tiết bài viết: bài không có nội dung riêng thì không hiện hai lần cùng một câu.
import test from "node:test";
import assert from "node:assert/strict";
import { find, mount, stubModule, translate } from "./helpers.reactHarness.js";

stubModule("shared/hooks/useDialogFocus.js", { default: () => () => {} });
stubModule("shared/utils/media.js", { withMediaAccess: (url) => url });
const { PostDetailModal } = await import("../src/features/posts/components/PostCards.jsx");

function detail(post) {
  const view = mount(() => PostDetailModal({ post, comments: [], t: translate }));
  const body = find(view.result, (node) => node.props.className === "post-detail-body");
  return ["h3", "p"].map((type) => find(body, (node) => node.type === type)?.props.children ?? null);
}

test("bài media chỉ có tiêu đề: nội dung trùng tiêu đề không lặp lại", () => {
  assert.deepEqual(detail({ description: "Giỗ tổ", content: "Giỗ tổ", image_url: "/a.jpg" }), ["Giỗ tổ", null]);
  assert.deepEqual(detail({ description: "Giỗ tổ", content: "", image_url: "/a.jpg" }), ["Giỗ tổ", null]);
});

test("bài có tiêu đề và nội dung hiện cả hai; bài chỉ có nội dung hiện một lần", () => {
  assert.deepEqual(detail({ description: "Giỗ tổ", content: "Mời cả họ" }), ["Giỗ tổ", "Mời cả họ"]);
  assert.deepEqual(detail({ content: "Mời cả họ" }), [null, "Mời cả họ"]);
  assert.deepEqual(detail({}), [null, "posts.card.imagePost"]);
});
