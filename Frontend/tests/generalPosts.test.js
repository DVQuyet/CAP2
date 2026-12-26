import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPostDescription, emptyPostForm, formatDate, getAuthorName, isVideoMedia,
  postCardText, postFormForType, preparePost, uploadedPostMedia,
} from "../src/features/posts/model/generalPosts.js";

const t = (key) => key;
const story = { ...emptyPostForm, description: " Họp họ ", content: " mới " };
const media = { ...story, type: "media", image_url: "/api/media/9", media_type: "video/mp4" };

test("ưu tiên tiêu đề, không lặp nội dung trùng tiêu đề trên thẻ bài", () => {
  assert.deepEqual(postCardText(story, t), { title: "Họp họ", text: "mới" });
  assert.deepEqual(postCardText({ ...story, content: "Họp họ" }, t), { title: "Họp họ", text: "" });
  assert.equal(postCardText({}, t).text, "posts.card.imagePost");
  assert.equal(buildPostDescription(story, t), "Họp họ");
  assert.equal(buildPostDescription({}, t), "posts.card.imagePost");
  assert.equal(buildPostDescription({ content: "A".repeat(180) }, t), "A".repeat(180));
  assert.equal(buildPostDescription({ content: "A".repeat(181) }, t), "A".repeat(177) + "...");
});

test("tên tác giả và ngày dùng đúng giá trị dự phòng", () => {
  assert.equal(getAuthorName({ author_name: "An", created_by_name: "Hà" }, t), "An");
  assert.equal(getAuthorName({ created_by_name: "Hà", email: "test@example.org" }, t), "Hà");
  assert.equal(getAuthorName({ email: "test@example.org" }, t), "test@example.org");
  assert.equal(getAuthorName({}, t), "posts.card.clanMember");
  assert.equal(formatDate("", t), "posts.card.notUpdated");
});

test("kiểm tra tiêu đề trước, sau đó kiểm tra theo loại bài", () => {
  assert.equal(preparePost({ ...emptyPostForm, type: "media" }, t).error, "posts.messages.titleRequired");
  assert.equal(preparePost({ ...story, content: " " }, t).error, "posts.messages.contentRequired");
  assert.equal(preparePost({ ...media, image_url: " " }, t).error, "posts.messages.mediaRequired");
  assert.deepEqual(preparePost(story, t), {
    description: "Họp họ", content: "mới", imageUrl: "", postType: "story",
  });
  assert.deepEqual(preparePost({ ...media, content: "" }, t), {
    description: "Họp họ", content: "", imageUrl: media.image_url, postType: "media",
  });
});

test("mở lại form dạng bài viết bỏ tệp, dạng media giữ tệp", () => {
  assert.deepEqual(postFormForType(media, "story"), story);
  assert.deepEqual(postFormForType(media, "media"), media);
});

test("thêm tham số video đúng một lần và nhận dạng qua MIME, URL hoặc phần mở rộng", () => {
  const url = media.image_url;
  const mimeType = media.media_type;
  const tagged = url + "?media=video";
  assert.deepEqual(uploadedPostMedia(url, { mime_type: mimeType }), { mediaUrl: tagged, mimeType });
  assert.equal(uploadedPostMedia(tagged, { mimeType }).mediaUrl, tagged);
  assert.equal(uploadedPostMedia(url + "?event=3", { mimeType }).mediaUrl, url + "?event=3&media=video");
  assert.equal(uploadedPostMedia(url).mediaUrl, url);
  assert.equal(isVideoMedia(url, mimeType), true);
  assert.equal(isVideoMedia(tagged), true);
  assert.equal(isVideoMedia("Hà.MP4"), true);
  assert.equal(isVideoMedia("/logo.png"), false);
});
