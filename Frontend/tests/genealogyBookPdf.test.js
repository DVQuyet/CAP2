import test from "node:test";
import assert from "node:assert/strict";
import { buildBookPdfRequest, filenameFromDisposition } from "../src/features/genealogy-book/bookPdfRequest.js";

test("buildBookPdfRequest: đường dẫn theo vai trò và bộ lọc hiện tại", () => {
  assert.equal(buildBookPdfRequest("manager"), "/api/manager/tree/genealogy-book.pdf?lang=vi");
  assert.equal(buildBookPdfRequest("member"), "/api/member/genealogy-book.pdf?lang=vi");
  assert.equal(
    buildBookPdfRequest("manager", { rootId: "12", livingOnly: true, lang: "en" }),
    "/api/manager/tree/genealogy-book.pdf?root_id=12&living_only=1&lang=en",
  );
  assert.equal(buildBookPdfRequest("member", { rootId: "", livingOnly: false, lang: "fr" }), "/api/member/genealogy-book.pdf?lang=vi");
});

test("filenameFromDisposition: lấy tên UTF-8, rơi về mặc định khi thiếu hoặc hỏng", () => {
  assert.equal(
    filenameFromDisposition("attachment; filename=\"so-gia-pha-ho-dinh.pdf\"; filename*=UTF-8''so-gia-pha-ho-dinh.pdf"),
    "so-gia-pha-ho-dinh.pdf",
  );
  assert.equal(filenameFromDisposition("attachment; filename*=UTF-8''so%20gia%20ph%E1%BA%A3.pdf"), "so gia phả.pdf");
  assert.equal(filenameFromDisposition(""), "so-gia-pha.pdf");
  assert.equal(filenameFromDisposition("attachment; filename*=UTF-8''%E0%A4%A"), "so-gia-pha.pdf");
});
