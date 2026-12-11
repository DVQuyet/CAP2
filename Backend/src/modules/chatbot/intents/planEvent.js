// Lên kế hoạch sự kiện (mục C, nhóm 2): "Lên kế hoạch giỗ ông nội", "Lập kế hoạch họp họ cuối năm",
// "chuẩn bị giỗ Trần Văn Hưng", "kế hoạch mừng thọ bà nội", "len ke hoach gio ong noi".
// Đọc chữ có dấu (accentMatch), không bỏ dấu. Người (who) cắt trên câu
// gốc nên giữ nguyên dấu; tìm người và hỏi lại khi mơ hồ do handler (eventPlanHandler.js) làm bằng luồng sẵn có.
// Trả { intent: 'plan_event', entities: { kind, who, label } }.
const { toNFC } = require('../text/vietnameseText');
const { stripQuestionNoise } = require('./shared');
const { words, cutTail } = require('./accentMatch');

const POLITE = '(?:(?:hãy |xin )?(?:giúp|giùm|hộ) (?:tôi|mình|em|tui) |hãy |bạn |xin )?';
const PLAN_HEAD = words(`^${POLITE}(?:(?:lên|lập|làm|soạn|xây dựng|gợi ý|cho tôi|cho mình) )?(?:một )?(?:bản )?kế hoạch (?:cho |để |tổ chức )?(?:(?:ngày|buổi|đám|lễ) )?(?<rest>.+)$`);
const PREPARE_HEAD = words(`^${POLITE}chuẩn bị (?:cho |tổ chức )?(?:(?:ngày|buổi|đám|lễ) )?(?<rest>.+)$`);
// "Chuẩn bị giỗ cần những gì?" là câu hỏi phong tục, không phải yêu cầu lập kế hoạch.
const KNOWLEDGE_TAIL = words('\\b(?:là gì|những gì|cần gì|gồm gì|cái gì|thế nào|ra sao|như nào)\\b');

const DEATH_DAY = words('^(?:cúng )?(?:giỗ|kỵ nhật|kị nhật)(?: (?:đầu|hết|thường))?(?: (?:của|cho))?(?: (?<who>.+))?$');
// "giỗ cụ tổ/ông tổ" là giỗ tổ của cả họ (trước đây tìm người tên "Ông tổ" hoặc hỏi lại giữa vợ chồng thủy tổ).
const CLAN_DAY = words('^(?:tổ|họ|tổ họ|dòng họ|tổ tiên|thủy tổ|cụ tổ|ông tổ|cụ thủy tổ|ông thủy tổ|ông bà tổ)$');
const LONGEVITY = words('^mừng thọ(?: (?:của|cho))?(?: (?<who>.+))?$');
// [loại, cụm có dấu dùng làm nhãn]; câu không dấu vẫn ra nhãn có dấu.
const CLAN_EVENTS = [
    ['clan_anniversary', 'giỗ tổ'],
    ['grave_visit', 'tảo mộ'],
    ['grave_visit', 'đi tảo mộ'],
    ...['họp họ', 'họp mặt', 'họp tộc', 'họp chi', 'họp dòng họ', 'đại hội', 'tết họ', 'sinh hoạt họ'].map((label) => ['clan_meeting', label]),
].map(([kind, label]) => ({ kind, label: label.replace(/^đi /, ''), pattern: words(`^${label}\\b`) }));
// Thời điểm nói kèm người ("giỗ ông nội năm nay", "mừng thọ bà nội ngày 20/12"): cắt khỏi tên.
const WHO_TAIL = words(' (?:(?:vào )?(?:năm nay|năm tới|năm sau|sắp tới|lần tới|cuối năm|đầu năm)|(?:vào )?(?:ngày|hôm|lúc|tháng) .+|\\d.*)$');
const NOT_A_PERSON = words('^(?:này|đó|sắp tới|năm nay|cuối năm)$');

function cleanWho(raw) {
    if (!raw) return null;
    const who = cutTail(raw.trim(), WHO_TAIL).replace(/[,;]+$/, '').trim();
    return who && !NOT_A_PERSON.test(who) ? who : null;
}

function planOf(rest) {
    const clan = CLAN_EVENTS.find((item) => item.pattern.test(rest));
    if (clan) return { kind: clan.kind, who: null, label: clan.label };
    const death = DEATH_DAY.match(rest);
    if (death) {
        const who = cleanWho(death.groups.who);
        if (who && CLAN_DAY.test(who)) return { kind: 'clan_anniversary', who: null, label: 'giỗ tổ' };
        return { kind: 'death_anniversary', who, label: 'giỗ' };
    }
    const longevity = LONGEVITY.match(rest);
    if (longevity) return { kind: 'longevity', who: cleanWho(longevity.groups.who), label: 'mừng thọ' };
    return null;
}

function parsePlanEvent(message) {
    const text = toNFC(stripQuestionNoise(message)).replace(/[,.;:!?]+$/, '');
    const plan = PLAN_HEAD.match(text);
    const prepare = plan ? null : PREPARE_HEAD.match(text);
    const head = plan || prepare;
    if (!head) return null;
    if (prepare && KNOWLEDGE_TAIL.test(text)) return null;
    const found = planOf(head.groups.rest.trim());
    if (!found) return null;
    return {
        intent: 'plan_event',
        confidence: head.plainMatch ? 0.78 : 0.86,
        entities: { ...found },
    };
}

module.exports = { parsePlanEvent };
