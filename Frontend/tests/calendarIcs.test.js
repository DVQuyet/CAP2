import test from "node:test";
import assert from "node:assert/strict";
import { escapeIcsText, foldIcsLine, nextIsoDay } from "../src/features/calendar/model/icsFormat.js";
import { buildCalendarIcs, exportRange, icsFileName } from "../src/features/calendar/model/calendarIcs.js";

const labels = {
  calendarName: "Lịch Họ Đinh, chi 2",
  birthday: "Sinh nhật dương lịch",
  anniversary: ({ day, month }) => `Giỗ ngày ${day} tháng ${month} âm lịch`,
};
const now = new Date("2026-12-26T03:04:05.678Z");
const build = (events, year = 2026) => buildCalendarIcs({ events, year, labels, now });

// Nối dòng gập rồi tách từng VEVENT thành các dòng nội dung.
const unfold = (ics) => ics.replace(/\r\n /g, "");
const eventsOf = (ics) => [...unfold(ics).matchAll(/BEGIN:VEVENT\r\n([\s\S]*?)\r\nEND:VEVENT/g)].map((match) => match[1].split("\r\n"));

const anniversary = (extra) => ({
  id: "death-5-2026", person_id: 5, type: "death_anniversary", source: "person_anniversary", title: "Ngày giỗ Đinh Văn Hòa",
  date: "2026-09-25", time: "", original_lunar_date: "15/08/1990", note: "Ghi chú của máy chủ.", ...extra,
});
const birthday = (date, extra) => ({
  id: `birthday-3-${date.slice(0, 4)}`, person_id: 3, type: "birthday", source: "person_anniversary", title: "Sinh nhật Lan",
  date, time: "", note: `Ngày sinh âm lịch năm này: ${date}`, ...extra,
});

test("escape dấu phẩy, chấm phẩy, gạch chéo ngược, xuống dòng; bỏ ký tự điều khiển", () => {
  assert.equal(escapeIcsText("a,b;c\\d\r\ne\nf\rg\u0007"), "a\\,b\\;c\\\\d\\ne\\nf\\ng");
  assert.equal(escapeIcsText(null), "");
});

test("gập dòng: tối đa 75 octet, không cắt giữa ký tự UTF-8, nối lại đúng nguyên văn", () => {
  for (let pad = 0; pad < 5; pad += 1) {
    const line = `DESCRIPTION:${"x".repeat(pad)}${"Giỗ cụ Nguyễn Thị Hường 🎋 ngày rằm ".repeat(12)}`;
    const folded = foldIcsLine(line);
    const lines = folded.split("\r\n");
    assert.ok(lines.length > 3);
    for (const part of lines) {
      const bytes = Buffer.from(part, "utf8");
      assert.ok(bytes.length <= 75, `${bytes.length} octet`);
      assert.ok(!part.includes("\uFFFD"));
      assert.equal(bytes.toString("utf8"), part);
    }
    assert.equal(folded.replace(/\r\n /g, ""), line);
  }
  assert.equal(foldIcsLine("a".repeat(75)), "a".repeat(75));
  assert.equal(foldIcsLine("a".repeat(76)), `${"a".repeat(75)}\r\n a`);
});

test("khung lịch: thuộc tính bắt buộc, tên lịch được escape, chỉ dùng CRLF", () => {
  const ics = build([anniversary()]);
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:"));
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.match(ics, /\r\nCALSCALE:GREGORIAN\r\n/);
  assert.ok(ics.includes("\r\nX-WR-CALNAME:Lịch Họ Đinh\\, chi 2\r\n"));
  assert.doesNotMatch(ics.replaceAll("\r\n", ""), /[\r\n]/);
});

test("giỗ: từng năm một sự kiện cả ngày, không RRULE, ghi ngày âm, nhắc 9 giờ sáng hôm trước", () => {
  const ics = build([anniversary(), anniversary({ id: "death-5-2027", date: "2027-09-15" })]);
  assert.doesNotMatch(ics, /RRULE/);
  const [first, second] = eventsOf(ics);
  assert.deepEqual(first, [
    "UID:calendar-death-5-2026@gia-pha-viet",
    "DTSTAMP:20261226T030405Z",
    "DTSTART;VALUE=DATE:20260925",
    "DTEND;VALUE=DATE:20260926",
    "SUMMARY:Ngày giỗ Đinh Văn Hòa",
    "DESCRIPTION:Giỗ ngày 15 tháng 8 âm lịch\\nGhi chú của máy chủ.",
    "TRANSP:TRANSPARENT",
    "BEGIN:VALARM", "ACTION:DISPLAY", "DESCRIPTION:Ngày giỗ Đinh Văn Hòa", "TRIGGER:-PT15H", "END:VALARM",
  ]);
  assert.ok(second.includes("UID:calendar-death-5-2027@gia-pha-viet"));
});

test("UID không đổi giữa các lần tải và giữa các năm đang xem", () => {
  const uids = (ics) => eventsOf(ics).map((lines) => lines[0]);
  const year2027 = [anniversary({ id: "death-5-2027", date: "2027-09-15" }), birthday("2027-05-02")];
  const all = uids(build([anniversary(), birthday("2026-05-02"), ...year2027]));
  assert.equal(new Set(all).size, all.length);
  for (const uid of uids(build(year2027, 2027))) assert.ok(all.includes(uid));
});

test("sinh nhật: gộp thành một chuỗi lặp hằng năm, không mang ghi chú âm lịch của riêng một năm", () => {
  const events = eventsOf(build(["2026", "2027", "2028", "2029"].map((year) => birthday(`${year}-05-02`))));
  assert.equal(events.length, 1);
  assert.ok(events[0].includes("DTSTART;VALUE=DATE:20260502"));
  assert.ok(events[0].includes("RRULE:FREQ=YEARLY"));
  assert.ok(events[0].includes("DESCRIPTION:Sinh nhật dương lịch"));
});

test("sinh nhật 29/02 lặp vào ngày cuối tháng 2; năm máy chủ đã bỏ thì có EXDATE", () => {
  const [leap] = eventsOf(build(["2026-02-28", "2027-02-28", "2028-02-29", "2029-02-28"].map((date) => birthday(date))));
  assert.ok(leap.includes("RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1"));
  const [skipped] = eventsOf(build(["2026-05-02", "2028-05-02", "2029-05-02"].map((date) => birthday(date))));
  assert.ok(skipped.includes("EXDATE;VALUE=DATE:20270502"));
});

test("sự kiện nhiều ngày của dòng họ gộp làm một, DTEND là ngày sau ngày cuối", () => {
  const day = (date) => ({
    id: `manager-event-8-${date}`, manager_event_id: 8, type: "manager_event", title: "Họp họ", date, time: "",
    start_date: "2026-12-30", end_date: "2027-01-01", note: "",
  });
  const events = eventsOf(build([day("2026-12-30"), day("2026-12-31"), day("2027-01-01")]));
  assert.equal(events.length, 1);
  assert.ok(events[0].includes("UID:manager-event-8@gia-pha-viet"));
  assert.ok(events[0].includes("DTSTART;VALUE=DATE:20261230"));
  assert.ok(events[0].includes("DTEND;VALUE=DATE:20270102"));
});

test("sự kiện có giờ đổi từ giờ Việt Nam sang UTC; giờ sai định dạng thì coi là cả ngày", () => {
  const event = { id: 12, type: "family", title: "Dâng hương", date: "2026-03-01", time: "06:30", note: "" };
  const [timed] = eventsOf(build([event]));
  assert.ok(timed.includes("DTSTART:20260228T233000Z"));
  assert.ok(timed.includes("DTEND:20260301T003000Z"));
  const [allDay] = eventsOf(build([{ ...event, time: "sáng" }]));
  assert.ok(allDay.includes("DTSTART;VALUE=DATE:20260301"));
});

test("không đưa tên/email người tạo hay trường ngoài danh sách vào file", () => {
  const ics = build([anniversary({ creator_name: "a@b.vn", phone: "0901234567", address: "12 Lê Lợi" })]);
  assert.doesNotMatch(ics, /a@b\.vn|0901234567|Lê Lợi/);
});

test("khoảng năm và tên file: giữ dấu tiếng Việt, bỏ ký tự cấm", () => {
  assert.deepEqual(exportRange(2026), { from: "2026-01-01", to: "2029-12-31", lastYear: 2029 });
  assert.equal(icsFileName('Lịch Họ Đinh / Chi "Hai": A?', 2026), "Lịch Họ Đinh Chi Hai A 2026-2029.ics");
  assert.equal(icsFileName("", 2026), "2026-2029.ics");
  assert.equal(nextIsoDay("2028-02-28"), "2028-02-29");
});
