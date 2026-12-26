// So tên người theo dấu. Khi người hỏi gõ có dấu, "Hòa" phải thắng "Hoa" và "Hóa"; khi cả câu không dấu
// thì ba tên đó ngang nhau và nơi gọi phải hỏi lại.
const { AsyncLocalStorage } = require('async_hooks');
const { hasVietnameseMarks, tokenize, stripTone, stripAll } = require('./vietnameseText');
const { repairAccents } = require('./repair');

// Câu đang được trả lời có dấu hay không. Đặt một lần cho cả lượt hỏi (runWithQuestion).
const questionContext = new AsyncLocalStorage();

function runWithQuestion(message, fn) {
    return questionContext.run({ accented: hasVietnameseMarks(message), message: String(message || '') }, fn);
}

// Các parser ý định cũ cắt cụm từ trên câu đã bỏ dấu ("ba toi" từ câu "Chồng của bà tôi là ai?").
// Tìm lại đúng cụm đó trong câu người dùng gõ để trả về chữ có dấu ("bà tôi"). Không tìm thấy, hoặc cụm xuất hiện
// nhiều lần với dấu khác nhau, thì giữ nguyên.
function restoreAccents(fragment) {
    const store = questionContext.getStore();
    const wanted = tokenize(fragment);
    if (!store?.accented || !wanted.length || wanted.some((token) => token.hasMark)) return fragment;
    const typed = tokenize(repairAccents(store.message).text);
    const found = new Set();
    for (let start = 0; start + wanted.length <= typed.length; start += 1) {
        const run = typed.slice(start, start + wanted.length);
        if (run.every((token, index) => token.plain === wanted[index].plain)) found.add(run.map((token) => token.lower).join(' '));
    }
    return found.size === 1 ? [...found][0] : fragment;
}

// Tên trong câu có được coi là "gõ có dấu" không. Ngoài một lượt hỏi (test, công cụ) thì xét theo chính tên đó.
function typedWithAccents(queryName) {
    const store = questionContext.getStore();
    return store ? store.accented : hasVietnameseMarks(queryName);
}

// Mức khớp dấu của tên đã gõ với tên trong gia phả, xét trên những chữ trùng nhau khi bỏ dấu:
//   1 = mọi chữ trùng cả dấu; 2 = có chữ chỉ khác thanh; 3 = có chữ khác cả dấu mũ/móc (Hưng - Hùng).
// complete = mọi chữ đã gõ đều có trong tên. Trả null nếu không chữ nào trùng.
function accentLevel(queryName, candidateNames = []) {
    const queryTokens = tokenize(queryName);
    const nameTokens = candidateNames.flatMap((name) => tokenize(name));
    let level = 0;
    let matched = 0;
    queryTokens.forEach((token) => {
        const same = nameTokens.filter((item) => item.plain === token.plain);
        if (!same.length) return;
        matched += 1;
        const best = same.some((item) => item.lower === token.lower) ? 1
            : same.some((item) => stripTone(item.lower) === token.noTone) ? 2 : 3;
        level = Math.max(level, best);
    });
    return matched ? { level, complete: matched === queryTokens.length } : null;
}

const LEVEL_FACTOR = { 1: 1, 2: 0.93, 3: 0.75 };
// Trùng trọn tên đã gõ, đúng từng dấu: xếp trên mọi kiểu khớp gần đúng (ngưỡng "chắc chắn" của resolvePerson là 0,98).
const EXACT_ACCENT_SCORE = 0.985;

// Chỉnh điểm so tên (tính trên chữ không dấu) theo dấu. Câu không dấu: giữ nguyên điểm.
function applyAccentScore(baseScore, queryName, candidateNames) {
    if (!baseScore || !typedWithAccents(queryName)) return baseScore;
    const match = accentLevel(queryName, candidateNames);
    if (!match) return baseScore;
    if (match.level === 1) return match.complete && baseScore >= 0.86 ? Math.max(baseScore, EXACT_ACCENT_SCORE) : baseScore;
    return baseScore * LEVEL_FACTOR[match.level];
}

const TITLES = new Set(['ông', 'bà', 'anh', 'chị', 'em', 'cô', 'chú', 'bác', 'cậu', 'dì', 'mợ', 'thím', 'dượng', 'cháu', 'cụ', 'cố', 'o', 'bá']);

// Tên đã gõ có đúng là tên này không (khác với "gần giống"): mọi chữ đã gõ phải có trong tên.
//   - Câu không dấu, hoặc tên gõ trọn từ ba chữ mà không có dấu nào ("Dinh Van Hung"): so không dấu.
//   - Câu có dấu: tên chính (chữ cuối) đúng từng dấu; họ và đệm được sai thanh hoặc thiếu dấu ("Đổ Thị Hoa", "Dinh Văn Hòa").
// "Đỗ Thị Hóa" không phải Ngô Thị Hoa: khác họ, khác dấu ở tên chính.
function fitsTypedName(queryName, candidateNames = []) {
    const typed = tokenize(queryName);
    const title = typed.length > 1 && [...TITLES].some((word) => (typed[0].hasMark ? word === typed[0].lower : stripAll(word) === typed[0].lower));
    const plain = !typedWithAccents(queryName) || (typed.length > 2 && !typed.some((token) => token.hasMark));
    const same = (token, own, isMain) => own.some((item) => {
        if (plain) return item.plain === token.plain;
        if (isMain || item.lower === token.lower) return item.lower === token.lower;
        return stripTone(item.lower) === token.noTone || (!token.hasMark && item.plain === token.plain);
    });
    const fits = (tokens, own) => tokens.length > 0 && tokens.every((token, index) => same(token, own, index === tokens.length - 1));
    return candidateNames.filter(Boolean).some((name) => {
        const own = tokenize(name);
        return fits(typed, own) || (title && fits(typed.slice(1), own));
    });
}

module.exports = { runWithQuestion, typedWithAccents, restoreAccents, accentLevel, applyAccentScore, fitsTypedName };
