// Chỉ gợi ý quan hệ khi hỏi "X là ai". Không chuyển câu hỏi trường hồ sơ
// hoặc yêu cầu về người thân của X sang một người khác cách gọi.
const engine = require('./relationshipEngine');
const { parseTitledName, nameMatches, orderReadings } = require('./titledKinName');
const { matchKinshipLabel } = require('./kinshipTermService');
const { normalizeAccented } = require('./text/vietnameseText');

const SINGLE = /^(bác|chú|cô|cậu|dì|thím|mợ|dượng) ([\p{L}]+(?: [\p{L}]+){0,2})$/u;

function overviewTitle(text) {
    const compound = parseTitledName(text);
    if (compound) return compound;
    const single = SINGLE.exec(normalizeAccented(text));
    if (!single) return null;
    const [, kin, nameText] = single;
    return { keys: [kin], kin, nameText, accented: true };
}

async function suggestKinship({ clanId, currentMemberId, names, turn, askWhichOwner }) {
    if (!currentMemberId) return null;
    const subject = names.reduce((longest, name) => name.length > longest.length ? name : longest, '');
    const title = overviewTitle(subject);
    if (!title || orderReadings(title.nameText, title.kin, title.accented).length) return null;
    const graph = await engine.loadClanGraph(clanId);
    const candidates = [...graph.people.values()].filter((person) =>
        nameMatches(person, title.nameText, title.accented) && Number(person.id) !== Number(currentMemberId));
    const picked = turn?.forced?.subject === subject && candidates.find((p) => Number(p.id) === Number(turn.forced.personId));
    if (!picked && candidates.length > 1) return { reply: askWhichOwner('person_info', { candidates }, subject) };
    const person = picked || candidates[0];
    if (!person) return null;
    const relation = await engine.findRelationship(currentMemberId, person.id, { clanId });
    if (!relation.found || !relation.kinshipCategory) return null;
    const name = relation.targetName;
    const label = relation.relationshipLabel;
    if (title.keys.some((key) => matchKinshipLabel({ label, category: relation.kinshipCategory }, key, person.gender))) {
        return { status: 'resolved', person };
    }
    return {
        reply: {
            success: true, intent: 'person_info', source: 'rule_engine', confidence: relation.confidence,
            answer: `Theo gia phả, ${name} là ${label} của bạn.`,
            people: [{ id: person.id, name, relationshipLabel: label }],
            sourcePerson: { id: currentMemberId, name: relation.sourceName },
            targetPerson: { id: person.id, name },
            relationshipLabel: label, relationshipPath: relation.relationshipPath, pathNodes: relation.pathNodes,
        },
    };
}

module.exports = { overviewTitle, suggestKinship };
