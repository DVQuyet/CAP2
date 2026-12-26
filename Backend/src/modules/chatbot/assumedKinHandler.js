// Con, vợ/chồng, con dâu, con rể của người hỏi (hoặc nhiều người trong số đó) gọi một người là gì (intents/assumedKin.js). Đã ghi trong gia phả thì so người thật;
// chưa ghi thì thêm tạm người đó vào BẢN SAO đồ thị trong bộ nhớ rồi hỏi đúng describeKinship, không ghi gì vào dữ liệu.
const relationshipEngine = require('./relationshipEngine');
const { buildKinshipGraph, describeKinship } = require('../genealogy/core');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');
const { capitalizeFirst } = require('./chatbotFormat');

const ASSUMED_ID = 2147483646; // id tạm, không trùng người thật
const ASSUMED_CHILD_ID = ASSUMED_ID - 1; // người con tạm khi hỏi về con dâu, con rể
const MALE = 1;
const FEMALE = 2;

// Thêm tạm vợ (gender 2) hoặc chồng (gender 1) của một người vào các dòng đồ thị.
function addSpouse(rows, person, gender) {
    rows.people.push({ id: ASSUMED_ID, gender });
    const personIsHusband = gender === FEMALE;
    rows.families.push({ id: -ASSUMED_ID, father_id: personIsHusband ? person : ASSUMED_ID, mother_id: personIsHusband ? ASSUMED_ID : person });
}

function addChild(rows, kinship, viewer, id, gender = null) {
    rows.people.push({ id, gender });
    const [union] = kinship.unionsOf(viewer.id);
    const male = Number(viewer.gender) === MALE;
    if (!union) rows.families.push({ id: -id, father_id: male ? viewer.id : null, mother_id: male ? null : viewer.id });
    rows.children.push({ family_id: union ? union.id : -id, person_id: id });
}

function assumedGraph(kinship, viewer, role) {
    const rows = kinship.toRows();
    if (role === 'con') addChild(rows, kinship, viewer, ASSUMED_ID);
    else if (role === 'con dâu' || role === 'con rể') {
        addChild(rows, kinship, viewer, ASSUMED_CHILD_ID, role === 'con dâu' ? MALE : FEMALE);
        addSpouse(rows, ASSUMED_CHILD_ID, role === 'con dâu' ? FEMALE : MALE);
    } else addSpouse(rows, viewer.id, role === 'vợ' ? FEMALE : MALE);
    return buildKinshipGraph(rows);
}

// Nhãn mà người có vai `role` của người hỏi gọi target; recorded = false khi gia phả chưa ghi người đó.
async function kinOfRole({ role, graph, viewer, target, clanId }) {
    const recorded = (await relationshipEngine.findPeopleByKinshipTerm(viewer.id, role, { clanId })).filter((item) => item.id !== Number(target.id));
    const [source, kinship] = recorded.length ? [recorded[0].id, graph.kinship] : [ASSUMED_ID, assumedGraph(graph.kinship, viewer, role)];
    const kin = describeKinship(kinship, source, Number(target.id), { region: graph.region });
    return { role, label: kin?.label || null, recorded: recorded.length > 0 };
}

const IN_LAW = { 'con dâu': 'chồng', 'con rể': 'vợ' };

// Vợ/chồng xưng hô theo người bạn đời: "chú chồng" gọi là "chú"; con dâu, con rể gọi theo con của người hỏi.
async function clauseOf(kin, { mine, name, childLabel }) {
    if (kin.role === 'con') return `con bạn gọi ${name} là ${kin.label}`;
    if (!IN_LAW[kin.role]) return `${kin.role} bạn gọi theo bạn là ${mine}`;
    const child = await childLabel();
    return child && child !== kin.label ? `${kin.role} bạn gọi theo ${IN_LAW[kin.role]} là ${child}` : `${kin.role} bạn gọi ${name} là ${kin.label}`;
}

async function handleAssumedKin(ctx) {
    const { parsed, clanId } = ctx;
    const { role, target: names, targetIsSelf = false } = parsed.entities;
    const roles = parsed.entities.roles?.length ? parsed.entities.roles : [role];
    const { person: viewer, graph, payload } = await loadAskedPerson(ctx, { self: true, names: [] });
    if (!viewer) return payload;
    const asked = targetIsSelf ? { person: viewer } : await loadAskedPerson(ctx, { self: false, names });
    if (!asked.person) return asked.payload;
    const target = asked.person;
    const reply = (answer, confidence = parsed.confidence) => ({ success: true, intent: parsed.intent, answer, confidence, people: peopleRefs([target]) });
    const isMe = Number(target.id) === Number(viewer.id);
    const name = isMe ? 'bạn' : relationshipEngine.personName(target);
    const describe = (one) => kinOfRole({ role: one, graph, viewer, target, clanId });
    const kins = await Promise.all(roles.map(describe));
    const mine = isMe ? null : describeKinship(graph.kinship, Number(viewer.id), Number(target.id), { region: graph.region });
    if (kins.some((kin) => !kin.label) || (!mine && !isMe)) return reply(`Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa bạn và ${name} nên chưa biết ${roles.join(', ')} bạn gọi thế nào.`, 0.35);
    const missing = kins.filter((kin) => !kin.recorded).map((kin) => kin.role);
    const note = missing.length ? ` (Gia phả chưa ghi ${missing.join(', ')} của bạn, tôi tính theo quan hệ của bạn.)` : '';
    const childLabel = async () => (await describe('con')).label;
    const [only] = kins;
    if (kins.length === 1 && (only.role === 'vợ' || only.role === 'chồng')) {
        return reply(capitalizeFirst(`${name} là ${only.label} của ${role} bạn; khi xưng hô, ${role} bạn gọi theo bạn là ${mine.label}.${note}`));
    }
    const clauses = [];
    for (const kin of kins) clauses.push(await clauseOf(kin, { mine: mine?.label, name, childLabel }));
    const lead = isMe ? '' : `${name} là ${mine.label} của bạn, nên `;
    return reply(capitalizeFirst(`${lead}${clauses.join('; ')}.${note}`));
}

module.exports = { handleAssumedKin };
