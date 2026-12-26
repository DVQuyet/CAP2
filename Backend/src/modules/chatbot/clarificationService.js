// Hỏi lại khi câu mơ hồ. Một dạng dữ liệu chung cho ba nguồn (tên trùng, từ mơ hồ, thứ bậc Nam/Bắc):
//   { kind, question, options: [{ id, label, hint }] }   label luôn có dấu
// và cách hiểu câu trả lời của người dùng (số thứ tự, chữ có dấu, năm sinh, hoặc bấm chip -> clarificationChoice).
// So khớp chữ bằng sameAt (text/vietnameseText: mức 1 đủ dấu, 2 sai thanh, 3 không dấu), không bỏ dấu trước khi so.
const { normalizeAccented, tokenize, sameAt, hasVietnameseMarks } = require('./text/vietnameseText');
const { pattern } = require('./text/pattern');
const { nearMatchAnswer } = require('./nearName');
const { pickByOrder } = require('./clarificationOrder');

const KINDS = ['ambiguous_person', 'ambiguous_term', 'ambiguous_birth_order'];
const FILLER = ['chọn', 'tôi', 'là', 'và', 'người', 'số', 'thứ', 'cái', 'bà', 'ông', 'cụ', 'anh', 'chị', 'em', 'cô', 'chú', 'bác', 'con', 'của', 'sinh', 'đời', 'năm'];
// Chỉ có một người gần giống tên đã gõ ("có phải bạn hỏi ...?"): "đúng", "phải rồi", "ừ" là nhận người đó.
const YES = pattern('^(?:dạ |vâng |ừ |ờ )?(?:đúng|phải|chính xác|vâng|ừ|ừm|ờ|dạ|ok|đúng vậy|đúng thế)(?: rồi| vậy| là người đó| người đó| ạ| nhé)*$');

function personName(person) {
    if (!person) return null;
    const display = String(person.display_name || person.name || '').trim();
    if (display) return display;
    const parts = [person.surname, person.middle_name, person.first_name].map((part) => String(part || '').trim()).filter(Boolean);
    return parts.join(' ') || `Thanh vien #${person.id}`;
}

function birthYear(person) {
    const raw = person?.birth_date || person?.birthDate || null;
    if (!raw) return null;
    const match = String(raw).match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
    return match ? Number(match[1]) : null;
}

function normalizeCandidates(candidates = []) {
    return candidates.map((person, index) => ({
        index: index + 1,
        id: person.id,
        name: personName(person),
        birthYear: birthYear(person),
        birth_date: person.birth_date || null,
        generation: person.generation || person.generation_level || null,
        raw: person,
    }));
}

function buildClarificationResponse({ candidates = [], reason = 'ambiguous', context = {} } = {}) {
    const normalizedCandidates = normalizeCandidates(candidates);
    const subject = context.subject || context.name || 'người này';
    const labels = normalizedCandidates.map((candidate) => {
        const meta = [
            candidate.birthYear ? String(candidate.birthYear) : null,
            candidate.generation ? `đời ${candidate.generation}` : null,
        ].filter(Boolean);
        return `${candidate.name}${meta.length ? ` (${meta.join(', ')})` : ''}`;
    });
    const lines = labels.map((label, index) => `${index + 1}. ${label}`);

    return {
        success: false,
        code: 'NEEDS_CLARIFICATION',
        needsClarification: true,
        reason,
        context,
        answer: nearMatchAnswer({ subject: context.subject || context.name, candidates: normalizedCandidates, labels }) || (normalizedCandidates.length
            ? `Tôi tìm thấy ${normalizedCandidates.length} người khớp với "${subject}":\n\n${lines.join('\n')}\n\nBạn muốn hỏi người nào?`
            : 'Tôi cần thêm thông tin để xác định đúng người bạn đang hỏi.'),
        candidates: normalizedCandidates.map(({ raw, ...candidate }) => candidate),
        pendingClarification: {
            reason,
            context,
            candidates: normalizedCandidates.map(({ raw, ...candidate }) => candidate),
            createdAt: new Date().toISOString(),
        },
    };
}

// Dạng chung: options chỉ có id, label, hint (phần chi tiết dùng để so khớp nằm ở `detail`, không gửi cho client).
function buildClarification({ kind, question, options = [] }) {
    return {
        kind: KINDS.includes(kind) ? kind : 'ambiguous_person',
        question: String(question || 'Bạn muốn hỏi ai?'),
        options: options.map(({ id, label, hint }) => ({ id, label: String(label || ''), hint: hint || null })),
    };
}

// Mức khớp (1 tốt nhất) của một chữ với tập chữ; 0 nếu không khớp.
function bestLevel(word, words) {
    if (words.includes(word)) return 1;
    const levels = words.map((other) => sameAt(word, other)).filter(Boolean);
    return levels.length ? Math.min(...levels) : 0;
}

// Giữ cụm xưng hô ("bà cô") và tên chính trùng từ đệm ("chọn Anh", "Đinh Văn Ánh").
function choiceTokens(text, list) {
    const words = tokenize(text).map((item) => item.lower).filter((token) => token.length > 1);
    const core = words.filter((token) => !FILLER.some((word) => sameAt(token, word)));
    if (!core.length) return words.slice(words.findIndex((token) => sameAt(token, 'chọn')) + 1);
    const last = words.at(-1);
    if (last && core.at(-1) !== last && list.some((item) => tokenize(item.label).at(-1)?.lower === last)) core.push(last);
    return core;
}

// Câu trả lời của người dùng -> một lựa chọn. status: 'chosen' | 'ambiguous' (nhiều lựa chọn khớp như nhau) | 'none'.
function chooseOption(message, options = []) {
    const list = options.filter((item) => item && item.id !== undefined);
    const text = normalizeAccented(message);
    if (!list.length || !text || text.split(' ').length > 10) return { status: 'none' };
    if (list.length === 1 && YES.match(text)) return { status: 'chosen', option: list[0], reason: 'confirmed' };
    const byOrder = pickByOrder(text, list);
    if (byOrder) return byOrder;

    const year = text.match(/(?<!\d)(1[5-9]\d{2}|20\d{2})(?!\d)/);
    if (year) {
        const byYear = list.filter((item) => `${item.hint || ''} ${item.detail || ''} ${item.label}`.includes(year[1]));
        if (byYear.length === 1) return { status: 'chosen', option: byYear[0], reason: 'selected_by_birth_year' };
        if (byYear.length > 1) return { status: 'ambiguous', options: byYear, reason: 'ambiguous_birth_year' };
    }

    const tokens = choiceTokens(text, list);
    if (!tokens.length) return { status: 'none' };
    const scored = list.map((item) => {
        const words = tokenize(`${item.label} ${item.detail || ''}`).map((word) => word.lower);
        const levels = tokens.map((token) => bestLevel(token, words));
        return { item, level: levels.every(Boolean) ? Math.max(...levels) : 0 };
    }).filter((entry) => entry.level);
    if (!scored.length) return { status: 'none' };
    const best = Math.min(...scored.map((entry) => entry.level));
    const tied = scored.filter((entry) => entry.level === best).map((entry) => entry.item);
    // "Dinh Van Hải": họ thiếu dấu làm điểm thấp như nhau. Ưu tiên tên khớp mọi dấu đã gõ.
    const marked = tokens.filter(hasVietnameseMarks);
    const exact = tied.length > 1 && marked.length ? tied.filter((item) => {
        const name = tokenize(item.label).map((word) => word.lower);
        return marked.every((token) => name.includes(token)) && tokens.every((token) => bestLevel(token, name));
    }) : [];
    const top = exact.length ? exact : tied;
    if (top.length === 1) return { status: 'chosen', option: top[0], reason: 'selected_by_name' };
    return { status: 'ambiguous', options: top, reason: 'ambiguous_name' };
}

// Tương thích bản cũ (candidates có index/name/birthYear). Trả personId của người được chọn.
function resolveClarificationSelection({ message, pendingClarification } = {}) {
    const candidates = pendingClarification?.candidates || [];
    if (!candidates.length) return { resolved: false, needsClarification: true, reason: 'missing_pending_clarification' };
    const options = candidates.map((item) => ({ id: item.id, label: item.name || '', hint: item.birthYear ? String(item.birthYear) : null, item }));
    const picked = chooseOption(message, options);
    if (picked.status === 'chosen') {
        return { resolved: true, candidate: picked.option.item, personId: picked.option.id, reason: picked.reason };
    }
    if (picked.status === 'ambiguous') {
        return { resolved: false, needsClarification: true, reason: picked.reason, candidates: picked.options.map((item) => item.item) };
    }
    return { resolved: false, needsClarification: true, reason: 'invalid_selection', candidates };
}

module.exports = {
    buildClarification,
    buildClarificationResponse,
    chooseOption,
    resolveClarificationSelection,
};
