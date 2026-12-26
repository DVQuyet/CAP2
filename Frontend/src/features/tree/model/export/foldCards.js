// Thẻ thu nhỏ của bản in gập theo nhánh: không ảnh, tên và năm, vợ/chồng xếp ngay dưới người neo. Hàm thuần.
// Đơn vị là px ở tỉ lệ 1, tên cỡ CARD.name; foldPlan.js nhân tỉ lệ để ra cỡ chữ trên giấy.
export const CARD = { width: 152, padX: 9, padY: 5, name: 15, nameLine: 18, meta: 12, metaLine: 15, minHeight: 34 };
const MAX_NAME_LINES = 2;

export const CARD_KIND = { MAIN: "main", STUB: "stub", REF: "ref" };

// Ngắt chữ theo từ, quá số dòng thì cắt bằng dấu ba chấm. measure(text) -> bề rộng.
export function wrapWords(text, width, maxLines, measure) {
  const lines = [""];
  String(text || "").trim().split(/\s+/).forEach((word) => {
    const next = lines[lines.length - 1] ? `${lines[lines.length - 1]} ${word}` : word;
    if (!lines[lines.length - 1] || measure(next) <= width) lines[lines.length - 1] = next;
    else lines.push(word);
  });
  const kept = lines.slice(0, maxLines);
  return kept.map((line, index) => {
    const cut = index === maxLines - 1 && lines.length > maxLines;
    if (!cut && measure(line) <= width) return line;
    let short = [...line];
    while (short.length > 1 && measure(`${short.join("")}…`) > width) short = short.slice(0, -1);
    return `${short.join("").trim()}…`;
  });
}

const textWidth = CARD.width - CARD.padX * 2;

function cardRow(person, metas, { labels, measure }) {
  const names = wrapWords(labels.name(person), textWidth, MAX_NAME_LINES, (text) => measure(text, CARD.name, true));
  const lines = metas.filter(Boolean).map((meta) => ({ ...meta, text: wrapWords(meta.text, textWidth, 1, (text) => measure(text, CARD.meta, false))[0] }));
  return { person, names, metas: lines, height: names.length * CARD.nameLine + lines.length * CARD.metaLine + CARD.padY * 2 };
}

function toCard(kind, person, rows) {
  const height = Math.max(CARD.minHeight, rows.reduce((sum, row) => sum + row.height, 0));
  return { kind, person, rows, width: CARD.width, height };
}

const note = (text) => (text ? { text } : null);

// Thẻ chính của một mục: người neo rồi tới từng vợ/chồng.
export function mainCard(node, ctx) {
  const { labels } = ctx;
  return toCard(CARD_KIND.MAIN, node.person, [
    cardRow(node.person, [note(labels.childNote(node.childType)), note(labels.years(node.person, true))], ctx),
    ...node.spouses.map((spouse) => cardRow(spouse.person, [note(labels.spouseNote(spouse)), note(labels.years(spouse.person, false))], ctx)),
  ]);
}

// Thẻ trỏ sang khối khác. Chừa sẵn một dòng cho "xem khối N": số khối chỉ biết sau khi xếp tờ.
export function pointerCard(kind, { person, childType }, ctx) {
  const card = toCard(kind, person, [cardRow(person, [note(ctx.labels.childNote(childType)), { text: "", pointer: true }], ctx)]);
  return { ...card, childType };
}
