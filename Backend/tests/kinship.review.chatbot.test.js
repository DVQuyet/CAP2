require('./setup.env');
const test = require('node:test');
const assert = require('node:assert/strict');
const { ask, DATASETS } = require('../scripts/chatbot-e2e-check');
const { mockRes } = require('./helpers.mockDb');
const controller = require('../src/modules/chatbot/chatbotController');
const engine = require('../src/modules/chatbot/relationshipEngine');
const { describeRelationshipPath } = require('../src/modules/chatbot/vietnameseKinshipRules');
const { describeKinship } = require('../src/modules/genealogy/core');

// Như chatbot.kinshipDaily.test.js, mỗi biến thể có clanId riêng để không dùng lại đồ thị cũ.
function variant(clanId, me, change) {
    const data = structuredClone(DATASETS.dinh);
    data.clanId = clanId;
    data.clan.id = clanId;
    data.me = me;
    for (const row of [...data.people, ...data.families]) row.clan_id = clanId;
    change(data);
    const key = `review-${clanId}`;
    DATASETS[key] = data;
    return key;
}

// ask chọn bộ dữ liệu của DB giả. GET sau đó dùng cùng tài khoản và cùng cây như POST.
async function lookup(key, id) {
    const { me, clanId } = DATASETS[key];
    const res = mockRes();
    await controller.getRelationshipById({
        user: { id: 9, role_name: 'member', person_id: me },
        query: { clanId, currentMemberId: me },
        params: { id },
    }, res);
    return res;
}

async function compare(key, id, forward, backward) {
    const { readKinship } = await import('../../Frontend/src/features/tree/model/viewerKinship.js');
    const name = DATASETS[key].people.find((p) => p.id === id).display_name;
    const { body } = await ask(`Tôi gọi ${name} là gì?`, `${key}-to-${id}`, key);
    const res = await lookup(key, id);
    assert.equal(res.statusCode, 200);
    const card = readKinship(res.body);
    assert.equal(card.status, 'found');
    assert.equal(body.targetPerson.id, id);
    assert.equal(body.relationshipLabel, forward);
    assert.ok(body.answer.includes(`là ${forward} của bạn`), body.answer);
    assert.equal(res.body.relationship.relationshipLabel, forward);
    assert.equal(card.label, forward);
    assert.deepEqual(card.path, body.relationshipPath);
    const reverse = await ask(`${name} gọi tôi là gì?`, `${key}-from-${id}`, key);
    assert.equal(reverse.body.sourcePerson.id, id);
    assert.equal(reverse.body.relationshipLabel, backward);
    assert.ok(reverse.body.answer.includes(`gọi bạn là ${backward}.`), reverse.body.answer);
}

// Nguồn: scripts/chatbot-e2e-check.js (họ Đinh), genealogy.core.test.js và chatbot.kinshipDaily.test.js.
for (const [id, forward, backward] of [
    [3, 'ông nội', 'cháu nội'],
    [5, 'ông chú', 'cháu'],
    [11, 'cô', 'cháu'],
    [21, 'em họ', 'anh họ'],
    [17, 'chú họ', 'cháu họ'],
]) {
    test(`POST hai chiều, GET và bảng trên cây · ${forward} ↔ ${backward}`, async () => {
        await compare('dinh', id, forward, backward);
    });
}

// Nguồn: Frontend/tests/viewerKinship.test.js, reverseRelationshipHandler.js và chatbotLookupEndpoints.js.
test('chính mình khác với hồ sơ trong họ không có đường nối', async () => {
    const { readKinship, createKinshipLookup } = await import('../../Frontend/src/features/tree/model/viewerKinship.js');
    const key = variant(9501, 101, (data) => {
        data.children = data.children.filter((row) => row.person_id !== 11);
    });
    const self = await ask('Tôi gọi Đinh Văn Quyết là gì?', 'review-self', key);
    assert.match(self.body.answer, /chính là bạn/);
    assert.equal(readKinship((await lookup(key, 101)).body).status, 'self');
    const other = await ask('Đinh Thị Hạnh gọi tôi là gì?', 'review-none', key);
    assert.match(other.body.answer, /chưa tìm thấy đường quan hệ/);
    const res = await lookup(key, 11);
    assert.equal(res.statusCode, 404);
    const cache = createKinshipLookup(async () => {
        throw Object.assign(new Error(), { status: res.statusCode });
    });
    assert.equal((await cache.fetch(11)).status, 'none');
});

// Nguồn: kinshipNaming.js parentSiblingTerm và text/lexicon/kinship.js (o là cách viết của cô).
test('miền Trung · tra tên và tra vai phải nhận ra cùng người', {
    todo: 'GET trả o nhưng hỏi Cô tôi là ai lại không có kết quả',
}, async () => {
    const key = variant(9502, 101, (data) => {
        data.clan.genealogy_policy = JSON.stringify({ region: 'central' });
    });
    const { body } = await ask('Cô tôi là ai?', 'review-central', key);
    const res = await lookup(key, 11);
    assert.equal(res.body.relationship.relationshipLabel, 'o');
    assert.ok(body.people.some((p) => p.id === 11), body.answer);
});

// Nguồn: kinshipGraph.js compareSiblingSeniority và genealogy.kinshipNaming.test.js (giữ các khả năng).
test('chưa rõ thứ bậc thì lời giải thích cũng không chốt là em gái hay chị gái', {
    todo: 'compareSiblingOrder dùng display_order hoặc id để gán vai',
}, async () => {
    const key = variant(9503, 101, (data) => {
        for (const id of [10, 11]) {
            data.people.find((p) => p.id === id).birth_date = null;
            data.children.find((c) => c.person_id === id).sort_order = 0;
        }
    });
    const { body } = await ask('Tôi gọi Đinh Thị Hạnh là gì?', 'review-order', key);
    assert.equal(body.relationshipLabel, 'bác/cô');
    assert.doesNotMatch(body.answer, /→ (em gái|chị gái):/);
});

// Nguồn: relationshipEngine.js parentEdgeLabel, typedChildEdgeLabel và chatbot.kinship.test.js.
async function childRelation(clanId, type, from, to) {
    const key = variant(clanId, from, (data) => {
        data.children.find((c) => c.person_id === 17).child_type = type;
    });
    await ask('Tôi là ai trong gia phả?', key, key);
    const res = await lookup(key, to);
    assert.equal(res.statusCode, 200);
    return res.body.relationship;
}

test('con nuôi gọi cha nuôi, đường giải thích phải giữ quan hệ nuôi', {
    todo: 'Đảo adopted_son thành father, nhãn đúng nhưng dẫn chứng sai',
}, async () => {
    const rel = await childRelation(9504, 'adopted', 17, 5);
    assert.equal(rel.relationshipLabel, 'cha nuôi');
    assert.deepEqual(rel.relationshipPath, ['adopted_parent']);
});

// Nguồn: relationshipEngine.js ADOPTIVE_TYPES gồm foster và vietnameseKinshipRules.js edgeToVietnamese.
test('con nuôi dưỡng gọi cha nuôi', {
    todo: 'foster mất loại quan hệ khi đảo cạnh, lõi không có nhãn để bù',
}, async () => {
    const rel = await childRelation(9505, 'foster', 17, 5);
    assert.equal(rel.relationshipLabel, 'cha nuôi');
});

// Nguồn: vietnameseKinshipRules.js edgeToVietnamese và vietnameseKinshipRuleSet.js step_child.
for (const [clanId, from, to, label] of [
    [9506, 17, 5, 'cha dượng'],
    [9507, 17, 9, 'mẹ kế'],
    [9508, 5, 17, 'con riêng'],
]) {
    test(`liên kết step trực tiếp · ${from} gọi ${to} là ${label}`, {
        todo: 'Đảo cạnh làm mất step hoặc chọn đường vòng qua anh em',
    }, async () => {
        const rel = await childRelation(clanId, 'step', from, to);
        assert.equal(rel.relationshipLabel, label);
    });
}

// Nguồn: kinshipNaming.js ancestorTerm và customs/knowledgeKin.js cu_ky (kỵ cách bốn đời).
test('đường dự phòng bốn lần lên cha phải đúng đời', {
    todo: 'describeAncestor gọi kỵ là cụ',
}, () => {
    const path = Array(4).fill('father');
    assert.equal(describeRelationshipPath(path, { region: 'north', targetPerson: { gender: 1 } }), 'kỵ ông');
});

// Nguồn: kinshipNaming.js dA === dB và vietnameseKinshipRuleSet.js junior_branch_cousin.
test('cùng đời, nhánh em, không tăng vai vì đường đi xa', {
    todo: 'kinshipPathInterpreter đổi độ lệch từ 0 thành -1',
}, () => {
    const path = ['father', 'father', 'father', 'younger_brother', 'son', 'son', 'son'];
    assert.equal(describeRelationshipPath(path, { targetPerson: { gender: 1 } }), 'em họ');
});

// Nguồn: relationshipEngine.js DEFAULT_MAX_DEPTH, kinshipNaming.js commonAncestry và descendantTerm.
test('đường thẳng chín đời còn trong lõi, tra được nếu cho phép chín bước', async () => {
    const clanId = 9509;
    const key = variant(clanId, 1, (data) => {
        data.people = data.people.slice(0, 10).map((p) => ({ ...p, gender: 1 }));
        data.families = data.people.slice(0, -1).map(({ id }) => ({ id, clan_id: clanId, father_id: id }));
        data.children = data.families.map(({ id }) => ({ id, family_id: id, person_id: id + 1 }));
    });
    await ask('Tôi là ai trong gia phả?', key, key);
    const graph = await engine.loadClanGraph(clanId);
    assert.equal(describeKinship(graph.kinship, 1, 10).label, 'hậu duệ đời thứ 9');
    const short = await engine.findRelationship(1, 10, { clanId, maxDepth: 8 });
    assert.equal(short.reason, 'NO_PATH');
    const long = await engine.findRelationship(1, 10, { clanId, maxDepth: 9 });
    assert.equal(long.relationshipLabel, 'hậu duệ đời thứ 9');
});

// Nguồn: kinshipCheckHandler.js viaAdoption, quan hệ qua con nuôi không được kết luận cùng huyết thống.
test('con của hai anh em nuôi không có chung huyết thống trên cây này', {
    todo: 'Cạnh anh em rút gọn làm mất liên kết nuôi giữa Phúc và cha mẹ',
}, async () => {
    const key = variant(9510, 21, (data) => {
        // Nam (21) là con Lâm (14). Cho Linh (18) làm con Phúc (17), em nuôi của Lâm.
        data.families.push({ id: 99, clan_id: data.clanId, father_id: 17, mother_id: null });
        data.children.find((c) => c.person_id === 18).family_id = 99;
    });
    const { body } = await ask('Tôi có họ hàng gì với Đinh Thị Linh không?', key, key);
    const graph = await engine.loadClanGraph(DATASETS[key].clanId);
    assert.equal(describeKinship(graph.kinship, 21, 18).kind, 'adoptive');
    assert.equal(body.relationshipLabel, 'em họ');
    assert.match(body.answer, /không cùng huyết thống/);
});

// Nguồn: relationRules.js checkChildLink xác định vai bằng father_id, vietnameseKinshipRuleSet.js paternal_grandfather.
test('cha chưa điền giới tính nhưng có vai father_id trên cả hai cạnh lên ông nội', {
    todo: 'sideOfParent bỏ phía nội khi hồ sơ cha thiếu gender',
}, async () => {
    const key = variant(9511, 101, (data) => {
        data.people.find((p) => p.id === 10).gender = null;
    });
    const { body } = await ask('Tôi gọi Đinh Văn Hòa là gì?', key, key);
    assert.deepEqual(body.relationshipPath, ['father', 'father']);
    assert.equal(body.relationshipLabel, 'ông nội');
});

// Nguồn: text/lexicon/kinship.js (con ruột, em ruột), chatbot.kinshipTerms.test.js và họ Đinh của bộ đo.
for (const [clanId, me, question, expected] of [
    [9512, 10, 'Con ruột của tôi là ai?', [18, 101]],
    [9513, 101, 'Em ruột của tôi là ai?', [18]],
]) {
    test(question, { todo: 'Lọc strict loại cả nhãn có phần trai/gái' }, async () => {
        const key = variant(clanId, me, () => {});
        const { body } = await ask(question, key, key);
        assert.equal(body.intent, 'find_by_kinship');
        assert.deepEqual(body.people.map((p) => p.id).sort((a, b) => a - b), expected);
    });
}

// Nguồn: kinshipNaming.js spouse và relationshipPathRanker.js (hòa điểm thì lấy ứng viên đầu).
test('vợ chồng có hai con chung vẫn là vợ chồng dù đổi thứ tự nạp các con', async () => {
    for (const clanId of [9514, 9515]) {
        const key = variant(clanId, 10, (data) => {
            if (clanId === 9515) data.children.reverse();
        });
        await ask('Tôi là ai trong gia phả?', key, key);
        const forward = await engine.findRelationship(10, 15, { clanId });
        const backward = await engine.findRelationship(15, 10, { clanId });
        assert.equal(forward.relationshipLabel, 'vợ');
        assert.equal(backward.relationshipLabel, 'chồng');
    }
});
