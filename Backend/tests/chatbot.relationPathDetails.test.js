// pathPeople (tên từng người trên đường quan hệ) và kinshipReason (vì sao gọi như vậy): đúng người, đúng quyền, không lộ liên hệ.
const test = require('node:test');
const assert = require('node:assert/strict');
const { DATASET, askProfile } = require('./helpers.profileClan');
const engine = require('../src/modules/chatbot/relationshipEngine');
const { pathDetails, withPathDetails } = require('../src/modules/chatbot/relationPathDetails');
const { kinshipReason } = require('../src/modules/chatbot/kinshipReason');
const { ask } = require('../scripts/chatbot-e2e-check.js');

const person = (id, name, gender, birth) => ({ id, clan_id: 1, display_name: name, gender, generation: 1, is_living: 1, birth_date: birth ? `${birth}-01-02` : null, birth_date_precision: 'exact' });
const family = (id, father_id, mother_id) => ({ id, clan_id: 1, father_id, mother_id, relationship_status: 'active', union_type: 'marriage', visibility: 'public' });
const child = (family_id, person_id, sort_order) => ({ id: family_id * 100 + person_id, family_id, person_id, sort_order, child_type: 'biological' });

// Ông Hòa (1) có con Hùng (2, 1960), Nam (3, 1965); Hùng sinh An (4, 1990); Nam cưới Hóa (5), sinh Khôi (6, 1985: lớn tuổi hơn An).
function smallGraph() {
    const { buildKinshipGraph } = require('../src/modules/genealogy/core');
    const people = [person(1, 'Hòa', 1, 1930), person(2, 'Hùng', 1, 1960), person(3, 'Nam', 1, 1965), person(4, 'An', 1, 1990), person(5, 'Hóa', 2, 1966), person(6, 'Khôi', 1, 1985)];
    const rows = { people, families: [family(1, 1, null), family(2, 2, null), family(3, 3, 5)], children: [child(1, 2, 1), child(1, 3, 2), child(2, 4, 1), child(3, 6, 1)] };
    return { people: new Map(people.map((item) => [item.id, item])), kinship: buildKinshipGraph(rows), region: null };
}

test('kinshipReason: chú, thím, em họ, ông nội; quan hệ trực tiếp thì không giải thích', () => {
    const graph = smallGraph();
    const reason = (pathNodes, viewerId = 4) => kinshipReason({ graph, pathNodes, viewerId });
    assert.equal(reason([4, 2, 3]), 'Gọi là chú vì Nam là em trai của Hùng (cha của bạn).');
    assert.equal(reason([4, 2, 1]), 'Gọi là ông nội vì Hòa là cha của Hùng (cha của bạn).');
    assert.equal(reason([4, 2, 3, 6, 5]), 'Gọi là thím vì Hóa là vợ của Nam (chú của bạn).', 'dâu rể giải thích qua người chồng, dù đường đi qua con');
    assert.equal(reason([4, 2, 3, 6]), 'Gọi là em họ vì Khôi là con trai của Nam (chú của bạn); họ hàng xưng hô theo nhánh trên dưới, không theo tuổi.');
    assert.equal(reason([6, 3, 2, 4], 6), 'Gọi là anh họ vì An là con trai của Hùng (bác của bạn); họ hàng xưng hô theo nhánh trên dưới, không theo tuổi.');
    assert.equal(reason([3, 2, 4], 4), 'Gọi là cháu vì bạn là con trai của Hùng (anh trai của Nam).', 'người hỏi đứng cuối đường vẫn gọi là bạn');
    assert.equal(reason([4, 2]), null);
    assert.equal(kinshipReason({ graph: { people: new Map() }, pathNodes: [1, 2, 3] }), null);
});

test('người bị ẩn hoặc không có trong đồ thị: không tên, không id, không câu giải thích', () => {
    const graph = smallGraph();
    graph.people.set(2, { ...graph.people.get(2), is_hidden: true, phone: '0900' });
    const details = pathDetails([4, 2, 3, 99], { graph, viewer: { clanId: 1, role: 'member' }, viewerId: 4 });
    assert.deepEqual(details.pathPeople, [{ id: 4, name: 'An' }, { id: null, name: 'một người thân' }, { id: 3, name: 'Nam' }, { id: null, name: 'một người thân' }]);
    assert.deepEqual(details.pathNodes, [4, null, 3, null]);
    assert.equal(details.kinshipReason, undefined);
    assert.doesNotMatch(JSON.stringify(details), /Hùng|0900/);
});

test('không có đường quan hệ thì giữ nguyên câu trả lời', async () => {
    const payload = { success: true, relationshipPath: [], pathNodes: [] };
    assert.equal(await withPathDetails(payload, { clanId: 1 }), payload);
    assert.equal(await withPathDetails(null, { clanId: 1 }), null);
});

test('POST /ask: chuỗi "em trai của bố tôi" và câu "tôi và X" có đủ tên người ở giữa, chỉ gồm id và name', async () => {
    const chain = (await ask('Em trai của bố tôi là ai?', 'path-1')).body;
    assert.deepEqual(chain.pathPeople, [{ id: 101, name: 'Đinh Văn Quyết' }, { id: 10, name: 'Đinh Văn Hùng' }, { id: 12, name: 'Đinh Văn Hùng' }]);
    assert.match(chain.kinshipReason, /^Gọi là chú vì .* là em trai cùng cha khác mẹ của Đinh Văn Hùng \(cha của bạn\)\.$/);
    const compare = (await ask('Tôi với Đinh Văn Nam là gì của nhau?', 'path-2')).body;
    assert.deepEqual(compare.pathPeople.map((item) => item.name), ['Đinh Văn Quyết', 'Đinh Văn Hùng', 'Đinh Văn Hòa', 'Đinh Văn Bình', 'Đinh Văn Lâm', 'Đinh Văn Nam']);
    assert.deepEqual(compare.pathPeople.map((item) => item.id), compare.pathNodes);
    assert.doesNotMatch(JSON.stringify([chain, compare]), /0912345678|"phone"|"address"|"email"/);
});

test('thành viên thường: đường quan hệ không đi qua người chỉ thấy được khi là quản lý', async () => {
    await askProfile('Ai chưa có ảnh?'); // nạp DB giả của họ Trần Điện Bàn
    const payload = { success: true, relationshipPath: ['father', 'spouse'], pathNodes: [9, 3, 20] };
    const viewer = { clanId: DATASET.clanId, role: 'member' };
    const run = (canSeeSensitive) => engine.runWithViewer({ canSeeSensitive }, () => withPathDetails(payload, { clanId: DATASET.clanId, viewer, viewerId: 9 }));
    assert.doesNotMatch(JSON.stringify(await run(false)), /Kín|20/);
    assert.match(JSON.stringify(await run(true)), /Lê Thị Kín/);
});
