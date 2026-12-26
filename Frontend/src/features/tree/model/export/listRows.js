// Các dòng của bố cục "danh sách phả hệ": mỗi người một dòng, thụt vào theo đời, vợ/chồng ghi cạnh. Hàm thuần.
export const TONE = { INK: "ink", MUTED: "muted", ACCENT: "accent" };

const token = (text, tone = TONE.INK, extra = {}) => ({ text, tone, ...extra });

function nodeTokens(node, labels) {
  const years = (person) => labels.years(person, false);
  const spouses = node.spouses.flatMap((spouse, index) => [
    token(`${index ? "· " : "– "}${labels.spouseTitle(spouse)}:`, TONE.MUTED),
    token(labels.name(spouse.person)),
    years(spouse.person) && token(`(${years(spouse.person)})`, TONE.MUTED),
  ]);
  return [
    token(labels.name(node.person), TONE.INK, { bold: true }),
    years(node.person) && token(`(${years(node.person)})`, TONE.MUTED),
    labels.childNote(node.childType) && token(`[${labels.childNote(node.childType)}]`, TONE.ACCENT),
    ...spouses,
  ].filter(Boolean);
}

const refTokens = (item, labels) => [
  token(labels.name(item.person)),
  labels.childNote(item.childType) && token(`[${labels.childNote(item.childType)}]`, TONE.ACCENT),
  token("", TONE.ACCENT, { ref: item.person.id }),
].filter(Boolean);

// Trả các dòng theo thứ tự đọc: { kind, depth, rails, last, generation, tokens, people, path }.
// rails[k]: nét dọc của bậc k còn đi tiếp xuống dưới; last: con cuối của bậc này; path: tên các đời trên (để nhắc ở đầu trang).
export function buildListRows(tree, labels) {
  const rows = [];
  const visit = (item, depth, rails, last, path) => {
    const base = { depth, rails, last, path, generation: item.person.generation };
    if (item.ref) {
      rows.push({ ...base, kind: "ref", tokens: refTokens(item, labels), people: [] });
      return;
    }
    rows.push({ ...base, kind: "person", tokens: nodeTokens(item, labels), people: [item.person.id, ...item.spouses.map(({ person }) => person.id)] });
    const below = depth ? [...rails, !last] : [];
    const names = [...path, labels.name(item.person)];
    item.groups.forEach((group, index) => {
      if (item.named) rows.push({ kind: "group", depth: depth + 1, rails: below, last: false, path: names, tokens: [token(`${labels.groupTitle(group)}:`, TONE.MUTED)], people: [] });
      const finalGroup = index === item.groups.length - 1;
      group.items.forEach((child, at) => visit(child, depth + 1, below, finalGroup && at === group.items.length - 1, names));
    });
  };
  tree.roots.forEach((root) => visit(root, 0, [], true, []));
  return rows;
}
