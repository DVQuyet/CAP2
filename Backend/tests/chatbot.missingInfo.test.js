// Hồ sơ còn thiếu: ngày sinh, ảnh, ngày giỗ, quê quán. Chỉ tính người mà người hỏi thấy trên cây.
const test = require('node:test');
const assert = require('node:assert/strict');
const parser = require('../src/modules/chatbot/intentParserService');
const { describeField, describeOverview } = require('../src/modules/chatbot/missingInfoHandler');
const { DATASET, askProfile } = require('./helpers.profileClan');

const parsed = (question) => {
    const result = parser.parse(question);
    assert.equal(result.intent, 'missing_info', question);
    return result.entities;
};

test('nhận từng mục còn thiếu, có dấu và không dấu', () => {
    const cases = [
        ['Những ai chưa có ngày sinh?', 'birth'], ['nhung ai chua co ngay sinh', 'birth'], ['Bao nhiêu người chưa có ngày sinh?', 'birth'], ['Trong họ còn ai chưa có ngày sinh?', 'birth'],
        ['Những người chưa có năm sinh', 'birth_year'], ['Ai chưa có ảnh?', 'photo'], ['ai chua co hinh', 'photo'], ['Ai chưa có ảnh đại diện?', 'photo'],
        ['Ai đã mất mà chưa ghi ngày giỗ?', 'anniversary'], ['ai da mat ma chua ghi ngay gio', 'anniversary'], ['Ai chưa có ngày mất?', 'death'], ['Ai chưa ghi quê quán?', 'hometown'],
        ['Hồ sơ nào còn thiếu thông tin?', 'any'], ['ho so nao con thieu thong tin', 'any'], ['Hồ sơ của ai còn thiếu thông tin?', 'any'], ['Gia phả còn thiếu thông tin gì?', 'any'],
    ];
    for (const [question, field] of cases) assert.deepEqual(parsed(question), { field }, question);
});

test('không cướp câu giỗ, vợ chồng, đếm người, thông tin một người', () => {
    for (const question of ['Ai chưa có vợ?', 'Ai chưa có con?', 'Sắp tới có giỗ ai không?', 'Những ai đã mất?', 'Thông tin về ông Tổ', 'Ngày sinh của ông Tổ?', 'Ai chưa có anh?']) {
        assert.notEqual(parser.parse(question).intent, 'missing_info', question);
    }
});

test('"ai chua co anh" không dấu có hai cách hiểu nên hỏi lại; nói rõ là ảnh đại diện thì trả lời', async () => {
    assert.deepEqual(parsed('ai chua co anh'), { field: 'photo', unsure: true });
    const { payload } = await askProfile('ai chua co anh');
    assert.equal(payload.needsClarification, true);
    assert.deepEqual(payload.people, []);
    assert.equal(parsed(payload.suggestions[0].text).field, 'photo');
    assert.deepEqual(parsed('ai chua co anh dai dien'), { field: 'photo' });
});

test('thành viên thường: không đếm, không kể người bị ẩn; quản lý thì có', async () => {
    for (const question of ['Ai chưa có ảnh?', 'Hồ sơ nào còn thiếu thông tin?']) {
        const member = await askProfile(question);
        assert.match(member.answer, /Có 5 trong 8 .*báo người quản lý dòng họ/, question);
        assert.doesNotMatch(JSON.stringify(member.payload), /Kín|đường/, question);
        const manager = await askProfile(question, { canSeeSensitive: true });
        assert.match(manager.answer, /Có 6 trong 9 .*Lê Thị Kín.*bấm vào từng người để bổ sung/, question);
        assert.doesNotMatch(JSON.stringify(manager.payload), /đường/, question);
    }
});

test('câu nói rõ "đã mất" thì chỉ xét người đã mất, không kể người còn sống', async () => {
    for (const question of ['Ai đã mất mà chưa có ảnh?', 'ai da mat ma chua co anh dai dien', 'Những người đã khuất chưa có ảnh']) {
        const result = await askProfile(question);
        assert.match(result.answer, /Có 2 trong 3 người đã mất chưa có ảnh/, question);
        assert.deepEqual(result.people.map((item) => item.id), [1, 10], question);
    }
    assert.match((await askProfile('Ai đã mất mà chưa có quê quán?')).answer, /Cả 3 người đã mất đều đã có quê quán/);
    const unsure = (await askProfile('ai da mat ma chua co anh')).payload;
    assert.deepEqual(parsed(unsure.suggestions[0].text), { field: 'photo', deceasedOnly: true });
});

test('ngày giỗ: chỉ người đã mất; có ngày mất đầy đủ hoặc ngày giỗ âm lịch thì không thiếu', () => {
    const person = (id, extra) => ({ id, display_name: `Người ${id}`, generation: 1, is_living: 0, ...extra });
    const people = [
        person(1, { death_date: '1990-01-01', death_date_precision: 'year' }),
        person(2, { death_date: '1990-05-05', death_date_precision: 'exact' }),
        person(3, { death_anniversary_lunar: '03-10' }),
        person(4, { is_living: 1 }),
        person(5, { is_living: null }),
    ];
    const result = describeField(people, 'anniversary');
    assert.match(result.answer, /Có 1 trong 3 người đã mất/);
    assert.deepEqual(result.people.map((item) => item.id), [1]);
    assert.match(describeField([people[3]], 'anniversary').answer, /chưa ghi ai đã mất/);
});

test('tối đa 10 tên kèm số còn lại; đủ hết thì nói đủ', () => {
    const people = Array.from({ length: 13 }, (_, index) => ({ id: index + 1, display_name: `Người ${index + 1}`, generation: 2, is_living: 1, birth_date: null }));
    const result = describeField(people, 'birth', true);
    assert.match(result.answer, /Có 13 trong 13 .*Người 10 \(đời 2\) và 3 người khác\./);
    assert.equal(result.people.length, 10);
    const complete = { id: 1, display_name: 'Đủ', is_living: 1, birth_date: '1990-02-03', hometown: 'Huế', avatar_url: '/a.jpg' };
    assert.match(describeField([complete], 'birth').answer, /đều đã có ngày sinh/);
    assert.match(describeOverview([complete]).answer, /đều đã có/);
});

test('một truy vấn thêm khi cần ảnh, quê quán; ngày sinh, ngày giỗ dùng đồ thị sẵn có', async () => {
    const extraReads = (db) => db.find(/^SELECT id, .* FROM people WHERE clan_id = \? AND id IN/);
    const overview = extraReads((await askProfile('Hồ sơ nào còn thiếu thông tin?')).db);
    assert.equal(overview.length, 1);
    assert.equal(overview[0].params[0], DATASET.clanId);
    assert.ok(!overview[0].params.slice(1).includes(20), 'không đọc hồ sơ người bị ẩn');
    assert.equal(extraReads((await askProfile('Những ai chưa có ngày sinh?')).db).length, 0);
});

test('"ai đã mất mà còn thiếu thông tin" chỉ xét người đã mất', () => {
    const { parse } = require('../src/modules/chatbot/intentParserService');
    const { describeOverview } = require('../src/modules/chatbot/missingInfoHandler');
    assert.deepEqual(parse('Ai đã mất mà còn thiếu thông tin?').entities, { field: 'any', deceasedOnly: true });
    assert.deepEqual(parse('Hồ sơ nào còn thiếu thông tin?').entities, { field: 'any' });
    const people = [{ id: 1, display_name: 'Cụ An', is_living: 0 }, { id: 2, display_name: 'Anh Bình', is_living: 1 }];
    assert.match(describeOverview(people, false, true).answer, /Có 1 trong 1 hồ sơ người đã mất.*Cụ An/);
    assert.doesNotMatch(describeOverview(people, false, true).answer, /Bình/);
    assert.match(describeOverview(people, false).answer, /Có 2 trong 2 hồ sơ trên cây/);
});

test('"có ai sinh năm N còn sống/đã mất không" lọc theo còn sống, không tìm người tên "Ai Sinh"', () => {
    const { parse } = require('../src/modules/chatbot/intentParserService');
    assert.deepEqual(parse('Có ai sinh năm 1984 còn sống không').entities, { birthYear: 1984, living: true });
    assert.deepEqual(parse('Ai sinh năm 1984 đã mất?').entities, { birthYear: 1984, living: false });
    assert.deepEqual(parse('Có ai trong họ sinh năm 1984?').entities, { birthYear: 1984 });
});
