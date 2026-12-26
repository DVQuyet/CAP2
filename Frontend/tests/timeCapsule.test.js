import test from "node:test";
import assert from "node:assert/strict";
import {
  filterMemories, formatRecordingTime, getAlbumCounts, getAlbumMemories,
  getMediaKind, getMemoryStats, getStatusLabel, getVisibilityLabel,
} from "../src/features/time-capsule/model/memoryAlbum.js";
import {
  emptyForm, getMemoryFormError, getReaderKey, getUploadedMedia, toggleFormReader,
} from "../src/features/time-capsule/model/memoryForm.js";

test("nhận dạng tệp và kỷ niệm theo đúng thứ tự kiểm tra loại và MIME", () => {
  assert.equal(getMediaKind({ type: "image/jpeg" }), "image");
  assert.equal(getMediaKind({ media_type: "text", mime_type: "video/webm" }), "video");
  assert.equal(getMediaKind({ mime_type: "audio/mp4" }), "audio");
  assert.equal(getMediaKind({ media_type: "video", type: "image/jpeg" }), "image");
  assert.equal(getMediaKind(emptyForm), "text");
});

test("thống kê toàn bộ danh sách, đếm album sau khi lọc và giữ thứ tự", () => {
  const memories = [
    { status: "approved", media_id: 5, media_type: "image" },
    { status: "pending", media_url: "/api/media/4", media_type: "video" },
    { status: "approved", media_id: 3, mime_type: "image/jpeg" },
    { status: "approved", media_type: "text" },
  ];
  assert.deepEqual(getMemoryStats(memories), { approved: 3, pending: 1, media: 3 });
  assert.equal(filterMemories(memories, "all"), memories);
  const approved = filterMemories(memories, "approved");
  assert.deepEqual(getAlbumCounts(approved), { image: 2, video: 0, audio: 0, text: 1 });
  assert.deepEqual(getAlbumMemories(approved, "image"), [memories[0], memories[2]]);
  assert.deepEqual(getAlbumMemories(approved, "text"), [memories[3]]);
  assert.deepEqual(getAlbumMemories(approved, "video"), []);
});

test("nhãn trạng thái và quyền xem dùng khóa dự phòng cũ", () => {
  const t = (key) => key;
  assert.equal(getStatusLabel("rejected", t), "timeCapsule.status.rejected");
  assert.equal(getStatusLabel(undefined, t), "timeCapsule.status.pending");
  assert.equal(getVisibilityLabel("selected", t), "timeCapsule.visibility.selected");
  assert.equal(getVisibilityLabel(undefined, t), "timeCapsule.visibility.clan");
});

test("kiểm tra nội dung trước người đọc, nhận cả media_id và media_url", () => {
  const form = { ...emptyForm, title: " ", visibility: "selected" };
  assert.equal(getMemoryFormError(form, true), "timeCapsule.errors.emptySubmit");
  assert.equal(getMemoryFormError({ ...form, title: "x" }, true), "timeCapsule.errors.selectReader");
  assert.equal(getMemoryFormError({ ...emptyForm, media_id: 5 }, false), null);
  assert.equal(getMemoryFormError({ ...emptyForm, media_url: "/api/media/5" }, false), null);
});

test("bật tắt người đọc theo cặp id, không thay đổi lịch đăng", () => {
  // Giá trị ngày và giờ mẫu từ Backend/tests/validation.test.js.
  const form = { ...emptyForm, title: "x", visibility: "selected", scheduled_publish_at: "2026-11-20T08:00" };
  const reader = { account_id: 4, display_name: "x" };
  const person = { person_id: 4 };
  const added = toggleFormReader(form, reader, getReaderKey(reader));
  const both = toggleFormReader(added, person, getReaderKey(person));
  assert.deepEqual(both.readers, [{ account_id: 4, person_id: null }, { account_id: null, person_id: 4 }]);
  assert.equal(getMemoryFormError(both, true), null);
  assert.deepEqual(toggleFormReader(both, person, getReaderKey(person)), added);
  assert.deepEqual(toggleFormReader(added, reader, getReaderKey(reader)), form);
  assert.equal(both.scheduled_publish_at, form.scheduled_publish_at);
  assert.deepEqual(form.readers, []);
});

test("URL tải lên ưu tiên imageUrl và dự phòng theo media_id", () => {
  const imageUrl = "/api/media/5";
  assert.deepEqual(getUploadedMedia({ mediaId: 5, imageUrl, url: "/api/media/4" }), { mediaId: 5, fullUrl: imageUrl });
  assert.deepEqual(getUploadedMedia({ media_id: 5 }), { mediaId: 5, fullUrl: imageUrl });
  assert.deepEqual(getUploadedMedia({}), { mediaId: null, fullUrl: "" });
});

test("đồng hồ quay video hiển thị phút và giây", () => {
  assert.equal(formatRecordingTime(0), "00:00");
  assert.equal(formatRecordingTime(60), "01:00");
  assert.equal(formatRecordingTime(60 + 1), "01:01");
});
