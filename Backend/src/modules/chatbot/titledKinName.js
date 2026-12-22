// Danh xưng ghép đứng trước tên hoặc thứ bậc: "Bà cô Năm", "ông chú Bình", "bà thím Nga", "ông dượng Đức", "bà cô út".
// "bà cô" = chị/em gái của ông bà, "ông chú" = em trai của ông, "bà thím" = vợ của ông chú... (nhãn describeKinship).
// Tìm những người mang đúng cách gọi đó với người hỏi trên đồ thị của dòng họ (đã lọc theo quyền xem), rồi lọc theo tên;
// chữ sau danh xưng là từ thứ bậc ("út", "năm") thì lọc thêm theo thứ tự trong nhóm anh chị em của ông/bà.
// Không ai khớp thì báo chưa tìm thấy, không trả người cùng tên mà mang cách gọi khác (vd. "Năm" gõ có dấu không phải "Nam").
const relationshipEngine = require('./relationshipEngine');
const { splitKinshipTerms } = require('./kinshipTermService');
const { orderFromWord, rankIn } = require('./kinshipBirthOrder');
const { isSelf } = require('./intents/accentMatch');
const { normalizeAccented, stripAll, hasVietnameseMarks } = require('./text/vietnameseText');

const ELDERS = new Set(['ông', 'bà']);
const KIN = new Set(['chú', 'bác', 'cô', 'dì', 'cậu', 'thím', 'mợ', 'dượng', 'trẻ']);
const SPOUSE_KIN = new Set(['thím', 'mợ', 'dượng']);
const ORDER_WORDS = ['cả', 'trưởng', 'út', 'hai', 'ba', 'tư', 'năm', 'sáu', 'bảy', 'tám', 'chín', 'mười'];
// Câu không dấu: "ba co" còn đọc được là "bà cố" (cụ), "ong co" là "ông cố".
const PLAIN_EXTRA = [['bà cố', 'cụ'], ['ông cố', 'cụ']];

const isCompound = (key) => {
    const [elder, kin, ...more] = String(key || '').split(' ');
    return !more.length && ELDERS.has(elder) && KIN.has(kin);
};

// Hàm thuần: { keys, kin, nameText, accented } hoặc null nếu cụm không phải "danh xưng ghép + tên/thứ bậc".
function parseTitledName(name) {
    const accented = hasVietnameseMarks(name);
    const text = accented ? normalizeAccented(name) : stripAll(normalizeAccented(name));
    const split = splitKinshipTerms(name);
    if (split.terms.length !== 1 || !text.startsWith(`${split.terms[0].text} `)) return null;
    const [term] = split.terms;
    const keys = term.keys.filter(isCompound);
    if (!keys.length) return null;
    if (!accented) PLAIN_EXTRA.forEach(([form, key]) => { if (stripAll(form) === term.text && !keys.includes(key)) keys.push(key); });
    const nameWords = split.rest.filter((word) => !isSelf(word));
    if (!nameWords.length || nameWords.length > 3) return null;
    return { keys, kin: keys[0].split(' ')[1], nameText: nameWords.join(' '), accented };
}

// Hàm thuần: tên gọi trong gia phả có trùng chữ người hỏi gõ không (có dấu thì so cả dấu).
function nameMatches(person, nameText, accented) {
    const fold = (value) => (accented ? normalizeAccented(value) : stripAll(normalizeAccented(value)));
    const full = fold(relationshipEngine.personName(person));
    const wanted = fold(nameText);
    return Boolean(wanted) && (full === wanted || full.endsWith(` ${wanted}`) || fold(person.first_name) === wanted);
}

// Hàm thuần: các cách hiểu thứ bậc của chữ đã gõ ("nam" không dấu = "năm").
function orderReadings(nameText, kin, accented) {
    const words = accented ? ORDER_WORDS.filter((word) => word === nameText) : ORDER_WORDS.filter((word) => stripAll(word) === nameText);
    return words.map((word) => orderFromWord(word, kin, false)).filter(Boolean);
}

// Hàm thuần: người đứng tên thứ bậc (chính người đó, hoặc vợ/chồng với bà thím/bà mợ/ông dượng) có đúng thứ bậc không.
function orderMatches(graph, person, kin, order) {
    const anchors = SPOUSE_KIN.has(kin) && graph.kinship ? graph.kinship.spouseIds(person.id).map(Number) : [Number(person.id)];
    return anchors.some((anchorId) => {
        const { rank, size } = rankIn(graph, anchorId);
        if (size < 2) return false;
        if (order.kind === 'eldest') return rank === 1;
        if (order.kind === 'youngest') return rank === size;
        if (graph.region === 'south') return rank === order.n;
        if (graph.region === 'north') return rank === order.n + 1;
        return rank === order.n || rank === order.n + 1;
    });
}

async function resolveTitledName({ clanId, currentMemberId, name }) {
    const parsed = parseTitledName(name);
    if (!parsed || !currentMemberId) return null;
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const relatives = new Map();
    for (const key of parsed.keys) {
        const found = await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, key, { clanId, skipKinOrder: true });
        found.forEach((item) => relatives.set(Number(item.id), { ...item, key }));
    }
    const all = [...relatives.values()];
    const byName = all.filter((item) => nameMatches(item.person, parsed.nameText, parsed.accented));
    const close = all.filter((item) => !/(^|\s)họ(\s|$)/.test(String(item.label || '')));
    const orders = orderReadings(parsed.nameText, parsed.kin, parsed.accented);
    const byOrder = (close.length ? close : all).filter((item) => orders.some((order) => orderMatches(graph, item.person, parsed.kin, order)));
    const people = [...new Map([...byName, ...byOrder].map((item) => [Number(item.id), graph.people.get(Number(item.id)) || item.person])).values()];
    const label = `${parsed.keys[0]} ${parsed.nameText}`;
    if (people.length === 1) return { status: 'resolved', person: people[0], label };
    if (people.length > 1) return { status: 'ambiguous', candidates: people, label };
    return { status: 'not_found', label }; // không đoán sang người cùng tên mang cách gọi khác
}

module.exports = { resolveTitledName, parseTitledName, nameMatches, orderReadings };
