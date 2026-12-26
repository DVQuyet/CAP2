// Câu nối tiếp chỉ vào danh sách vừa trả lời: sau "Ông ấy có mấy người con?" (Nghĩa, Nhung) hỏi "Người con cả sinh năm nào?",
// "Thế người thứ hai thì sao?". Hàm thuần: thay cụm chỉ thứ tự bằng tên người trong danh sách.
//   - "người thứ N", "người đầu tiên", "người cuối cùng": theo thứ tự đã đọc ra;
//   - "người con cả", "đứa út": chỉ khi danh sách là con của một người, đã xếp theo thứ tự sinh.
// "anh hai", "chú ba" (không có chữ "thứ") là cách gọi họ hàng nên không nhận ở đây.
const { pattern } = require('./text/pattern');

const LINK = '(?:(?:thế còn|vậy còn|thế|vậy|còn) )?';
const NTH = pattern(`^${LINK}(?:người|đứa|anh|chị|ông|bà|vị)(?: con)? thứ (?<nth>nhất|hai|ba|tư|bốn|năm|sáu|bảy|tám|chín|mười|\\d{1,2})(?<rest> .+?)?\\s*[?.!]*$`);
const EDGE = pattern(`^${LINK}(?:người|đứa|vị) (?<edge>đầu tiên|đầu|cuối cùng|cuối)(?<rest> .+?)?\\s*[?.!]*$`);
const BIRTH_ORDER = pattern(`^${LINK}(?:người|đứa)(?: con)? (?<edge>cả|lớn nhất|lớn|đầu lòng|út|nhỏ nhất|bé nhất)(?<rest> .+?)?\\s*[?.!]*$`);
// "Ai là con nuôi trong số đó?" sau câu hỏi con của một người: con nuôi của chính người đó.
const AMONG = pattern('^(?:trong số (?:đó|này|họ),? )?(?:ai|đứa nào|người nào) là (?<kind>con (?:nuôi|trai|gái|cả|trưởng|út|riêng|ruột))(?<tail> trong (?:số )?(?:đó|này|họ))?\\s*[?.!]*$');
const LAST = pattern('^(?:cuối cùng|cuối|út|nhỏ nhất|bé nhất)$');
const SAME_QUESTION = pattern('^ (?:thì sao|thì thế nào|sao|thế nào)$');
const NUMBERS = ['nhất', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'].map((word) => pattern(`^${word}$`));
const FOUR = pattern('^bốn$');

function numberOf(word) {
    if (/^\d+$/.test(word)) return Number(word);
    return FOUR.match(word) ? 4 : NUMBERS.findIndex((form) => form.match(word)) + 1;
}

const swap = (text, from, to) => {
    const at = from ? text.toLocaleLowerCase('vi').indexOf(from.toLocaleLowerCase('vi')) : -1;
    return at < 0 ? null : `${text.slice(0, at)}${to}${text.slice(at + from.length)}`;
};

// Trả { message, subject } hoặc null. memory.lastList: { people: [{ id, name }], byBirth }.
function listFollowUp(message, memory) {
    const list = memory?.lastList?.people || [];
    if (list.length < 2) return null;
    const among = memory.lastList.byBirth && memory.lastFocusText && AMONG.match(message);
    if (among && (among.groups.tail || message.trim().split(/\s+/).length > 5)) return { message: `${among.groups.kind} của ${memory.lastFocusText} là ai?` };
    const nth = NTH.match(message);
    const edge = nth ? null : EDGE.match(message) || (memory.lastList.byBirth && BIRTH_ORDER.match(message));
    const found = nth || edge;
    if (!found) return null;
    const index = nth ? numberOf(nth.groups.nth) - 1 : LAST.match(edge.groups.edge) ? list.length - 1 : 0;
    const subject = list[index];
    if (!subject?.name) return null;
    const rest = found.groups.rest || '';
    const again = rest && SAME_QUESTION.match(rest) ? swap(memory.lastQuestion || '', memory.lastFocusText, subject.name) : null;
    return { message: again || `${subject.name}${!rest || SAME_QUESTION.match(rest) ? ' là ai' : rest}`, subject };
}

// Danh sách để lượt sau hỏi tiếp; câu trả lời một người giữ nguyên danh sách cũ.
function listToRemember(intent, entities, people) {
    if (people.length < 2) return {};
    return { lastList: { people, byBirth: intent === 'list_children' && !entities?.order } };
}

module.exports = { listFollowUp, listToRemember };
