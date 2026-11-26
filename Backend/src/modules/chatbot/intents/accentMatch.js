// Khớp mẫu câu có dấu cho parser ý định (bước L8). Hàm thuần.
//
//   const where = words('\\b(?:nhà thờ|từ đường)\\b');
//   where.test('Nhà thờ họ ở đâu')   -> mức 1
//   where.test('nha tho ho o dau')   -> mức 3 (câu không dấu)
//   where.test('nha thờ họ ở đâu')   -> mức "trộn": chữ "nha" gõ thiếu dấu trong câu có dấu
//
// Ngoài ba mức của text/pattern.js còn một mức cho câu trộn (quy tắc ở KE_HOACH_TONG_THE.md, mục L0):
//   - từ mang dấu phải khớp ở mức 1 hoặc 2 (bỏ qua loại thanh, không bỏ qua việc có thanh);
//   - từ không dấu là từ hợp lệ ở dạng không dấu ("ba", "nam", "anh", "con") được hiểu đúng như chữ đã gõ;
//   - từ không dấu còn lại ("noi", "nha", "co") mới mở mức 3 cho riêng từ đó, độ tin cậy hạ xuống.
// Cách làm: mỗi từ không dấu thuộc loại cuối được viết lại bằng chữ toàn khổ (ｎｏｉ), mẫu chấp nhận dạng toàn khổ
// của dạng không dấu ở từng từ. Mỗi ký tự đổi thành đúng một ký tự nên vị trí khớp dùng lại được trên câu gốc.
const { pattern } = require('../text/pattern');
const { toNFC, stripTone, stripAll, sentenceMode } = require('../text/vietnameseText');
const lexicon = require('../text/lexicon');

// Cùng cách tách mảnh với text/pattern.js, chạy lại trên mẫu đã dịch ở mức 1.
const PIECE = /\\[pP]\{[^}]*\}|\\k<[^>]*>|\\.|\(\?<?[=!]|\(\?<[^>]*>|\{\d+(?:,\d*)?\}|[\p{L}\p{M}]+|[\s\S]/gu;
const WORD_IN_TEXT = /[\p{L}\p{M}]+/gu;
const MIXED_CONFIDENCE = 0.85;

const hasTone = (word) => /[̣̀́̃̉]/.test(word.normalize('NFD'));
const toneBlind = (word) => (hasTone(word) ? stripTone(word).toUpperCase() : word);
const wide = (word) => word.replace(/[a-z]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) + 0xFEE0));
const literalPlain = (word) => lexicon.isKnownWord(word) || lexicon.isKeepPlainWord(word);

function mixedWord(word) {
    const blind = toneBlind(word);
    const loose = wide(stripAll(word));
    return blind === loose ? blind : `(?:${blind}|${loose})`;
}

function compileMixed(exact) {
    let inClass = false;
    const body = exact.source.replace(PIECE, (piece) => {
        if (piece === '[' && !inClass) inClass = true;
        else if (piece === ']' && inClass) inClass = false;
        if (inClass || piece[0] === '\\' || piece.startsWith('(?') || piece[0] === '{') return piece;
        return /^[\p{L}\p{M}]/u.test(piece) ? mixedWord(piece) : piece;
    });
    return new RegExp(body, 'du');
}

function mixedView(lower) {
    return lower.replace(WORD_IN_TEXT, (word) => {
        if (word !== stripAll(word)) return toneBlind(word);
        return literalPlain(word) ? word : wide(word);
    });
}

function spansOf(found, original) {
    const groups = {};
    const spans = {};
    Object.entries(found.indices.groups || {}).forEach(([name, span]) => {
        if (!span) return;
        groups[name] = original.slice(span[0], span[1]);
        spans[name] = { start: span[0], end: span[1] };
    });
    return { groups, spans, start: found.indices[0][0], end: found.indices[0][1] };
}

// Trả { groups, spans, start, end, level, confidence, plainMatch, mixed } hoặc null.
// groups/spans tính trên toNFC(text): parser cắt tên người trên câu gốc, không trên chuỗi đã bỏ dấu.
function words(source) {
    const compiled = pattern(source);
    const mixed = compileMixed(compiled.exact);

    function match(text) {
        const found = compiled.match(text);
        if (found) return { ...found, mixed: false };
        const original = toNFC(text);
        const lower = original.toLowerCase();
        if (lower.length !== original.length || sentenceMode(lower) !== 'accented') return null;
        const view = mixedView(lower);
        if (view.length !== lower.length) return null;
        const hit = mixed.exec(view);
        if (!hit) return null;
        return { ...spansOf(hit, original), level: 3, confidence: MIXED_CONFIDENCE, plainMatch: false, mixed: true };
    }

    return { match, test: (text) => Boolean(match(text)) };
}

// Cắt bỏ từ chỗ mẫu khớp tới hết chuỗi (mẫu thường kết thúc bằng $); không khớp thì giữ nguyên.
function cutTail(text, tail) {
    const found = tail.match(text);
    return found ? toNFC(text).slice(0, found.start).trim() : text;
}

// Cắt bỏ phần đầu chuỗi khớp mẫu (mẫu bắt đầu bằng ^); không khớp thì giữ nguyên.
function cutHead(text, head) {
    const found = head.match(text);
    return found ? toNFC(text).slice(found.end).trim() : text;
}

// Thay mọi chỗ khớp mẫu bằng một dấu cách.
function removeAll(text, part) {
    let result = toNFC(text);
    for (let found = part.match(result); found && found.end > found.start; found = part.match(result)) {
        result = `${result.slice(0, found.start)} ${result.slice(found.end)}`;
    }
    return result.replace(/\s+/g, ' ').trim();
}

// Chuỗi chỉ là từ tự xưng ("tôi", "mình", "tui", "tớ"; không dấu cũng nhận).
const SELF_ONLY = words('^{self}$');
const isSelf = (text) => SELF_ONLY.test(String(text || '').trim());

module.exports = { words, cutTail, cutHead, removeAll, isSelf };
