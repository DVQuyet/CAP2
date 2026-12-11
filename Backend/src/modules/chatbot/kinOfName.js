// "<cách gọi> của <tên người>" đứng ở vị trí tên người ("Tôi gọi vợ của chú Nam là gì?", "Con của Khôi gọi tôi là gì?"):
// tìm người chủ theo tên rồi đi chuỗi xưng hô từ người đó trên đồ thị của đúng dòng họ (đã lọc theo quyền người xem).
// Trả null khi không phải dạng này, người chủ chưa rõ hoặc không có ai, để bước tìm theo tên xử lý như cũ.
const relationshipEngine = require('./relationshipEngine');
const memberSearch = require('./memberSearchService');
const { splitKinshipTerms } = require('./kinshipTermService');
const { makeNameAlternatives } = require('./intents/shared');

// Tách ở chữ "của" cuối cùng: "con trai của vợ của chú Nam" -> cách gọi "con trai của vợ", người "chú Nam".
const OF_NAME = /^(?<relation>.+) (?:của|cua) (?<owner>.+)$/iu;

async function resolveKinOfName({ clanId, name }) {
    const found = OF_NAME.exec(String(name || '').trim());
    if (!found) return null;
    const { relation, owner } = found.groups;
    const { terms, rest } = splitKinshipTerms(relation);
    if (!terms.length || rest.some((word) => !/^(?:của|cua)$/iu.test(word)) || terms.some((term) => term.keys.length !== 1)) return null;
    const search = await memberSearch.resolvePerson({ clanId, names: makeNameAlternatives(owner), limit: 3 });
    if (search.status !== 'resolved' || !search.person) return null;

    const keys = terms.map((term) => term.keys[0]).reverse();
    const chain = await relationshipEngine.resolveKinshipChain(search.person.id, keys, { clanId });
    if (!chain.ok) return null;
    // Chỉ lấy họ hàng ruột khi câu không nói "họ", như resolveKinshipReference.
    const lastKey = keys[keys.length - 1];
    const matches = chain.last.filter((item) => / họ$/.test(lastKey) || !/(^|\s)họ(\s|$)/.test(String(item.label || '')));
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const people = matches.map((item) => graph.people.get(Number(item.id))).filter(Boolean);
    if (!people.length) return null;
    const label = `${terms.map((term) => term.text).join(' của ')} của ${relationshipEngine.personName(search.person)}`;
    return people.length === 1
        ? { status: 'resolved', person: people[0], label }
        : { status: 'ambiguous', candidates: people, label };
}

module.exports = { resolveKinOfName };
