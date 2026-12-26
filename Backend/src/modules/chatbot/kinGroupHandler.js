// Trả lời nhóm họ hàng (intents/kinGroup.js) bằng đồ thị của đúng dòng họ, đã lọc theo quyền người xem; không gọi LLM.
const relationshipEngine = require('./relationshipEngine');
const { describeKinship } = require('../genealogy/core');
const { loadAskedPerson, peopleRefs } = require('./askedPerson');
const { reachableFrom } = require('./familySideHandler');
const { matchKinshipLabel } = require('./kinshipTermService');
const { orderedChildrenOf } = require('./childOrder');
const { listText } = require('./peopleListText');
const { capitalizeFirst } = require('./chatbotFormat');

const MALE = 1;
const FEMALE = 2;
const genderIs = (person, gender) => Number(person?.gender) === gender;
const cleanLabel = (label) => String(label || '').replace(/\s*\(.*?\)\s*/g, ' ').trim();

// [người, nhãn] của những người nối được với người gốc; from: đọc quan hệ từ người đó về người gốc.
function relatives(graph, rootId, { inward = false } = {}) {
    return reachableFrom(graph, rootId).map((id) => {
        const [source, target] = inward ? [id, rootId] : [rootId, id];
        return { person: graph.people.get(id), kin: describeKinship(graph.kinship, source, target, { region: graph.region, inLaw: false }) };
    }).filter((item) => item.person && item.kin);
}

async function byTerms({ clanId, root, keys, who }) {
    const parts = [];
    const missing = [];
    const people = [];
    for (const key of keys) {
        const found = await relationshipEngine.findPeopleByKinshipTerm(root.id, key, { clanId });
        if (!found.length) { missing.push(key); continue; }
        people.push(...found.map((item) => item.person));
        parts.push(`${found.length} ${key}: ${found.map((item) => (cleanLabel(item.label) === key ? item.name : `${item.name} (${cleanLabel(item.label)})`)).join(', ')}`);
    }
    if (!parts.length) return { answer: `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${keys.join(', ')} nào của ${who}.`, people };
    const none = missing.length ? ` Chưa ghi nhận ${missing.join(', ')} nào.` : '';
    return { answer: `Theo dữ liệu gia phả hiện tại, ${who} có ${parts.join('; ')}.${none}`, people };
}

// Những người mà với họ, root là `term`. Bậc "họ" cũng gọi "anh", "chú" như ruột nên câu "ai gọi tôi bằng …" tính cả hai.
function seenAs({ graph, root, term, cousins: withCousins }) {
    const terms = withCousins ? [term, `${term} họ`] : [term];
    return relatives(graph, root.id, { inward: true }).filter(({ kin }) => terms.some((key) => {
        const hit = matchKinshipLabel(kin, key, root.gender);
        return hit && !hit.uncertain;
    })).map(({ person }) => person);
}

function callers({ graph, root, term, who }) {
    const people = seenAs({ graph, root, term, cousins: true });
    if (!people.length) return { answer: `Theo dữ liệu gia phả hiện tại, chưa có ai gọi ${who} bằng ${term}.`, people };
    return { answer: `Theo dữ liệu gia phả, ${people.length} người gọi ${who} bằng ${term}: ${listText(people)}.`, people };
}

function roleOf({ graph, root, term, who }) {
    const people = seenAs({ graph, root, term });
    if (!people.length) return { answer: `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${who} là ${term} của ai.`, people };
    return { answer: `Theo dữ liệu gia phả, ${who} là ${term} của: ${listText(people)}.`, people };
}

const IN_LAWS = {
    co_parents: { title: 'thông gia', pick: ({ kin }) => kin.category === 'co_parent_in_law' },
    // Chị em dâu: vợ của anh em chồng (hỏi về phụ nữ), hoặc các chị dâu, em dâu của người đàn ông được hỏi.
    sisters: {
        title: 'chị em dâu',
        pick: ({ kin, person }, root) => genderIs(person, FEMALE) && /dâu/u.test(cleanLabel(kin.label)) && !/^con/u.test(kin.label)
            && kin.category === (genderIs(root, FEMALE) ? 'co_in_law' : 'spouse_of_relative'),
    },
    brothers: { title: 'anh em cọc chèo', pick: ({ kin }) => kin.category === 'co_in_law' && /cột chèo/u.test(kin.label) },
};

function inLaws({ graph, root, kind, who }) {
    const { title, pick } = IN_LAWS[kind];
    const people = relatives(graph, root.id).filter((item) => pick(item, root)).map(({ person }) => person);
    if (!people.length) return { answer: `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${title} của ${who}.`, people };
    return { answer: `Theo dữ liệu gia phả, ${title} của ${who} gồm ${people.length} người: ${listText(people)}.`, people };
}

const COUSINS = {
    father_brothers: { title: 'anh chị em con chú con bác', lines: [[MALE, MALE]] },
    cross: { title: 'anh chị em con cô con cậu', lines: [[MALE, FEMALE], [FEMALE, MALE]] },
    mother_sisters: { title: 'anh chị em con dì', lines: [[FEMALE, FEMALE]] },
};

// lines: [giới tính cha/mẹ của người hỏi, giới tính anh chị em của người đó].
function cousins({ graph, root, kind, who }) {
    const { title, lines } = COUSINS[kind];
    const { kinship } = graph;
    const ids = new Set();
    for (const [parentGender, siblingGender] of lines) {
        for (const parentId of kinship.parentIds(root.id).filter((id) => genderIs(kinship.person(id), parentGender))) {
            const siblings = kinship.parentIds(parentId).flatMap((id) => kinship.childIds(id))
                .filter((id) => id !== parentId && genderIs(kinship.person(id), siblingGender));
            siblings.flatMap((id) => kinship.childIds(id)).forEach((id) => ids.add(id));
        }
    }
    const people = [...ids].map((id) => graph.people.get(id)).filter(Boolean);
    if (!people.length) return { answer: `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${title} của ${who}.`, people };
    return { answer: `Theo dữ liệu gia phả, ${title} của ${who} gồm ${people.length} người: ${listText(people)}.`, people };
}

// Dâu sau, chồng sau của cha mẹ; quan hệ nhạy cảm đã bị lọc khỏi đồ thị của thành viên thường.
function stepParents({ graph, root, kind, who }) {
    const title = kind === 'mother' ? 'mẹ kế' : 'cha dượng';
    const people = relatives(graph, root.id)
        .filter(({ kin, person }) => kin.category === 'step_parent' && genderIs(person, kind === 'mother' ? FEMALE : MALE)).map(({ person }) => person);
    if (!people.length) return { answer: `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${title} của ${who}.`, people };
    return { answer: `Theo dữ liệu gia phả, ${title} của ${who} là: ${listText(people)}.`, people };
}

// Con nuôi của cha mẹ người được hỏi. Thứ bậc anh/em theo thứ tự con trong nhà.
function adoptedSiblings({ graph, root, kind, who }) {
    const parents = graph.kinship.parentIds(root.id);
    const seen = new Set([Number(root.id)]);
    const people = parents.flatMap((parentId) => {
        const children = orderedChildrenOf(graph, parentId);
        const own = children.findIndex((item) => Number(item.person.id) === Number(root.id));
        return children.filter((item, index) => ['adopted', 'heir', 'foster'].includes(item.childType)
            && (!kind.gender || genderIs(item.person, kind.gender))
            && (!kind.age || own < 0 || (kind.age === 'elder') === (index < own)));
    }).map((item) => item.person).filter((person) => !seen.has(Number(person.id)) && seen.add(Number(person.id)));
    if (!people.length) return { answer: `Theo dữ liệu gia phả hiện tại, chưa ghi nhận ${kind.title} của ${who}.`, people };
    return { answer: `Theo dữ liệu gia phả, ${kind.title} của ${who} ${people.length > 1 ? `gồm ${people.length} người` : 'là'}: ${listText(people)}.`, people };
}

const eldestSon = (graph, id) => orderedChildrenOf(graph, id)
    .find((item) => genderIs(item.person, MALE) && ['biological', 'unknown'].includes(item.childType))?.person || null;

// Cùng định nghĩa với kho phong tục (customs/knowledgeKin.js): con trai trưởng của con trai trưởng.
function heir({ graph, root, who }) {
    const son = eldestSon(graph, root.id);
    if (!son) return { answer: `Gia phả chưa ghi con trai của ${who} nên chưa có cháu đích tôn.`, people: [] };
    const sonName = relationshipEngine.personName(son);
    const grandson = eldestSon(graph, son.id);
    if (!grandson) return { answer: `Con trai trưởng của ${who} là ${sonName}; gia phả chưa ghi con trai của ${sonName} nên chưa có cháu đích tôn.`, people: [son] };
    return {
        answer: `Cháu đích tôn của ${who} là ${relationshipEngine.personName(grandson)}: con trai trưởng của ${sonName}, mà ${sonName} là con trai trưởng của ${who}. `
            + 'Thứ tự lấy theo gia phả; có nhà gọi cháu nội trai đầu tiên là đích tôn.',
        people: [grandson, son],
    };
}

async function handleKinGroup(ctx) {
    const { parsed, clanId, currentMemberId } = ctx;
    const { mode, keys, term, kind } = parsed.entities;
    const { person: root, graph, payload } = await loadAskedPerson(ctx, parsed.entities.person || { self: true, names: [] });
    if (!root) return payload;
    const who = Number(root.id) === Number(currentMemberId) ? 'bạn' : relationshipEngine.personName(root);
    const run = { terms: byTerms, callers, role_of: roleOf, in_laws: inLaws, step_parent: stepParents, adopted_siblings: adoptedSiblings, cousins, heir }[mode];
    const result = await run({ clanId, graph, root, keys, term, kind, who });
    return { success: true, intent: parsed.intent, answer: capitalizeFirst(result.answer), confidence: parsed.confidence, people: peopleRefs(result.people) };
}

module.exports = { handleKinGroup };
