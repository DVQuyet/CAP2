// Kho kiến thức phong tục (mục C nhóm 1 của kế hoạch): tra mục theo chủ đề và kiểu câu hỏi, dựng câu trả lời. Hàm thuần.
// So khớp chữ có dấu qua intents/accentMatch (câu không dấu khớp mức 3); không bỏ dấu trước khi so.
//
//   findEntries('giỗ đầu', 'define')         -> [mục giỗ đầu]
//   findEntries('giỗ ông nội', 'prepare')    -> [mục chuẩn bị cúng giỗ] (cho phép đuôi "ông nội", "bố mẹ"...)
//   formatAnswer([mục])                      -> câu trả lời, luôn kèm ghi chú phong tục khác nhau theo vùng
const { words } = require('../intents/accentMatch');
const { RITES } = require('./knowledgeRites');
const { LINEAGE, CALL_TERMS } = require('./knowledgeKin');

const ENTRIES = [...RITES, ...LINEAGE, ...CALL_TERMS];
const BY_ID = Object.fromEntries(ENTRIES.map((entry) => [entry.id, entry]));

// Chữ đệm đứng trước tên chủ đề ("lễ giỗ đầu", "tục tảo mộ", "cách gọi chị em dâu").
const LEAD = '(?:(?:lễ|ngày|việc|tục|phong tục|tục lệ|người|cái|chữ|từ|khái niệm|cụm từ|các|những|quan hệ|cách gọi|vai|mối quan hệ) )*';
// Đuôi chung chung, không chỉ một người cụ thể ("trưởng họ trong dòng họ", "giỗ đầu theo phong tục Việt Nam").
const TRAIL = '(?: (?:trong|của|ở|theo) (?:gia đình|dòng họ|gia phả|họ|người việt(?: nam)?|việt nam|phong tục(?: việt nam)?))?';
// Chuẩn bị/cách làm giỗ cho một bậc ("giỗ ông nội cần chuẩn bị gì"): nội dung chuẩn bị không phụ thuộc người.
const KIN_TRAIL = '(?: (?:cho )?(?:ông bà|tổ tiên|ông nội|bà nội|ông ngoại|bà ngoại|cha mẹ|bố mẹ|ông|bà|cụ|cha|mẹ|bố))?';
const KIN_FRAMES = new Set(['prepare', 'how']);

const DEFAULT_NOTE = 'Phong tục mỗi vùng miền, mỗi dòng họ và gia đình có thể khác; nên hỏi thêm các bậc cao niên trong họ.';

function topicSource(entry, withKin) {
    const names = [...entry.topics].sort((a, b) => b.length - a.length).join('|');
    return `^${LEAD}(?:${names})${withKin ? KIN_TRAIL : ''}${TRAIL}$`;
}

const MATCHERS = ENTRIES.map((entry) => ({
    entry,
    plain: words(topicSource(entry, false)),
    kin: words(topicSource(entry, true)),
    questions: (entry.questions || []).map((source) => words(source)),
}));

// frame: 'define' | 'prepare' | 'how' | 'when' | 'any'. Trả mảng mục (0 hoặc 1 phần tử).
function findEntries(topic, frame) {
    const text = String(topic || '').trim();
    if (!text) return [];
    for (const { entry, plain, kin } of MATCHERS) {
        if (frame !== 'any' && !entry.frames.includes(frame)) continue;
        const matcher = KIN_FRAMES.has(frame) ? kin : plain;
        if (matcher.test(text)) return [entry];
    }
    return [];
}

// Câu trọn vẹn riêng của một mục ("Họ hàng mấy đời thì được lấy nhau?").
function findByQuestion(text) {
    const found = MATCHERS.find(({ questions }) => questions.some((question) => question.test(text)));
    return found ? [found.entry] : [];
}

const entryById = (id) => (Object.prototype.hasOwnProperty.call(BY_ID, id) ? BY_ID[id] : null);

// Một mục: câu trả lời + "Lưu ý". Nhiều mục (câu "X và Y khác nhau thế nào"): ghép theo tiêu đề, ghi chú gộp ở cuối.
function formatAnswer(entries) {
    const list = entries.filter(Boolean);
    if (!list.length) return '';
    if (list.length === 1) return `${list[0].answer}\n\nLưu ý: ${list[0].note || DEFAULT_NOTE}`;
    const body = list.map((entry) => `• ${entry.title}: ${entry.answer}`).join('\n\n');
    const notes = list.map((entry) => entry.note).filter(Boolean).join(' ');
    return `${body}\n\nLưu ý: ${notes || DEFAULT_NOTE}`;
}

module.exports = { ENTRIES, DEFAULT_NOTE, findEntries, findByQuestion, entryById, formatAnswer };
