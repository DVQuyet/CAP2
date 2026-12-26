// "Hồ sơ của tôi còn thiếu gì?" và "Ai chưa có cha mẹ?": đúng quyền, trừ đời đầu và dâu rể, không nhắc liên hệ.
const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeMissingParents } = require('../src/modules/chatbot/profileGapsHandler');
const { DATASET, askProfile } = require('./helpers.profileClan');

const parse = (question) => parser.parse(question);

test('nhận câu hỏi hồ sơ một người còn thiếu gì', () => {
    const own = ['Hồ sơ của tôi còn thiếu gì?', 'ho so cua toi con thieu gi', 'Tôi còn thiếu thông tin gì?', 'Hồ sơ tôi đủ chưa?', 'Hồ sơ của mình còn thiếu những gì?', 'Tôi cần bổ sung gì vào hồ sơ?'];
    for (const question of own) {
        assert.equal(parse(question).intent, 'person_gaps', question);
        assert.equal(parse(question).entities.person.self, true, question);
    }
    const other = parse('Hồ sơ của Trần Văn Vô còn thiếu gì?');
    assert.equal(other.intent, 'person_gaps');
    assert.ok(other.entities.person.names.includes('Trần Văn Vô'));
});

test('câu hỏi cả gia phả vẫn là missing_info; "ai chua co ba" không dấu thì không đoán', () => {
    for (const question of ['Gia phả còn thiếu thông tin gì?', 'Hồ sơ nào còn thiếu thông tin?', 'Hồ sơ của ai còn thiếu thông tin?']) assert.equal(parse(question).intent, 'missing_info', question);
    for (const question of ['ai chua co ba', 'ai chua co ma', 'Ai chưa có bà?', 'Ai chưa có vợ?', 'Ai chưa có con?', 'Cha mẹ tôi là ai?']) assert.notEqual(parse(question).intent, 'missing_parents', question);
});

test('nhận câu thiếu cha mẹ và bên được hỏi', () => {
    const cases = [
        ['Ai chưa có cha mẹ?', 'both'], ['ai chua co cha me', 'both'], ['Ai chưa ghi tên cha, mẹ?', 'both'], ['Những ai chưa có bố mẹ?', 'both'], ['Ai chưa có ba mẹ?', 'both'], ['ai chua co ba me', 'both'],
        ['Ai chưa có mẹ?', 'mother'], ['Những ai chưa ghi tên bố?', 'father'], ['ai chua co bo', 'father'], ['Ai chưa có ba?', 'father'], ['Bao nhiêu người chưa ghi tên mẹ?', 'mother'],
    ];
    for (const [question, side] of cases) {
        assert.equal(parse(question).intent, 'missing_parents', question);
        assert.equal(parse(question).entities.side, side, question);
    }
});

test('hồ sơ của mình: nêu mục thiếu và nơi bổ sung; không nhắc liên hệ', async () => {
    const people = DATASET.people.map((row) => (row.id === 9 ? { ...row, avatar_url: null, hometown: '' } : row));
    const { answer, payload } = await askProfile('Hồ sơ của tôi còn thiếu gì?', { people });
    assert.match(answer, /còn thiếu: quê quán, ảnh\. Bạn mở trang Hồ sơ cá nhân để bổ sung quê quán, ảnh\.$/);
    assert.doesNotMatch(JSON.stringify(payload), /điện thoại|email|địa chỉ|đường/i);
    assert.deepEqual(payload.people.map((person) => person.id), [9]);
});

test('chưa nối với hồ sơ nào thì mời chọn mình', async () => {
    const { payload } = await askProfile('Hồ sơ của tôi còn thiếu gì?', { me: null });
    assert.equal(payload.needsPersonSelection, true);
});

test('hồ sơ người khác: người bị ẩn thì thành viên thường không biết gì', async () => {
    const member = await askProfile('Hồ sơ của Lê Thị Kín còn thiếu gì?');
    assert.match(member.answer, /chưa tìm thấy/);
    assert.doesNotMatch(JSON.stringify(member.payload), /Kín|còn thiếu/);
    const manager = await askProfile('Hồ sơ của Lê Thị Kín còn thiếu gì?', { canSeeSensitive: true });
    assert.match(manager.answer, /Hồ sơ của Lê Thị Kín trên cây còn thiếu: ảnh\. Bạn mở cây gia phả để bổ sung/);
});

test('thiếu cha mẹ: chia nhóm, trừ đời đầu và dâu rể, nói rõ cách tính', () => {
    const person = (id, generation, gender = 1) => ({ id, display_name: `Người ${id}`, generation, gender });
    const people = [person(1, 1), person(2, 1, 2), person(3, 2), person(4, 2, 2), person(5, 3), person(6, 3), person(7, 2)];
    const edges = [
        [1, 2, 'spouse'], [2, 1, 'spouse'], [3, 4, 'spouse'], [4, 3, 'spouse'], [1, 3, 'son'], [2, 3, 'son'], [3, 1, 'father'], [3, 2, 'mother'],
        [3, 5, 'son'], [4, 5, 'son'], [5, 3, 'father'], [5, 4, 'mother'], [3, 6, 'son'], [6, 3, 'father'],
    ];
    const adjacency = new Map(people.map(({ id }) => [id, edges.filter(([from]) => from === id).map(([, to, type]) => ({ to, type }))]));
    const graph = { people: new Map(people.map((item) => [item.id, item])), adjacency };
    const both = describeMissingParents(graph, 'both', true);
    assert.match(both.answer, /^Có 2 trong 4 người trên cây chưa ghi cha hoặc mẹ\. Chưa ghi cả cha lẫn mẹ: Người 7 \(đời 2\)\. Mới ghi cha, chưa ghi mẹ: Người 6 \(đời 3\)\. Cách tính: không kể 2 người đời đầu .* và 1 người là dâu, rể/);
    assert.deepEqual(both.people.map((item) => item.id), [7, 6]);
    const noGeneration = { ...graph, people: new Map(people.map((item) => [item.id, { ...item, generation: null }])) };
    assert.deepEqual(describeMissingParents(noGeneration, 'both').people.map((item) => item.id), [7, 6]);
    assert.deepEqual(describeMissingParents(graph, 'father').people.map((item) => item.id), [7]);
});

test('thành viên thường được báo là chỉ tính phần cây được xem', async () => {
    assert.match((await askProfile('Ai chưa có mẹ?')).answer, /Chỉ tính phần cây bạn được xem\.$/);
    assert.doesNotMatch((await askProfile('Ai chưa có mẹ?', { canSeeSensitive: true })).answer, /phần cây bạn được xem/);
});
