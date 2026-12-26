// Kế hoạch do LLM lập trả `entities` là MẢNG tên, còn các handler quan hệ đọc dạng đối tượng
// ({ source, targetName }). Không đổi dạng thì handler đọc ra undefined: trả lời "…khớp với "undefined""
// hoặc không gửi phản hồi nào (yêu cầu treo). Đổi một lần ở đây, ngay sau khi lập kế hoạch.
const NAMED_PERSON_INTENTS = new Set(['find_relationship', 'list_children', 'find_spouse', 'child_status', 'person_anniversary']);
// Hỏi về chính mình: handler nhận đúng một tên "tôi".
const SELF_INTENTS = new Set(['list_children', 'find_spouse']);
const SELF_WORDS = new Set(['tôi', 'mình', 'tui', 'tao', 'bản thân', 'bản thân tôi']);
const ASK_WHO_ANSWER = 'Bạn muốn hỏi về ai? Vui lòng nêu tên người đó trong gia phả.';

const cleanNames = (values) => values.map((value) => (typeof value === 'string' ? value.normalize('NFC').trim() : '')).filter(Boolean);

function normalizePlannedEntities(plan) {
    if (!plan || !Array.isArray(plan.entities) || !NAMED_PERSON_INTENTS.has(plan.intent)) return plan;
    let targetName = cleanNames(plan.entities);
    const onlySelf = targetName.length === 1 && SELF_WORDS.has(targetName[0].toLowerCase());
    if (SELF_INTENTS.has(plan.intent) && (!targetName.length || onlySelf)) targetName = ['tôi'];
    return { ...plan, entities: { source: 'named_person', targetName } };
}

// Tên người đang được hỏi (chuỗi đầu tiên có nội dung) hoặc '' khi câu hỏi không nêu tên.
function askedName(name) {
    return cleanNames([].concat(name ?? []))[0] || '';
}

module.exports = { normalizePlannedEntities, askedName, ASK_WHO_ANSWER };
