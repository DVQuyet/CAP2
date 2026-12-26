// Khổ giấy và bố cục trang của ảnh xuất: đặt cây, khối tiêu đề và chân ảnh vào trang. Hàm thuần.
// Đơn vị của trang là px ở 96 dpi, nên in ở độ nét 1x thì 1 px = 1/96 inch.
export const PX_PER_MM = 96 / 25.4;
const PT_PER_PX = 0.75;

export const PAPER = { FIT: "fit", A4: "a4", A3: "a3", A2: "a2" };
export const PAPERS = Object.values(PAPER);
export const ORIENTATION = { LANDSCAPE: "wide", PORTRAIT: "tall" };
const PAPER_MM = {
  a4: { short: 210, long: 297, margin: 10 },
  a3: { short: 297, long: 420, margin: 12 },
  a2: { short: 420, long: 594, margin: 15 },
};

// Cây ít người không phóng quá mức này, tránh vài thẻ khổng lồ trên tờ A2.
const MAX_PAPER_ZOOM = 2;
const FIT_PADDING = 64;
const FRAME_INSET = 34;
const HEADER_GAP = 30;
const FOOTER_GAP = 20;

export const isPaper = (paper) => Boolean(PAPER_MM[paper]);

// Khối chữ { width, height } đo ở cỡ gốc. Rộng hơn chỗ trống thì thu nhỏ đều.
const blockScale = (block, unit, available) => (block ? Math.min(unit, available / Math.max(1, block.width)) : 0);

function paperPage({ content, paper, orientation, header, footer, frame }) {
  const size = PAPER_MM[paper];
  const landscape = orientation !== ORIENTATION.PORTRAIT;
  const widthMm = landscape ? size.long : size.short;
  const heightMm = landscape ? size.short : size.long;
  const width = Math.round(widthMm * PX_PER_MM);
  const height = Math.round(heightMm * PX_PER_MM);
  const unit = size.short / PAPER_MM.a4.short;
  const margin = size.margin * PX_PER_MM;
  const inset = margin + (frame ? FRAME_INSET * unit : 0);
  const innerWidth = width - inset * 2;
  const headerScale = blockScale(header, unit, innerWidth);
  const footerScale = blockScale(footer, unit, innerWidth);
  const top = inset + (header ? header.height * headerScale + HEADER_GAP * unit : 0);
  const bottom = height - inset - (footer ? footer.height * footerScale + FOOTER_GAP * unit : 0);
  const scale = Math.min(innerWidth / content.width, (bottom - top) / content.height, MAX_PAPER_ZOOM);
  return {
    page: { width, height, widthMm, heightMm },
    unit,
    margin,
    tree: {
      scale,
      x: (width - content.width * scale) / 2,
      y: top + (bottom - top - content.height * scale) / 2,
    },
    header: header ? { x: width / 2, y: inset, scale: headerScale } : null,
    footer: footer ? { x: inset, y: height - inset - footer.height * footerScale, scale: footerScale, width: innerWidth / footerScale } : null,
  };
}

// Vừa khít cây: trang lớn theo cây. Cây càng lớn thì tiêu đề và lề càng lớn để vẫn cân đối.
function fitPage({ content, header, footer, frame }) {
  const unit = Math.min(2.5, Math.max(1, Math.sqrt(content.width * content.height) / 1800));
  const inset = (FIT_PADDING + (frame ? FRAME_INSET : 0)) * unit;
  const innerWidth = Math.max(content.width, (header?.width || 0) * unit, (footer?.width || 0) * unit);
  const width = Math.ceil(innerWidth + inset * 2);
  const top = inset + (header ? (header.height + HEADER_GAP) * unit : 0);
  const treeBottom = top + content.height;
  const height = Math.ceil(treeBottom + (footer ? (footer.height + FOOTER_GAP) * unit : 0) + inset);
  return {
    page: { width, height, widthMm: null, heightMm: null },
    unit,
    margin: 18 * unit,
    tree: { scale: 1, x: (width - content.width) / 2, y: top },
    header: header ? { x: width / 2, y: inset, scale: unit } : null,
    footer: footer ? { x: inset, y: height - inset - footer.height * unit, scale: unit, width: (width - inset * 2) / unit } : null,
  };
}

// content: khung bao sát cây { width, height }. header/footer: cỡ khối chữ ở tỉ lệ 1, null = không in.
// margin: khoảng từ mép trang tới khung trang trí. tree.x/y: góc trên trái của khung bao cây trên trang.
export function planExportPage({ content, paper = PAPER.FIT, orientation = ORIENTATION.LANDSCAPE, header = null, footer = null, frame = false }) {
  const safe = { width: Math.max(1, content.width), height: Math.max(1, content.height) };
  const input = { content: safe, paper, orientation, header, footer, frame };
  return isPaper(paper) ? paperPage(input) : fitPage(input);
}

// Cỡ chữ tên người trên thẻ theo cỡ chữ của cây (khớp với thẻ trong ảnh xuất).
export const exportNameSize = (fontSize) => Math.round((Number(fontSize) || 17) * 0.88);

export const READABLE = { OK: "ok", SMALL: "small", TINY: "tiny" };
const level = (value, ok, small) => (value >= ok ? READABLE.OK : value >= small ? READABLE.SMALL : READABLE.TINY);

// Chữ tên người có đọc được không. Trên giấy tính bằng point (từ 6pt đọc được, dưới 4pt coi như không);
// ảnh vừa khít cây tính bằng điểm ảnh khi xem 100% (rasterScale = null nghĩa là SVG, phóng to tùy ý).
export function nameReadability({ plan, nameSize, rasterScale = null }) {
  const size = nameSize * plan.tree.scale;
  if (plan.page.widthMm) {
    const pt = Math.round(size * PT_PER_PX * 10) / 10;
    return { unit: "pt", value: pt, level: level(pt, 6, 4) };
  }
  if (rasterScale == null) return { unit: "px", value: null, level: READABLE.OK };
  const px = Math.round(size * rasterScale * 10) / 10;
  return { unit: "px", value: px, level: level(px, 10, 7) };
}

// Khổ nhỏ nhất (cả hai chiều) mà tên người đạt cỡ đọc được; null = không khổ nào đủ, nên chia nhánh.
export function suggestPaper(input, nameSize) {
  for (const paper of [PAPER.A4, PAPER.A3, PAPER.A2]) {
    for (const orientation of [ORIENTATION.LANDSCAPE, ORIENTATION.PORTRAIT]) {
      const plan = planExportPage({ ...input, paper, orientation });
      if (nameReadability({ plan, nameSize }).level === READABLE.OK) return { paper, orientation };
    }
  }
  return null;
}
