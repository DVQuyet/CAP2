// "chu nam" có thể là tên Nam/Năm hoặc cách gọi theo thứ bậc. Chỉ xét thứ bậc
// khi đồ thị của người hỏi thật sự có người khớp. Tên trùng vẫn do luồng tra tên hỏi lại.
const engine = require('./relationshipEngine');
const { resolvePerson } = require('./memberSearchService');
const { filterByKinOrder, getKinOrderContext } = require('./kinshipBirthOrder');
const { preferredKinOrderInterp } = require('./clarificationFlow');
const { normalizeTyping } = require('./typingNormalizer');

async function resolvePossibleOrder(turn, possible, message) {
    const { clanId, accountId, currentMemberId, forced } = turn;
    const ctx = getKinOrderContext();
    if (!possible || !currentMemberId || !ctx || ctx.order || forced || !message.includes(possible.title)) return { message };
    const { order, word } = possible;
    const graph = await engine.loadClanGraph(clanId);
    const relatives = await engine.findPeopleByKinshipTerm(currentMemberId, order.kin, { clanId, skipKinOrder: true });
    const interp = await preferredKinOrderInterp(accountId, clanId) || 'both';
    const ranked = filterByKinOrder(graph, order.kin, relatives, order, { interp });
    if (!ranked.length) return { message };
    const search = await resolvePerson({ clanId, names: [word] });
    if (search.status === 'not_found' || search.near) {
        Object.assign(ctx, { order, interp });
        return { message: normalizeTyping(message, true) };
    }
    const named = search.person ? [search.person] : search.candidates;
    const people = new Map(named.map((person) => [Number(person.id), person]));
    for (const { person } of ranked) people.set(Number(person.id), person);
    return people.size > named.length ? { message, candidates: [...people.values()] } : { message };
}

module.exports = { resolvePossibleOrder };
