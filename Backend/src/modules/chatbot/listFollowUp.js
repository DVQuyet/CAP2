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
// "Trong số đó ai còn sống?", "Ai đã mất trong số đó?", "Những ai đã mất?" sau một danh sách người: lọc đúng danh sách đã nhớ.
const STATUS = '(?<status>còn sống|đang sống|còn tại thế|đã mất|đã khuất|đã qua đời)';
const SCOPE = 'trong (?:số )?(?:đó|này|họ|những người (?:đó|này|ấy))';
const WHO = '(?:có )?(?:những )?(?:ai|người nào|đứa nào)';
const STATUS_HEAD = pattern(`^${LINK}${SCOPE},? (?:thì )?${WHO} ${STATUS}\\s*[?.!]*$`);
const STATUS_TAIL = pattern(`^${LINK}${WHO} ${STATUS} ${SCOPE}\\s*[?.!]*$`);
const STATUS_BARE = pattern(`^${WHO} ${STATUS}\\s*[?.!]*$`);
const DECEASED = pattern('^(?:đã mất|đã khuất|đã qua đời)$');
const LIST_STATUS_INTENT = 'list_status_filter';
const MAX_REMEMBERED = 10; // bộ nhớ hội thoại giữ tối đa 10 người của một câu trả lời (chatbotTurnResponse.js)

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

// Câu không nói "trong số đó" ("Những ai đã mất?") chỉ tính là hỏi tiếp khi lượt ngay trước vừa kể chính danh sách này
// (hoặc vừa lọc nó) và danh sách chưa bị cắt; còn lại để luồng thường trả lời cho cả gia phả.
function justListed(memory, list) {
    const ids = new Set(list.map((person) => Number(person.id)));
    const last = memory.lastAnswerPeople || [];
    const previous = memory.lastQuestion || '';
    if (list.length >= MAX_REMEMBERED || !last.every((person) => ids.has(Number(person.id)))) return false;
    return last.length >= 2 || Boolean(STATUS_HEAD.match(previous) || STATUS_TAIL.match(previous));
}

// Trả { status: 'living' | 'deceased', people, scoped } hoặc null. Hàm thuần.
function listStatusQuestion(message, memory) {
    const list = memory?.lastList?.people || [];
    if (list.length < 2) return null;
    const text = String(message || '').normalize('NFC').trim();
    const scoped = STATUS_HEAD.match(text) || STATUS_TAIL.match(text);
    const found = scoped || (justListed(memory, list) ? STATUS_BARE.match(text) : null);
    if (!found) return null;
    return { status: DECEASED.match(found.groups.status) ? 'deceased' : 'living', people: list, scoped: Boolean(scoped) };
}

// Cùng quy tắc với livingState ở dataIntents/personText.js: is_living để trống là chưa rõ, KHÔNG coi là đã mất.
function stateOf(person) {
    if (person.is_living === null || person.is_living === undefined) return 'unknown';
    return Number(person.is_living) === 1 ? 'living' : 'deceased';
}

// Câu trả lời cho listStatusQuestion. lookup(id): hồ sơ người mà người hỏi đang được thấy (đồ thị đã lọc quyền). Hàm thuần.
function describeListStatus(question, lookup) {
    const groups = { living: [], deceased: [], unknown: [] };
    for (const item of question.people) {
        const person = lookup(item.id);
        if (person) groups[stateOf(person)].push({ id: Number(item.id), name: item.name || person.display_name });
    }
    const total = groups.living.length + groups.deceased.length + groups.unknown.length;
    const matched = groups[question.status];
    if (!total || (!question.scoped && !matched.length)) return null;
    const word = question.status === 'deceased' ? 'đã mất' : 'còn sống';
    const scope = question.people.length >= MAX_REMEMBERED ? `${total} người đầu của danh sách vừa kể` : `${total} người vừa kể`;
    const names = (people) => people.map((person) => person.name).join(', ');
    let main = `trong ${scope} có ${matched.length} người ${word}: ${names(matched)}`;
    if (!matched.length) main = `trong ${scope}, gia phả chưa ghi ai ${word}`;
    else if (matched.length === total) main = `cả ${scope} đều ${word}: ${names(matched)}`;
    const unknown = groups.unknown.length ? ` Chưa rõ còn sống hay đã mất: ${names(groups.unknown)}.` : '';
    return { success: true, intent: LIST_STATUS_INTENT, answer: `Theo dữ liệu gia phả hiện tại, ${main}.${unknown}`, confidence: 0.9, people: matched };
}

// Dùng trong luồng hỏi đáp: null khi câu không phải câu lọc danh sách vừa kể.
async function answerListStatus(message, memory, clanId) {
    const question = listStatusQuestion(message, memory);
    if (!question) return null;
    const graph = await require('./relationshipEngine').loadClanGraph(clanId).catch(() => null);
    return graph ? describeListStatus(question, (id) => graph.people.get(Number(id)) || null) : null;
}

// Danh sách để lượt sau hỏi tiếp; câu trả lời một người, và câu lọc còn sống / đã mất, giữ nguyên danh sách cũ.
function listToRemember(intent, entities, people) {
    if (people.length < 2 || intent === LIST_STATUS_INTENT) return {};
    return { lastList: { people, byBirth: intent === 'list_children' && !entities?.order } };
}

module.exports = { listFollowUp, listToRemember, listStatusQuestion, describeListStatus, answerListStatus, LIST_STATUS_INTENT };
