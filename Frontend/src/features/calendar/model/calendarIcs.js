// Dựng nội dung file .ics từ danh sách sự kiện máy chủ trả cho trang lịch (GET /api/calendar/events).
// Không tự đổi lịch âm: ngày giỗ từng năm lấy nguyên của máy chủ, mỗi lần giỗ là một sự kiện riêng, không RRULE.
import { escapeIcsText, joinIcsLines, nextIsoDay, toIcsDate, toIcsUtc } from "./icsFormat.js";

// Năm đang xem + 3 năm sau: 4 năm liền luôn có một năm nhuận, nhờ đó nhận ra người sinh ngày 29/02.
export const EXPORT_YEARS = 4;

const UID_DOMAIN = "gia-pha-viet";
const VIETNAM_UTC_OFFSET_HOURS = 7;
const TIMED_EVENT_HOURS = 1;
// Sự kiện cả ngày bắt đầu lúc 0 giờ, nên lùi 15 tiếng là 9 giờ sáng hôm trước (lùi đúng 1 ngày sẽ báo lúc nửa đêm).
const ALL_DAY_ALARM = "-PT15H";
const TIMED_ALARM = "-P1D";
const MAX_NAME_LENGTH = 80;

export function exportRange(year) {
  const lastYear = year + EXPORT_YEARS - 1;
  return { from: `${year}-01-01`, to: `${lastYear}-12-31`, lastYear };
}

// Bỏ ký tự hệ điều hành cấm trong tên file, giữ nguyên dấu tiếng Việt.
export function icsFileName(calendarName, year) {
  const safeName = String(calendarName || "")
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\p{Cc}]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
  return `${[safeName, `${year}-${exportRange(year).lastYear}`].filter(Boolean).join(" ")}.ics`;
}

const isAutoBirthday = (event) => event.source === "person_anniversary" && event.type === "birthday";

function anniversaryDescription(event, labels) {
  const lunar = String(event.original_lunar_date || "").match(/^(\d{1,2})\/(\d{1,2})/);
  const headline = lunar ? labels.anniversary({ day: Number(lunar[1]), month: Number(lunar[2]) }) : "";
  return [headline, event.note].filter(Boolean).join("\n");
}

function whenLines(event) {
  const time = String(event.time || "").match(/^([01]?\d|2[0-3]):([0-5]\d)/);
  if (!time) {
    const start = event.start_date || event.date;
    return [
      `DTSTART;VALUE=DATE:${toIcsDate(start)}`,
      `DTEND;VALUE=DATE:${toIcsDate(nextIsoDay(event.end_date || start))}`,
    ];
  }
  const [year, month, day] = event.date.split("-").map(Number);
  const startMs = Date.UTC(year, month - 1, day, Number(time[1]) - VIETNAM_UTC_OFFSET_HOURS, Number(time[2]));
  return [
    `DTSTART:${toIcsUtc(new Date(startMs))}`,
    `DTEND:${toIcsUtc(new Date(startMs + TIMED_EVENT_HOURS * 3600000))}`,
  ];
}

function eventLines({ uid, stamp, when, title, description, alarm }) {
  const summary = escapeIcsText(title);
  return [
    "BEGIN:VEVENT",
    `UID:${uid}@${UID_DOMAIN}`,
    `DTSTAMP:${stamp}`,
    ...when,
    `SUMMARY:${summary}`,
    ...(description ? [`DESCRIPTION:${escapeIcsText(description)}`] : []),
    "TRANSP:TRANSPARENT",
    ...(alarm ? ["BEGIN:VALARM", "ACTION:DISPLAY", `DESCRIPTION:${summary}`, `TRIGGER:${alarm}`, "END:VALARM"] : []),
    "END:VEVENT",
  ];
}

// Một lần cụ thể. Sự kiện nhiều ngày của dòng họ được máy chủ tách theo ngày nên gộp lại theo manager_event_id.
function occurrenceLines(event, { stamp, labels }) {
  const isAnniversary = event.type === "death_anniversary";
  const when = whenLines(event);
  return eventLines({
    uid: event.manager_event_id ? `manager-event-${event.manager_event_id}` : `calendar-${event.id}`,
    stamp,
    when,
    title: event.title,
    description: isAnniversary ? anniversaryDescription(event, labels) : event.note,
    alarm: isAnniversary ? (when[0].includes("VALUE=DATE") ? ALL_DAY_ALARM : TIMED_ALARM) : "",
  });
}

// Sinh nhật tự tính lặp theo ngày dương: một sự kiện RRULE cho mỗi người.
function birthdayLines(occurrences, { stamp, labels, lastYear }) {
  const dates = occurrences.map((event) => event.date).sort();
  const [first] = dates;
  // Sinh 29/02: năm thường máy chủ tính vào 28/02, tức luôn là ngày cuối tháng 2.
  const isLeapDay = dates.some((date) => date.endsWith("-02-29"));
  // Năm máy chủ đã bỏ (người dùng tự ghi lịch riêng cho sinh nhật năm đó) thì loại khỏi chuỗi lặp.
  const skipped = [];
  for (let year = Number(first.slice(0, 4)) + 1; year <= lastYear; year += 1) {
    if (!dates.some((date) => date.startsWith(`${year}-`))) skipped.push(toIcsDate(`${year}${first.slice(4)}`));
  }
  return eventLines({
    uid: `birthday-${occurrences[0].person_id}`,
    stamp,
    when: [
      ...whenLines({ date: first }),
      `RRULE:FREQ=YEARLY${isLeapDay ? ";BYMONTH=2;BYMONTHDAY=-1" : ""}`,
      ...(skipped.length ? [`EXDATE;VALUE=DATE:${skipped.join(",")}`] : []),
    ],
    title: occurrences[0].title,
    description: labels.birthday,
  });
}

// labels: { calendarName, birthday, anniversary({ day, month }) }. now: thời điểm tải, ghi vào DTSTAMP.
export function buildCalendarIcs({ events, year, labels, now = new Date() }) {
  const context = { stamp: toIcsUtc(now), labels, lastYear: exportRange(year).lastYear };
  const birthdays = new Map();
  const occurrences = new Map();
  for (const event of events) {
    if (!event?.date) continue;
    if (isAutoBirthday(event)) {
      birthdays.set(event.person_id, [...(birthdays.get(event.person_id) || []), event]);
      continue;
    }
    const key = event.manager_event_id ? `manager-${event.manager_event_id}` : event.id;
    if (!occurrences.has(key)) occurrences.set(key, event);
  }
  const name = escapeIcsText(labels.calendarName);
  return joinIcsLines([
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Gia Pha Viet//Lich dong ho//VI",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${name}`,
    "X-WR-TIMEZONE:Asia/Ho_Chi_Minh",
    ...[...occurrences.values()].flatMap((event) => occurrenceLines(event, context)),
    ...[...birthdays.values()].flatMap((group) => birthdayLines(group, context)),
    "END:VCALENDAR",
  ]);
}
