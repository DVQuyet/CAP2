// Gói nhiều PNG vào một tệp ZIP, không nén thêm (PNG đã nén). Hàm thuần.
// Trình duyệt chặn hoặc hỏi lại khi một lần bấm tải về hàng chục tệp, nên nhiều tờ phải nằm trong một tệp.
import { crc32 } from "./crc32.js";

const VIETNAM_OFFSET_MS = 7 * 3600 * 1000;
const UTF8_NAME = 0x0800;

function dosDateTime(date) {
  const local = new Date(date.getTime() + VIETNAM_OFFSET_MS);
  return {
    time: (local.getUTCHours() << 11) | (local.getUTCMinutes() << 5) | (local.getUTCSeconds() >> 1),
    day: ((local.getUTCFullYear() - 1980) << 9) | ((local.getUTCMonth() + 1) << 5) | local.getUTCDate(),
  };
}

// fields: [số byte, giá trị][] ghi little-endian.
function record(fields) {
  const bytes = new Uint8Array(fields.reduce((sum, [size]) => sum + size, 0));
  const view = new DataView(bytes.buffer);
  let offset = 0;
  fields.forEach(([size, value]) => {
    if (size === 2) view.setUint16(offset, value, true);
    else view.setUint32(offset, value, true);
    offset += size;
  });
  return bytes;
}

// files: [{ name, data: Uint8Array }]. Trả { parts, size } để đưa thẳng vào Blob.
export function buildZip(files, { date = new Date() } = {}) {
  const { time, day } = dosDateTime(date);
  const parts = [];
  const central = [];
  let size = 0;
  const push = (list, bytes) => list.push(bytes);
  files.forEach(({ name, data }) => {
    const encoded = new TextEncoder().encode(name);
    const shared = [[2, 20], [2, UTF8_NAME], [2, 0], [2, time], [2, day], [4, crc32(data)], [4, data.length], [4, data.length], [2, encoded.length], [2, 0]];
    const local = record([[4, 0x04034b50], ...shared]);
    push(central, record([[4, 0x02014b50], [2, 20], ...shared, [2, 0], [2, 0], [2, 0], [4, 0], [4, size]]));
    push(central, encoded);
    [local, encoded, data].forEach((bytes) => push(parts, bytes));
    size += local.length + encoded.length + data.length;
  });
  const centralSize = central.reduce((sum, bytes) => sum + bytes.length, 0);
  const end = record([[4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, centralSize], [4, size], [2, 0]]);
  return { parts: [...parts, ...central, end], size: size + centralSize + end.length };
}
