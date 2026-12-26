// Cách người đang đăng nhập gọi một người trên cây. Máy chủ tính quan hệ và lọc theo quyền (GET /api/chatbot/relationship/:id);
// ở đây chỉ đọc kết quả, nhớ lại trong phiên mở cây và dựng phần giải thích "(anh trai của cha)".

export const KINSHIP_STATUS = { LOADING: "loading", FOUND: "found", SELF: "self", NONE: "none", HIDDEN: "hidden" };

const HIDDEN = { status: KINSHIP_STATUS.HIDDEN };
// Bị chặn vì hỏi quá nhanh (hạn mức riêng của API xưng hô, 120 lượt/phút): nghỉ đúng số giây máy chủ báo, không báo thì một phút.
const DEFAULT_PAUSE_SEC = 60;
const pauseMs = (error) => {
  const seconds = Number(error?.data?.retryAfterSec);
  return (seconds > 0 ? seconds : DEFAULT_PAUSE_SEC) * 1000;
};
const MAX_GLOSS_STEPS = 5;

const GRANDPARENTS = {
  "father.father": "paternalGrandfather",
  "father.mother": "paternalGrandmother",
  "mother.father": "maternalGrandfather",
  "mother.mother": "maternalGrandmother",
};
const EDGES = new Set([
  "father", "mother", "son", "daughter", "child", "spouse", "older_brother", "younger_brother", "older_sister",
  "younger_sister", "older_sibling", "younger_sibling", "sibling", "half_sibling", "step_father", "step_mother",
  "step_son", "step_daughter", "step_child", "adopted_parent", "adopted_son", "adopted_daughter", "adopted_child",
]);

export function readKinship(response) {
  const relation = response?.relationship;
  const label = String(relation?.relationshipLabel || "").trim();
  const path = Array.isArray(relation?.relationshipPath) ? relation.relationshipPath : [];
  if (relation && !path.length) return { status: KINSHIP_STATUS.SELF };
  // "họ hàng qua đường cha -> ..." là chuỗi bước đi, không phải một cách gọi.
  if (!label || label.includes("->")) return { status: KINSHIP_STATUS.NONE };
  return { status: KINSHIP_STATUS.FOUND, label, path };
}

// Bộ nhớ kết quả của một lần mở cây. load(personId, signal) gọi API; mỗi người chỉ gọi một lần.
export function createKinshipLookup(load, now = Date.now) {
  const results = new Map();
  let noViewer = false;
  let pausedUntil = 0;

  const peek = (personId) => results.get(Number(personId)) || (noViewer || now() < pausedUntil ? HIDDEN : null);

  const resolveError = (personId, error) => {
    if (error?.status === 404) {
      results.set(personId, { status: KINSHIP_STATUS.NONE });
      return results.get(personId);
    }
    // 400: tài khoản chưa gắn hồ sơ trên cây này; 403: không thuộc dòng họ. Hỏi người khác cũng vậy.
    if (error?.status === 400 || error?.status === 403) noViewer = true;
    if (error?.status === 429) pausedUntil = now() + pauseMs(error);
    return HIDDEN; // lỗi tạm thời không ghi nhớ: chọn lại người đó thì thử lại
  };

  return {
    peek,
    async fetch(personId, signal) {
      const id = Number(personId);
      const known = peek(id);
      if (known) return known;
      try {
        const result = readKinship(await load(id, signal));
        results.set(id, result);
        return result;
      } catch (error) {
        return signal?.aborted ? HIDDEN : resolveError(id, error);
      }
    },
  };
}

// ["father", "older_brother"] -> "anh trai của cha". Trả "" khi không thêm gì cho nhãn hoặc đường đi quá dài.
export function kinshipGloss({ label = "", path = [] }, targetGender, t) {
  const grandparent = GRANDPARENTS[path.slice(0, 2).join(".")];
  const rest = grandparent ? path.slice(2) : path;
  if (!path.length || rest.length > MAX_GLOSS_STEPS || label.includes("(") || rest.some((edge) => !EDGES.has(edge))) return "";
  const edgeText = (edge, isLast) => {
    const gender = isLast && edge === "spouse" ? { 1: "husband", 2: "wife" }[Number(targetGender)] : null;
    return t(`tree.kinship.edges.${gender || edge}`);
  };
  const gloss = rest.reduce((of, edge, index) => {
    const relation = edgeText(edge, index === rest.length - 1);
    return of ? t("tree.kinship.of", { relation, of }) : relation;
  }, grandparent ? t(`tree.kinship.edges.${grandparent}`) : "");
  return gloss.toLowerCase() === label.toLowerCase() ? "" : gloss;
}
