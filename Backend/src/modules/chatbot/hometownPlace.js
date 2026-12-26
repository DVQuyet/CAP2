// Đọc tên tỉnh, thành trong ô "Quê quán" (chữ tự do, tỉnh ở phần cuối sau dấu phẩy) và trong câu hỏi, biết tên cũ
// trước sáp nhập 2025 (shared/data/vnProvinces.js). So đúng dấu trước, rồi sai thanh, rồi không dấu. Hàm thuần, không đọc DB.
const { PROVINCES, HISTORICAL_PROVINCES } = require('../../shared/data/vnProvinces');
const { normalizeAccented, stripTone, stripAll, sentenceMode, matchLevel } = require('./text/vietnameseText');

const unitLabel = (province) => `${province.city ? 'Thành phố' : 'Tỉnh'} ${province.name}`;

// { name, now, unit, renamed }: tên ghi trong gia phả, tên đơn vị hiện nay và cách gọi đầy đủ của đơn vị đó.
const ENTRIES = PROVINCES.flatMap((province) => [province.name, ...province.mergedFrom]
    .map((name) => ({ name, now: province.name, unit: unitLabel(province), renamed: false })))
    .concat(HISTORICAL_PROVINCES.map((item) => ({
        name: item.name, now: item.into, unit: unitLabel(PROVINCES.find((province) => province.name === item.into)), renamed: Boolean(item.renamed),
    })));

// Cách viết khác hay gặp của cùng một tỉnh, thành.
const ALIASES = [
    ['Hồ Chí Minh', ['Sài Gòn', 'HCM', 'TPHCM', 'TP HCM']],
    ['Bà Rịa - Vũng Tàu', ['Vũng Tàu']],
    ['Đắk Lắk', ['Đắc Lắc', 'Đăk Lăk', 'Daklak']],
    ['Đắk Nông', ['Đắc Nông', 'Đăk Nông']],
    ['Bắc Kạn', ['Bắc Cạn']],
];
const KEYS = ENTRIES.flatMap((entry) => [entry.name, ...(ALIASES.find(([name]) => name === entry.name)?.[1] || [])]
    .map((form) => ({ entry, key: normalizeAccented(form) })));
const PREFIXES = ['tỉnh ', 'thành phố ', 'tp '];

// Các mức được phép so: chữ gõ có dấu thì đúng dấu rồi sai thanh; gõ không dấu mới so không dấu.
const exact = (value) => value;
const foldsFor = (text) => (sentenceMode(text) === 'plain' ? [stripAll] : [exact, stripTone]);

// Bỏ "tỉnh", "thành phố", "TP" ở đầu; so đúng dấu để "Tĩnh Gia" không mất chữ "Tĩnh".
function withoutPrefix(key) {
    // Câu trộn "tinh Quảng Ngãi": tiền tố thiếu dấu vẫn là "tỉnh". Hai dạng dài bằng nhau nên cắt theo độ dài nào cũng đúng.
    const prefix = PREFIXES.find((item) => key.startsWith(item) || key.startsWith(stripAll(item)));
    return prefix ? key.slice(prefix.length) : key;
}

function findKey(key, matches, folds = foldsFor(key)) {
    for (const fold of folds) {
        const hits = KEYS.filter((item) => matches(fold(key), fold(item.key))).sort((a, b) => b.key.length - a.key.length);
        if (hits.length) return hits[0].entry;
    }
    return null;
}

// Tỉnh, thành trong câu hỏi ("quê Quảng Nam", "que o tp hcm"), hoặc null khi là tên làng, xã, huyện.
function provinceOf(text, folds = undefined) {
    const key = normalizeAccented(text);
    if (!key) return null;
    const equal = (left, right) => left === right;
    return findKey(key, equal, folds) || findKey(withoutPrefix(key), equal, folds);
}

// Tỉnh, thành của một quê quán đã ghi: phần cuối sau dấu phẩy; không có dấu phẩy thì xét tên đứng cuối ("Đức Thọ - Hà Tĩnh").
// strict: chỉ nhận tên ghi đúng dấu (câu hỏi có dấu xét mức này trước, không ai khớp mới nới ra "Hà Tỉnh", "Ha Tinh").
function recordedProvince(hometown, { strict = false } = {}) {
    const parts = String(hometown || '').split(',').map((part) => part.trim()).filter(Boolean);
    while (parts.length > 1 && matchLevel(parts[parts.length - 1], 'Việt Nam')) parts.pop();
    const last = parts[parts.length - 1];
    if (!last) return null;
    const folds = strict ? [exact] : undefined;
    return provinceOf(last, folds) || findKey(normalizeAccented(last), (left, right) => left.endsWith(` ${right}`), folds);
}

// "Quê Đức Thọ", "quê ở Điện Bàn, Quảng Nam": người có cụm chữ này (trọn từ) trong ô quê quán, lấy mức khớp cao nhất có người.
function peopleMentioning(people, place) {
    const typed = normalizeAccented(place);
    if (!typed) return [];
    for (const fold of foldsFor(typed)) {
        const matched = people.filter((person) => ` ${fold(normalizeAccented(person.hometown))} `.includes(` ${fold(typed)} `));
        if (matched.length) return matched;
    }
    return [];
}

// Hai tên cùng chỉ một nơi: cùng tên, hoặc chỉ đổi tên (Thừa Thiên Huế và Huế).
const samePlace = (left, right) => left.name === right.name || (left.now === right.now && (left.renamed || left.name === left.now) && (right.renamed || right.name === right.now));

module.exports = { ENTRIES, provinceOf, recordedProvince, peopleMentioning, samePlace };
