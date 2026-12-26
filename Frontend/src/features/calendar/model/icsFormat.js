// Quy tắc định dạng của iCalendar (RFC 5545): escape, gập dòng, ngày giờ. Hàm thuần, không biết gì về dòng họ.
const MAX_LINE_OCTETS = 75;
const CONTROL_EXCEPT_TAB = /[^\P{Cc}\t]/gu;

export function escapeIcsText(value) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(CONTROL_EXCEPT_TAB, "");
}

function utf8Length(char) {
  const code = char.codePointAt(0);
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  return code < 0x10000 ? 3 : 4;
}

// Mỗi dòng tối đa 75 octet (không tính CRLF); dòng nối bắt đầu bằng một dấu cách và dấu cách đó cũng được tính.
// Duyệt theo ký tự nên không bao giờ cắt giữa một chữ tiếng Việt nhiều byte.
export function foldIcsLine(line) {
  let folded = "";
  let octets = 0;
  for (const char of line) {
    const size = utf8Length(char);
    if (octets + size > MAX_LINE_OCTETS) {
      folded += "\r\n ";
      octets = 1;
    }
    folded += char;
    octets += size;
  }
  return folded;
}

export function joinIcsLines(lines) {
  return `${lines.map(foldIcsLine).join("\r\n")}\r\n`;
}

// "2026-09-25" -> "20260925"
export function toIcsDate(iso) {
  return iso.replaceAll("-", "");
}

export function nextIsoDay(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + 1)).toISOString().slice(0, 10);
}

// Mốc thời gian UTC: 20260925T013000Z
export function toIcsUtc(date) {
  return `${date.toISOString().slice(0, 19).replace(/[-:]/g, "")}Z`;
}
