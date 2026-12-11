// "X tuổi con gì?", "Bố tôi cầm tinh con gì?": hỏi tuổi âm (can chi) của một người. Đọc chữ có dấu.
const { stripQuestionNoise, makeNameAlternatives } = require('./shared');
const { words, isSelf } = require('./accentMatch');

const ENDING = '(?: vậy| nhỉ| thế| ạ| hả)?$';
const ANIMAL = words(`^(?<a>.+?)(?: là| thì| sinh)? (?:tuổi|cầm tinh) (?:con )?(?:gì|giống gì|con nào)${ENDING}`);
const BIRTH_YEAR = words(`^(?<a>.+?)(?: thì)? sinh(?: vào)?(?: năm)? (?:con gì|năm con gì)${ENDING}`);
// Không phải tên người: "ai tuổi con gì", "năm nay là tuổi con gì", "sinh năm 1990 tuổi gì", "xông đất tuổi gì".
const NOT_PERSON = words('\\bai\\b|\\bnăm (?:nay|sau|ngoái|tới)\\b|\\bxông\\b|\\bhợp\\b|\\bkỵ\\b|\\bkiêng\\b');

function parseZodiac(message) {
    const text = stripQuestionNoise(message);
    const found = ANIMAL.match(text) || BIRTH_YEAR.match(text);
    const name = found && found.groups.a.trim();
    if (!name || /\d/.test(name) || NOT_PERSON.test(name)) return null;
    const person = isSelf(name) ? { self: true, names: [] } : { self: false, names: makeNameAlternatives(name) };
    return { intent: 'zodiac', confidence: 0.86, graphOnly: true, entities: { person } };
}

module.exports = { parseZodiac };
