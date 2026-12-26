// "Cha nuôi / mẹ nuôi / bố mẹ nuôi của X là ai?" (entities.adoptive do intents/family.js đặt).
// Đọc các gia đình ghi người này là con nuôi (adopted, heir, foster) trên đồ thị của dòng họ, đã lọc theo quyền xem.
// Không có thì nói rõ gia phả chưa ghi; không lấy cha mẹ ruột thay vào.
const relationshipEngine = require('../relationshipEngine');

const ADOPTED_TYPES = new Set(['adopted', 'heir', 'foster']);
const WORDS = { father: 'cha nuôi', mother: 'mẹ nuôi', both: 'cha mẹ nuôi' };

async function adoptiveParentsAnswer({ clanId, parsed, target, subject }) {
    const graph = await relationshipEngine.loadClanGraph(clanId);
    const { parentType } = parsed.entities;
    const word = WORDS[parentType] || WORDS.both;
    const found = new Map();
    for (const [familyId, rows] of graph.childrenByFamily) {
        const row = rows.find((item) => Number(item.person_id) === Number(target.id));
        if (!row || !ADOPTED_TYPES.has(String(row.child_type || ''))) continue;
        const family = graph.families.get(Number(familyId));
        const ids = [parentType !== 'mother' ? family?.father_id : null, parentType !== 'father' ? family?.mother_id : null];
        ids.map((id) => graph.people.get(Number(id))).filter(Boolean).forEach((person) => found.set(Number(person.id), person));
    }
    const people = [...found.values()].map((person) => ({ id: person.id, name: relationshipEngine.personName(person) }));
    return {
        success: true,
        intent: parsed.intent,
        answer: people.length
            ? `Theo dữ liệu gia phả hiện tại, ${word} của ${subject} là: ${people.map((person) => person.name).join(', ')}.`
            : `Gia phả chưa ghi ${word} của ${subject}.`,
        confidence: people.length ? parsed.confidence : 0.5,
        people,
    };
}

module.exports = { adoptiveParentsAnswer };
