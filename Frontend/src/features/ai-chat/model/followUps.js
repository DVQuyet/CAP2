// Hàm thuần chọn câu hỏi gợi ý: màn chào và 2–3 câu tiếp theo sau mỗi câu trả lời.
// Ưu tiên câu máy chủ gợi ý cho chính câu trả lời đó; không có thì dùng bộ câu tĩnh theo intent (qua i18n).
import { normalizeSuggestions } from "./chatUx.js";

export const MAX_FOLLOW_UPS = 3;
const MIN_FROM_SERVER = 2;

const PERSON_KEYS = ["suggestPersonBirth", "suggestPersonChildren", "suggestPersonParents"];
const KEYS_BY_GROUP = {
  kin: ["askMyParents", "example2", "askMyGeneration", "askFirstGeneration"],
  clan: ["askGenerationCount", "askEldest", "askFirstGeneration", "askPeopleCount"],
  events: ["askUpcomingAnniversary", "askBirthdaysThisMonth", "example3", "askPeopleCount"],
  start: ["askMyParents", "askPeopleCount", "askUpcomingAnniversary", "example1"],
};
const INTENTS_BY_GROUP = {
  kin: [
    "find_by_kinship", "find_relationship", "compare_relationship", "relationship_query", "relationship_expression",
    "follow_up_relationship_query", "reverse_relationship", "kinship_check", "kinship_call_term", "find_parents", "find_spouse",
    "list_children", "list_ancestors", "find_generation", "family_side", "nearest_relatives", "sibling_rank", "child_order",
    "self_identity", "household",
  ],
  clan: ["stats_count", "scoped_stats", "generation_members", "same_generation", "member_list", "age_list", "clan_history", "clan_info", "memories_stories"],
  events: ["events_upcoming", "event_lookup", "create_event_draft", "plan_event", "person_anniversary", "first_anniversary", "lunar_date", "customs_knowledge"],
};
const groupOf = (intent) => Object.keys(INTENTS_BY_GROUP).find((group) => INTENTS_BY_GROUP[group].includes(intent)) || "start";

const keyOf = (text) => String(text || "").normalize("NFC").trim().toLowerCase().replace(/[?.!\s]+$/u, "");

// Trợ lý chỉ hiểu chắc câu tiếng Việt: giao diện tiếng Anh hiện câu tiếng Anh nhưng gửi đi câu tiếng Việt (ask).
function sampleQuestion(key, t, vars = {}) {
  const text = t(`aiChat.${key}`, vars);
  return { id: `ctx-${key}`, text, ask: t(`aiChat.${key}`, { ...vars, lng: "vi" }) };
}

function pickUnique(items, askedTexts, limit) {
  const seen = new Set(askedTexts.map(keyOf));
  const picked = [];
  for (const item of items) {
    const key = keyOf(item.ask || item.text);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picked.push(item);
    if (picked.length >= limit) break;
  }
  return picked;
}

function staticSuggestions(metadata, t) {
  if (typeof t !== "function") return [];
  const group = KEYS_BY_GROUP[groupOf(metadata?.intent)];
  const name = metadata?.targetPerson?.name || metadata?.subjectPerson?.name;
  return [
    ...(name ? PERSON_KEYS.map((key) => sampleQuestion(key, t, { name })) : []),
    ...group.map((key) => sampleQuestion(key, t)),
  ];
}

// Ba câu ở màn chào: câu máy chủ dựng từ tên người thật trong dòng họ, thiếu thì bù câu mẫu.
export function buildWelcomeSuggestions({ apiSuggestions = [], t }) {
  const examples = ["example1", "example2", "example3"].map((key) => sampleQuestion(key, t));
  return pickUnique([...normalizeSuggestions(apiSuggestions, "api"), ...examples], [], MAX_FOLLOW_UPS);
}

// Câu gợi ý dưới danh sách tin. Trả [] khi màn chào đang hiện, khi trợ lý đang hỏi lại (đã có nút chọn) hoặc vừa báo lỗi.
export function buildContextualSuggestions({ apiSuggestions = [], messages = [], ready = false, needsPersonSelection = false, t }) {
  if (!ready || needsPersonSelection || !messages.length) return [];
  const asked = messages.filter((item) => item?.role === "user").slice(-3).map((item) => item.content);
  const lastBot = messages.findLast((item) => item?.role === "assistant");
  if (!lastBot) return pickUnique(normalizeSuggestions(apiSuggestions, "api"), asked, MAX_FOLLOW_UPS);
  if (lastBot.isError || lastBot.metadata?.needsClarification) return [];
  const fromServer = pickUnique(normalizeSuggestions(lastBot.metadata?.suggestions, "next-question"), asked, MAX_FOLLOW_UPS);
  if (fromServer.length >= MIN_FROM_SERVER) return fromServer;
  return pickUnique([...fromServer, ...staticSuggestions(lastBot.metadata, t)], asked, MAX_FOLLOW_UPS);
}
