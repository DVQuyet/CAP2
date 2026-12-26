// Parser ý định đọc chữ có dấu (bước L8): ngày giỗ một người, sự kiện sắp tới, tra sự kiện, kỷ niệm.
// Tên người và từ khóa sự kiện cắt theo vị trí trên câu gốc nên giữ nguyên dấu.
const { splitKinshipTerms } = require('../kinshipTermService');
const { toNFC } = require('../text/vietnameseText');
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, cutTail } = require('./accentMatch');

const DEATH_DAY_WORDS = '(?:ngày giỗ|giỗ|kỵ nhật|kị nhật)';
const TAIL = '(?:(?:là|vào|rơi vào) )?(?:ngày nào|khi nào|bao giờ|lúc nào|hôm nào|tháng nào|ngày mấy)';
const DEATH_DAY = words('\\b(?:giỗ|kỵ nhật|kị nhật)\\b');
const SUBJECT_AFTER = words(`\\b${DEATH_DAY_WORDS} (?:của )?(?<subject>.+?) ${TAIL}\\b`);
// Nói đảo: "bác Bình giỗ ngày nào", "ông nội tôi giỗ khi nào".
const SUBJECT_BEFORE = words(`^(?<subject>.+?) (?:giỗ|kỵ nhật|kị nhật) ${TAIL}$`);
const YEAR_TAIL = words(' (?:năm nay|năm tới|năm sau|sang năm)$');
// "giỗ cụ Thành ngày dương (lịch)", "theo lịch âm": nói về cách tính ngày, không thuộc tên người ("ông Dương" giữ nguyên).
const CALENDAR_TAIL = words(' (?:tính )?(?:(?:theo (?:ngày |lịch )?|ngày |lịch )(?:dương|âm)(?: lịch)?|(?:dương|âm) lịch)$');
const NOT_A_PERSON = words('^(?:sắp tới|tiếp theo|kế tiếp|gần nhất|này|tiếp)$');
const FOUNDER = words('^(?:cụ tổ|ông tổ|thủy tổ|cụ thủy tổ|ông bà tổ)$');
const CLAN_DAY = words('^(?:tổ|họ|dòng họ|tổ họ)$');
const OF_SELF = words(' (?:của )?{self}$');

const THIS_YEAR = words('\\bnăm nay\\b');
const NEXT_YEAR = words('\\b(?:năm sau|năm tới|sang năm)\\b');

// "Năm nay giỗ ông nội ngày nào?": giữ năm được hỏi, vì giỗ năm nay có thể đã qua (trước đây chỉ trả lần tới).
function parsePersonAnniversary(message) {
    const parsed = parseAnniversaryPerson(message);
    const year = parsed && ((THIS_YEAR.test(message) && 'this') || (NEXT_YEAR.test(message) && 'next'));
    return year ? { ...parsed, entities: { ...parsed.entities, year } } : parsed;
}

// "Ngày giỗ của X là ngày nào?", "Giỗ cụ tổ là ngày nào?", "Giỗ ông nội tôi vào ngày nào?"
function parseAnniversaryPerson(message) {
    const text = toNFC(stripQuestionNoise(message));
    if (!DEATH_DAY.test(text)) return null;
    const found = SUBJECT_AFTER.match(text) || SUBJECT_BEFORE.match(text);
    if (!found) return null;
    const subject = cutTail(cutTail(cutTail(found.groups.subject, YEAR_TAIL), CALENDAR_TAIL), YEAR_TAIL);
    // "Ngày giỗ sắp tới là khi nào" hỏi danh sách sự kiện, không hỏi một người.
    if (!subject || NOT_A_PERSON.test(subject)) return null;
    if (FOUNDER.test(subject)) {
        return { intent: 'person_anniversary', confidence: 0.88, entities: { source: 'clan' } };
    }
    // "Giỗ tổ" thường là ngày lễ chung của họ: tìm sự kiện trước, không có mới lấy ngày giỗ thủy tổ.
    if (CLAN_DAY.test(subject)) {
        return { intent: 'person_anniversary', confidence: 0.8, entities: { source: 'clan', preferEvent: 'giỗ tổ' } };
    }
    const { terms, rest } = splitKinshipTerms(cutTail(subject, OF_SELF));
    if (terms.length === 1 && !rest.length) {
        return { intent: 'person_anniversary', confidence: 0.86, entities: { source: 'kinship', kinshipTerm: terms[0].keys[0] } };
    }
    return { intent: 'person_anniversary', confidence: 0.84, entities: { source: 'named_person', targetName: makeNameAlternatives(subject) } };
}

const WINDOWS = [
    ['today', words('\\bhôm nay\\b')],
    ['tomorrow', words('\\bngày mai\\b')],
    ['next_week', words('\\b(?:tuần sau|tuần tới)\\b')],
    ['week', words('\\btuần này\\b')],
    ['next_month', words('\\b(?:tháng sau|tháng tới)\\b')],
    ['month', words('\\btháng này\\b')],
];

function detectEventWindow(text) {
    const hit = WINDOWS.find(([, when]) => when.test(text));
    return hit ? hit[0] : null;
}

// "lịch sử" là câu hỏi về dòng họ, không phải lịch sự kiện.
const CALENDAR = '\\blịch\\b(?! sử\\b)';
const ASKS_EVENT = words(`\\b(?:sự kiện|ngày giỗ|sắp tới|sắp có|sắp diễn ra|tổ chức)\\b|${CALENDAR}`);
const EVENT_SCOPE = words('\\b(?:dòng họ|họ tộc|gia phả|nhà thờ|từ đường|lễ|giỗ)\\b');
const EVENT_NOUN = words(`\\b(?:sự kiện|giỗ|ngày giỗ|kỵ nhật|kị nhật|sinh nhật|lễ hội|lễ)\\b|${CALENDAR}`);
const HAS_WHEN = words('\\b(?:sắp tới|sắp có|sắp diễn ra|sắp đến|hôm nay|ngày mai|tuần này|tuần sau|tuần tới|tháng này|tháng sau|tháng tới|gần đây|kế tiếp|tiếp theo)\\b');
const BIRTHDAY = words('\\bsinh nhật\\b');

function parseEventsUpcoming(message) {
    const text = stripQuestionNoise(message);
    if (!(ASKS_EVENT.test(text) && EVENT_SCOPE.test(text)) && !(EVENT_NOUN.test(text) && HAS_WHEN.test(text))) return null;

    const kind = DEATH_DAY.test(text)
        ? 'death_anniversary'
        : BIRTHDAY.test(text)
            ? 'birthday'
            : null;
    return {
        intent: 'events_upcoming',
        confidence: 0.84,
        entities: { window: detectEventWindow(text), kind },
    };
}

// Từ chỉ sự kiện của họ (nhiều chữ để không nhầm họ "Lê" với "lễ").
const EVENT_LOOKUP_WORDS = words('\\b(?:họp họ|họp chi|họp mặt|họp tộc|giỗ tổ|lễ hội|lễ giỗ|lễ mừng thọ|mừng thọ|tảo mộ|đại hội|khánh thành|trùng tu|sinh hoạt họ|tết họ|lễ tết|lễ cúng)\\b');
const ASKS_WHEN_WHERE = words('\\b(?:khi nào|bao giờ|ngày nào|lúc nào|vào ngày|diễn ra|ở đâu)\\b');
const TIME_WORDS = words(' (?:năm nay|năm sau|tháng này|sắp tới|lần tới)(?= |$)');
const HELD_TAIL = words(' (?:(?:sẽ|được) )?(?:tổ chức|diễn ra)\\b');
const ASK_TAIL = words(' (?:(?:là|vào) )?(?:khi nào|bao giờ|ngày nào|lúc nào|ở đâu)\\b');

function eventKeyword(message) {
    let text = toNFC(message);
    for (let found = TIME_WORDS.match(text); found; found = TIME_WORDS.match(text)) {
        text = `${text.slice(0, found.start)} ${text.slice(found.end)}`;
    }
    for (const tail of [HELD_TAIL, ASK_TAIL]) {
        const found = tail.match(text);
        if (found) text = text.slice(0, found.start);
    }
    return text.replace(/\s+/g, ' ').trim();
}

// "Họp họ năm nay tổ chức khi nào?", "Lễ mừng thọ ông Bình vào ngày nào?"
function parseEventLookup(message) {
    const text = stripQuestionNoise(message);
    if (!ASKS_WHEN_WHERE.test(text) || !EVENT_LOOKUP_WORDS.test(text)) return null;
    const keyword = eventKeyword(text);
    if (!keyword) return null;
    return { intent: 'event_lookup', confidence: 0.82, entities: { keyword } };
}

const MEMORIES = words('\\b(?:kỷ niệm|kỉ niệm|câu chuyện|chuyện xưa|hồi ức|gia truyền|kể chuyện)\\b');

function parseMemoriesStories(message) {
    if (!MEMORIES.test(stripQuestionNoise(message))) return null;
    return {
        intent: 'memories_stories',
        confidence: 0.82,
        entities: {},
    };
}

module.exports = {
    parsePersonAnniversary,
    parseEventsUpcoming,
    parseEventLookup,
    parseMemoriesStories,
};
