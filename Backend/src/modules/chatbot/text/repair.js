const { toNFC, tokenize } = require('./vietnameseText');
const lexicon = require('./lexicon');
const { repairAccents } = require('./lexicon/repairAccents');
const { ABBREVIATIONS, INITIALS, FINALS } = require('./lexicon/typos');
const { words, encoded, substitutions } = require('./lexicon/typoCandidates');

const decodeKeyboard = word => [...(encoded.get(word) || [])];
const repairInitial = word => substitutions(word, INITIALS, true);
const repairFinal = word => substitutions(word, FINALS, false);

function splitJoined(word) {
    const matches = [];
    for (let i = 1; i < word.length; i++) {
        const left = word.slice(0, i), right = word.slice(i);
        if (words.has(left) && words.has(right)) matches.push(left + ' ' + right);
    }
    return matches;
}

// Chữ gõ kiểu Telex chưa được bộ gõ đổi (aa, ee, oo, dd) không có trong chính tả tiếng Việt.
const DOUBLED = /aa|ee|oo|dd/;
// Giới hạn vào vị trí từ hỏi/xưng hô, giữ nguyên chữ viết hoa và phần tìm theo tên.
function eligible(tokens, i) {
    const token = tokens[i], prev = tokens[i - 1], next = tokens[i + 1];
    if (token.text !== token.lower || token.lower.length > 24) return false;
    if (prev && (prev.capitalised || /^(?:văn|van|thị|thi|tên|tìm|tim)$/.test(prev.lower))) return false;
    if (words.has(token.lower) || lexicon.isKeepWord(token.lower) || lexicon.isKeepPlainWord(token.lower)) return false;
    if (!token.hasMark && !encoded.has(token.lower) && lexicon.knownWithSamePlain(token.lower).length) return false;
    if (DOUBLED.test(token.lower) && encoded.has(token.lower)) return true; // "tooi", "ddaau": không thể là từ thường
    if (prev?.lower === 'người' && next?.lower === 'sống') return true;
    return (encoded.has(prev?.lower) && encoded.has(token.lower)) || (!prev && !next?.capitalised) || /^(?:tôi|toi|của|cua|mình|là|la)$/.test(next?.lower)
        || /^(?:ông|bà|họ|ngày|năm|mấy|bao|còn|có)$/.test(prev?.lower);
}

function repairTypos(value) {
    const text = toNFC(value), tokens = tokenize(text), repairs = [];
    let out = '', end = 0;
    for (const [i, token] of tokens.entries()) {
        const gap = text.slice(end, token.start);
        if (/^\s{2,}$/u.test(gap) && i && words.has(tokens[i - 1].text) && words.has(token.text)) {
            out += ' ';
            repairs.push({ from: gap, to: ' ' });
        } else out += gap;
        let fixed = token.text;
        if (eligible(tokens, i)) {
            const word = token.lower;
            const candidates = new Set([...decodeKeyboard(word), ...repairInitial(word), ...repairFinal(word), ...splitJoined(word)]);
            if (candidates.size === 1) [fixed] = candidates;
        }
        if (fixed !== token.text) repairs.push({ from: token.text, to: fixed });
        out += fixed;
        end = token.end;
    }
    const accents = repairAccents(out + text.slice(end));
    return { text: accents.text, repairs: repairs.concat(accents.repairs) };
}

function repairAbbreviations(text, plain, repairs, allow) {
    for (const [pattern, accented, unaccented, guard] of ABBREVIATIONS) {
        text = text.replace(pattern, (...args) => {
            const [matched] = args;
            if (!allow(guard, args, plain)) return matched;
            const template = plain && unaccented ? unaccented : accented;
            const replacement = template.replace(/\$(\d)/g, (_, index) => args[Number(index)] || '');
            if (matched !== replacement) repairs.push({ from: matched, to: replacement });
            return replacement;
        });
    }
    return text;
}

module.exports = { repairAbbreviations, repairAccents, repairTypos, decodeKeyboard, repairInitial, repairFinal, splitJoined };
