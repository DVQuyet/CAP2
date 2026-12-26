// Con hoặc vợ/chồng của người hỏi gọi một người là gì (intents/assumedKin.js). Đã ghi trong gia phả thì so người thật;
// chưa ghi thì thêm tạm người đó vào BẢN SAO đồ thị trong bộ nhớ rồi hỏi đúng describeKinship, không ghi gì vào dữ liệu.
const relationshipEngine = require('./relationshipEngine');
const { buildKinshipGraph, describeKinship } = require('../genealogy/core');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');
const { capitalizeFirst } = require('./chatbotFormat');

const ASSUMED_ID = 2147483646; // id tạm, không trùng người thật
const MALE = 1;

function assumedGraph(kinship, viewer, role) {
    const rows = kinship.toRows();
    const male = Number(viewer.gender) === MALE;
    const family = { id: -ASSUMED_ID, father_id: male ? viewer.id : null, mother_id: male ? null : viewer.id };
    if (role === 'con') {
        rows.people.push({ id: ASSUMED_ID, gender: null });
        const [union] = kinship.unionsOf(viewer.id);
        if (!union) rows.families.push(family);
        rows.children.push({ family_id: union ? union.id : family.id, person_id: ASSUMED_ID });
    } else {
        rows.people.push({ id: ASSUMED_ID, gender: role === 'vợ' ? 2 : MALE });
        rows.families.push({ ...family, father_id: role === 'vợ' ? viewer.id : ASSUMED_ID, mother_id: role === 'vợ' ? ASSUMED_ID : viewer.id });
    }
    return buildKinshipGraph(rows);
}

async function handleAssumedKin(ctx) {
    const { parsed, clanId, currentMemberId } = ctx;
    const { role, target: names } = parsed.entities;
    const { person: viewer, graph, payload } = await loadAskedPerson(ctx, { self: true, names: [] });
    if (!viewer) return payload;
    const asked = await loadAskedPerson(ctx, { self: false, names });
    if (!asked.person) return asked.payload;
    const target = asked.person;
    const reply = (answer, confidence = parsed.confidence) => ({ success: true, intent: parsed.intent, answer, confidence, people: peopleRefs([target]) });
    const name = relationshipEngine.personName(target);
    const recorded = (await relationshipEngine.findPeopleByKinshipTerm(currentMemberId, role, { clanId })).filter((item) => item.id !== Number(target.id));
    const [source, kinship] = recorded.length ? [recorded[0].id, graph.kinship] : [ASSUMED_ID, assumedGraph(graph.kinship, viewer, role)];
    const kin = describeKinship(kinship, source, Number(target.id), { region: graph.region });
    const mine = Number(target.id) === Number(viewer.id) ? null : describeKinship(graph.kinship, Number(viewer.id), Number(target.id), { region: graph.region });
    if (!kin || !mine) return reply(`Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa bạn và ${name} nên chưa biết ${role} bạn gọi thế nào.`, 0.35);
    const note = recorded.length ? '' : ` (Gia phả chưa ghi ${role} của bạn, tôi tính theo quan hệ của bạn.)`;
    // Vợ/chồng xưng hô theo người bạn đời: "chú chồng" gọi là "chú".
    const answer = role === 'con'
        ? `${name} là ${mine.label} của bạn, nên con bạn gọi ${name} là ${kin.label}.`
        : `${name} là ${kin.label} của ${role} bạn; khi xưng hô, ${role} bạn gọi theo bạn là ${mine.label}.`;
    return reply(capitalizeFirst(answer + note));
}

module.exports = { handleAssumedKin };
