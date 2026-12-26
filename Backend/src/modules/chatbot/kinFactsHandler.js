// Khoảng cách đời, vai trên/dưới, bên nội/ngoại giữa hai người (intents/kinFacts.js). Đồ thị gia phả trả lời, đã lọc theo
// quyền người xem; không gọi LLM.
const relationshipEngine = require('./relationshipEngine');
const { describeKinship } = require('../genealogy/core');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');
const { sideOf } = require('./familySideHandler');
const { capitalizeFirst } = require('./chatbotFormat');

const nameOf = (person, isViewer) => (isViewer ? 'bạn' : relationshipEngine.personName(person));
const SIDE_TEXT = { paternal: 'bên nội', maternal: 'bên ngoại' };

// Số đời của b so với a: âm là b ở đời trên. Quan hệ trước, số đời ghi trong hồ sơ sau.
function generationGap(kin, a, b) {
    if (kin && Number.isFinite(Number(kin.relativeGeneration))) return Number(kin.relativeGeneration);
    return a.generation && b.generation ? Number(b.generation) - Number(a.generation) : null;
}

function describeDistance({ kin, a, b, names }) {
    const gap = generationGap(kin, a, b);
    const relation = kin ? ` ${capitalizeFirst(names.b)} là ${kin.label} của ${names.a}.` : '';
    if (gap === null) return `Gia phả chưa đủ thông tin để biết ${names.a} và ${names.b} cách nhau mấy đời.`;
    if (gap === 0) return `${capitalizeFirst(names.a)} và ${names.b} cùng một đời.${relation}`;
    return `${capitalizeFirst(names.a)} và ${names.b} cách nhau ${Math.abs(gap)} đời: ${gap < 0 ? names.b : names.a} ở đời trên.${relation}`;
}

const OLDER = /^(?:anh|chị)(?:\s|$)/u;
const YOUNGER = /^em(?:\s|$)/u;

// Cùng đời thì theo cách gọi anh/chị/em (đã tính nhánh trên, nhánh dưới), không theo tuổi.
function describeSeniority({ kin, a, b, names }) {
    const gap = generationGap(kin, a, b);
    const relation = kin ? ` ${capitalizeFirst(names.b)} là ${kin.label} của ${names.a}.` : '';
    if (gap === null) return `Gia phả chưa đủ thông tin để xác định vai của ${names.a} và ${names.b}.`;
    if (gap !== 0) return `${capitalizeFirst(gap < 0 ? names.b : names.a)} vai trên, cách ${Math.abs(gap)} đời.${relation}`;
    const label = String(kin?.label || '');
    if (/\//.test(label) || !(OLDER.test(label) || YOUNGER.test(label))) {
        return `${capitalizeFirst(names.a)} và ${names.b} cùng đời, ngang vai; gia phả chưa đủ thông tin để phân anh chị em.${relation}`;
    }
    return `${capitalizeFirst(names.a)} và ${names.b} cùng đời, ${OLDER.test(label) ? names.b : names.a} vai trên (vai anh/chị).${relation}`;
}

function describeSide(graph, a, b, names) {
    const { kin, side } = sideOf(graph, Number(a.id), Number(b.id));
    const parent = kin?.category === 'ancestor' ? kin.side : null;
    const found = side || parent;
    if (found) return `${capitalizeFirst(names.b)} thuộc ${SIDE_TEXT[found]} của ${names.a} (${kin.label} của ${names.a}).`;
    if (!kin) return `Theo dữ liệu gia phả hiện tại, tôi chưa tìm thấy đường quan hệ giữa ${names.a} và ${names.b}.`;
    return `${capitalizeFirst(names.b)} là ${kin.label} của ${names.a}, không tính riêng vào bên nội hay bên ngoại.`;
}

async function handleKinFacts(ctx) {
    const { parsed, currentMemberId } = ctx;
    const { mode, a: askA, b: askB } = parsed.entities;
    const first = await loadAskedPerson(ctx, askA);
    if (!first.person) return first.payload;
    const second = await loadAskedPerson(ctx, askB);
    if (!second.person) return second.payload;
    const { person: a, graph } = first;
    const { person: b } = second;
    const reply = (answer) => ({ success: true, intent: parsed.intent, answer, confidence: parsed.confidence, people: peopleRefs([b, a]) });
    const isViewer = (person) => Number(person.id) === Number(currentMemberId);
    const names = { a: nameOf(a, isViewer(a)), b: nameOf(b, isViewer(b)) };
    if (Number(a.id) === Number(b.id)) return reply(`${capitalizeFirst(names.a)} và người được hỏi là cùng một người.`);
    if (mode === 'side') return reply(describeSide(graph, a, b, names));
    const kin = describeKinship(graph.kinship, Number(a.id), Number(b.id), { region: graph.region });
    return reply((mode === 'distance' ? describeDistance : describeSeniority)({ kin, a, b, names }));
}

module.exports = { handleKinFacts };
