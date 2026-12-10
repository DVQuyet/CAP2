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

const alternation = (topics) => [...new Set(topics)].sort((a, b) => b.length - a.length).join('|');

// Mỗi kiểu câu một mẫu gộp mọi tên gọi (câu không khớp chỉ tốn một lần so); khớp rồi mới tìm mục theo tên đã bắt.
function frameMatcher(frame) {
    const entries = ENTRIES.filter((entry) => frame === 'any' || entry.frames.includes(frame));
    const names = alternation(entries.flatMap((entry) => entry.topics));
    return { entries, topic: words(`^${LEAD}(?<name>${names})${KIN_FRAMES.has(frame) ? KIN_TRAIL : ''}${TRAIL}$`) };
}

const FRAME_MATCHERS = Object.fromEntries(['define', 'prepare', 'how', 'when', 'any'].map((frame) => [frame, frameMatcher(frame)]));
const NAME_MATCHERS = ENTRIES.map((entry) => ({ entry, name: words(`^(?:${alternation(entry.topics)})$`) }));
const QUESTION_MATCHERS = ENTRIES.filter((entry) => entry.questions).map((entry) => ({ entry, questions: entry.questions.map((source) => words(source)) }));

// frame: 'define' | 'prepare' | 'how' | 'when' | 'any'. Trả mảng mục (0 hoặc 1 phần tử).
function findEntries(topic, frame) {
    const text = String(topic || '').trim();
    const matcher = FRAME_MATCHERS[frame];
    const found = text && matcher ? matcher.topic.match(text) : null;
    if (!found) return [];
    const hit = NAME_MATCHERS.find(({ entry, name }) => matcher.entries.includes(entry) && name.test(found.groups.name));
    return hit ? [hit.entry] : [];
}

// Câu trọn vẹn riêng của một mục ("Họ hàng mấy đời thì được lấy nhau?").
// Mẫu câu riêng hiện chỉ có ở mục để tang và mục kết hôn trong họ: câu không có các chữ này thì khỏi so.
const QUESTION_GATE = words('\\b(?:đời|tang|trở)\\b');

function findByQuestion(text) {
    if (!QUESTION_GATE.test(text)) return [];
    const found = QUESTION_MATCHERS.find(({ questions }) => questions.some((question) => question.test(text)));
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
