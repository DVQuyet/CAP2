// Phông Noto Sans (SIL OFL 1.1) của bản in gọn: đo chữ bằng chính phông sẽ nhúng nên dòng chữ không bao giờ lệch.
// Hai tệp trong assets/fonts cắt từ Backend/assets/fonts, chỉ giữ chữ Latinh và tiếng Việt (mỗi tệp 50 KB);
// lệnh cắt ghi ở docs/VIEC_CHUA_LAM.md, mục "bản in xếp gọn".
import { readFont } from "../../model/export/ttfFont.js";
import { BODY_FONT } from "./treeExportTheme.js";

const FAMILY = "Noto Sans Print";
const TIMEOUT_MS = 12000;
const FILES = {
  regular: { url: new URL("../../assets/fonts/NotoSansPrint-Regular.ttf", import.meta.url).href, weight: 400 },
  bold: { url: new URL("../../assets/fonts/NotoSansPrint-Bold.ttf", import.meta.url).href, weight: 700 },
};

let pending = null;

function base64(bytes) {
  let binary = "";
  for (let index = 0; index < bytes.length; index += 0x8000) binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  return btoa(binary);
}

export function createPrintFonts(regular, bold) {
  return {
    regular, bold,
    family: `'${FAMILY}', ${BODY_FONT}`,
    measure: (text, size, isBold) => (isBold ? bold : regular).width(text, size),
    css: () => [[regular, 400], [bold, 700]].map(([font, weight]) => `@font-face{font-family:"${FAMILY}";font-weight:${weight};src:url(data:font/ttf;base64,${base64(font.bytes)}) format("truetype");}`).join("\n"),
  };
}

// Không tải được phông (mất mạng): đo bằng phông của trang, PDF sẽ là ảnh.
export function fallbackPrintFonts(measureCtx) {
  return {
    regular: null, bold: null, family: BODY_FONT, css: () => "",
    measure: (text, size, isBold) => {
      measureCtx.font = `${isBold ? 700 : 400} ${size}px ${BODY_FONT}`;
      return measureCtx.measureText(text).width;
    },
  };
}

async function load({ url }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`font ${response.status}`);
    return readFont(await response.arrayBuffer());
  } finally {
    clearTimeout(timer);
  }
}

// Tải một lần cho cả phiên; lỗi thì lần sau thử lại.
export function loadPrintFonts(measureCtx) {
  pending ||= Promise.all([load(FILES.regular), load(FILES.bold)]).then(([regular, bold]) => createPrintFonts(regular, bold));
  return pending.catch(() => {
    pending = null;
    return fallbackPrintFonts(measureCtx);
  });
}
