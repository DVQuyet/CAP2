const { pattern } = require('./text/pattern');
const { normalizeAccented, sentenceMode, matchLevel } = require('./text/vietnameseText');
const { plainTermToKey } = require('./kinshipTermService');

const CONTRAST = pattern('^không phải (?<old>.+?)(?:,? mà là|, là|,? ý (?:tôi|mình) là) (?<next>.+)$');
const WANT = pattern('^không,? (?:tôi|mình) (?:muốn )?hỏi (?<next>.+)$');
const REJECT = pattern('^không phải(?: .+)?$');
const INTENDED = pattern('^(?:(?:không|(?:tôi|mình) (?:chọn|nói|gõ) nhầm),? )?ý (?:tôi|mình) là (?<next>.+)$');

// Chỉ đưa vế khẳng định cho bộ chọn. Nếu chỉ phủ định thì giữ câu hỏi để người dùng chọn lại.
function correction(message) {
    const text = String(message || '').normalize('NFC').trim().replace(/[?.!]+$/, '').trim();
    const found = CONTRAST.match(text) || INTENDED.match(text) || WANT.match(text);
    if (found) return found.groups;
    return REJECT.match(text) ? { next: null } : null;
}

const RELATION = pattern('^{kin} (?:của )?(?<owner>.+?) (?:là ai|tên gì)[?.!]*$');
const NEW_RELATION = pattern('^{kin} của (?<owner>.+?)(?: là ai| tên gì)?$');
const PROFILE = pattern('^(?<owner>.+?) (?:sinh năm nào|sinh ngày nào|mất năm nào|bao nhiêu tuổi)[?.!]*$');
const KIN = pattern('^{kin}$');
const CHOICE = pattern('^(?:người|số|thứ|sinh) ');
const NAME = /^\p{L}+(?:\s+\p{L}+){0,5}$/u;

function agrees(old, value) {
    return !old || matchLevel(old, value) === 1 || (sentenceMode(old) === 'plain' && matchLevel(old, value) > 0);
}

// Chỉ thay đúng một thành phần của câu tra cứu đã nhận diện. Không phát lại lệnh lịch hay câu nhiều người.
function correctQuestion(message, memory) {
    return reviseLookup(correction(message), memory);
}

function reviseLookup(change, memory) {
    const question = memory?.lastQuestion;
    if (!change?.next || !question || !memory.lastFocusText) return null;
    const { old, next } = change;
    const previous = RELATION.match(question) || PROFILE.match(question);
    if (!previous || normalizeAccented(previous.groups.owner) !== normalizeAccented(memory.lastFocusText)) return null;
    const { kin, owner } = previous.groups;
    const subject = normalizeAccented(memory.lastSubject?.name) === normalizeAccented(owner) ? memory.lastSubject : null;
    // “Ý tôi là mẹ của X”: thay cả cụm, tránh ghép nhầm thành “cha của mẹ của X”.
    const replacement = NEW_RELATION.match(next);
    if (replacement) {
        if (!agrees(old, kin) && !agrees(old, owner)) return null;
        const name = replacement.groups.owner;
        if (!NAME.test(name)) return null;
        const sameOwner = normalizeAccented(name) === normalizeAccented(owner);
        return { message: replacement.groups.kin + ' của ' + name + ' là ai?', subject: sameOwner ? subject : null };
    }
    if (KIN.match(next)) {
        if (!kin || !agrees(old, kin)) return null;
        const term = sentenceMode(next) === 'plain' ? plainTermToKey(next.toLowerCase()) : next;
        if (!term) return null;
        return { message: term + ' của ' + question.slice(previous.spans.owner.start), subject };
    }
    if (CHOICE.match(next) || !NAME.test(next) || !agrees(old, owner)) return null;
    const { start, end } = previous.spans.owner;
    return { message: question.slice(0, start) + next + question.slice(end) };
}

// Đổi người khi đang hỏi lại: tên trong mô tả cha mẹ không phải tên trên nút chọn.
function correctPending(change, pending, options) {
    if (!change?.next || pending.pronoun || pending.kinOrder) return null;
    if (options.some((item) => agrees(change.next, item.label))) return null;
    return reviseLookup(change, { lastQuestion: pending.message, lastFocusText: pending.subject });
}

// Chỉ mở lại danh sách khi người dùng sửa lựa chọn ngay sau câu trả lời, không dùng cho số rời.
function retryChoice(message, memory) {
    const pending = memory?.lastLookupChoice;
    if (!pending || pending.message !== memory.lastQuestion) return null;
    const change = correction(message);
    if (!change || (change.next && !CHOICE.match(change.next) && !/^\d{1,4}$/.test(change.next))) return null;
    return pending;
}

module.exports = { correction, correctQuestion, correctPending, retryChoice };
