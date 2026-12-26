// Quê quán của nhiều người: theo tỉnh (biết tỉnh sáp nhập 2025), cùng quê với một người, đếm theo quê.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const parser = require('../src/modules/chatbot/intentParserService');
const { ENTRIES, provinceOf, recordedProvince } = require('../src/modules/chatbot/hometownPlace');
const { describeByPlace } = require('../src/modules/chatbot/hometownHandler');
const { loadPeopleFields } = require('../src/modules/chatbot/peopleFields.repository');
const { plainLower } = require('../src/modules/chatbot/text/vietnameseText');
const { PROVINCES } = require('../src/shared/data/vnProvinces');
const { askProfile } = require('./helpers.profileClan');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', '..', file), 'utf8').replace(/\r\n/g, '\n');

test('dữ liệu tỉnh của backend khớp nguyên văn với frontend', () => {
    const data = (text) => text.replace(/^export /gm, '').replace(/^\/\/.*\n/gm, '').replace(/\nmodule\.exports = .*\n/, '').trim();
    assert.equal(data(read('Backend/src/shared/data/vnProvinces.js')), data(read('Frontend/src/shared/data/vnProvinces.js')));
    const names = (text) => [...text.matchAll(/name: "([^"]+)"/g)].map((match) => match[1]);
    assert.deepEqual(names(read('Frontend/src/shared/data/vnProvinces.js')).slice(0, PROVINCES.length), PROVINCES.map((item) => item.name));
    assert.equal(PROVINCES.length, 34);
});

test('gõ không dấu không lẫn hai tỉnh: mỗi tên bỏ dấu chỉ ứng với một tỉnh', () => {
    const plain = ENTRIES.map((entry) => plainLower(entry.name));
    assert.equal(new Set(plain).size, plain.length);
});

test('đọc tỉnh từ câu hỏi và từ phần cuối của quê quán đã ghi', () => {
    const asked = [['Quảng Nam', 'Quảng Nam'], ['quang nam', 'Quảng Nam'], ['Quãng Nam', 'Quảng Nam'], ['tỉnh Hoà Bình', 'Hòa Bình'], ['TP. Hồ Chí Minh', 'Hồ Chí Minh'],
        ['tinh Quảng Ngãi', 'Quảng Ngãi'], ['thanh pho Huế', 'Huế'], ['tỉnh Ha Nam', 'Hà Nam'],
        ['tp hcm', 'Hồ Chí Minh'], ['Bà Rịa Vũng Tàu', 'Bà Rịa - Vũng Tàu'], ['thanh pho da nang', 'Đà Nẵng']];
    for (const [text, name] of asked) assert.equal(provinceOf(text)?.name, name, text);
    for (const text of ['Điện Bàn', 'Tĩnh Gia', 'tinh gia', '', 'Hà Năm', 'Hà Nam Ninh']) assert.equal(provinceOf(text), null, text);
    const recorded = [['Quảng Ninh, Quảng Bình', 'Quảng Bình'], ['Tĩnh Gia, Thanh Hóa, Việt Nam', 'Thanh Hóa'], ['Đức Thọ - Hà Tĩnh', 'Hà Tĩnh'], ['Hà Tĩnh', 'Hà Tĩnh'], ['Vinh, TP Huế', 'Huế']];
    for (const [text, name] of recorded) assert.equal(recordedProvince(text)?.name, name, text);
    assert.equal(recordedProvince('Làng Yên Lạc'), null);
    assert.equal(recordedProvince(null), null);
});

test('nhận câu cùng quê và đếm theo quê; câu quê của một người giữ nguyên', () => {
    for (const question of ['Ai cùng quê với tôi?', 'ai cung que voi toi', 'Tôi cùng quê với những ai?', 'Ai là đồng hương của tôi?']) {
        const parsed = parser.parse(question);
        assert.equal(parsed.intent, 'hometown_list', question);
        assert.equal(parsed.entities.person.self, true, question);
    }
    for (const question of ['Có bao nhiêu người quê Quảng Nam?', 'bao nhieu nguoi que quang nam', 'Quê Quảng Nam có mấy người?']) {
        assert.equal(provinceOf(parser.parse(question).entities.place)?.name, 'Quảng Nam', question);
    }
    for (const question of ['Quê tôi ở đâu?', 'Chú Nam quê ở đâu?', 'Quê ngoại tôi ở đâu?', 'Quê nội có mấy người?', 'Gia phả có bao nhiêu người?']) {
        assert.notEqual(parser.parse(question).intent, 'hometown_list', question);
    }
});

test('hỏi tên tỉnh mới kể thêm người ghi tên cũ và nói rõ; hỏi tên cũ thì chỉ người ghi tên cũ', async () => {
    const now = await askProfile('Những ai quê Đà Nẵng?');
    assert.match(now.answer, /ghi 1 người có quê quán ở "Đà Nẵng": Trần Văn Lực \(1950\)\. Ngoài ra có 5 người ghi quê Quảng Nam, nay thuộc Thành phố Đà Nẵng: /);
    const old = await askProfile('nhung ai que quang nam');
    assert.match(old.answer, /ghi 5 người có quê quán ở "Quảng Nam".*Quảng Nam nay thuộc Thành phố Đà Nẵng/);
    assert.doesNotMatch(old.answer, /Lực/);
    assert.match(old.answer, /1 người chưa ghi quê quán/);
});

test('tên làng, huyện: tìm trọn từ trong cả ô quê quán', async () => {
    assert.deepEqual((await askProfile('Ai quê Hội An?')).people.map((item) => item.id), [2]);
    assert.match((await askProfile('Ai quê Hội?')).answer, /ghi 1 người/);
    assert.match((await askProfile('Ai quê Hộ?')).answer, /chưa ghi ai/);
});

test('câu có dấu: tên ghi đúng dấu trước; không ai ghi đúng thì mới nhận quê ghi sai thanh, sót dấu', () => {
    const people = [{ id: 1, display_name: 'A', hometown: 'Đức Thọ, Hà Tĩnh' }, { id: 2, display_name: 'B', hometown: 'Hà Tỉnh' }, { id: 3, display_name: 'C', hometown: 'Nam Dinh' }];
    const ids = (place) => describeByPlace(people, place).people.map((item) => item.id);
    assert.deepEqual(ids('Hà Tĩnh'), [1]);
    assert.deepEqual(ids('ha tinh'), [1, 2]);
    assert.deepEqual(ids('Nam Định'), [3]);
});

test('thành viên thường không thấy người bị ẩn; quản lý thấy; không ai nhận địa chỉ', async () => {
    for (const question of ['Những ai quê Quảng Nam?', 'Ai cùng quê với tôi?', 'Có bao nhiêu người quê Quảng Nam?', 'Ai cùng quê với Lê Thị Kín?']) {
        const member = await askProfile(question);
        assert.doesNotMatch(JSON.stringify(member.payload), /Kín/, question);
        const manager = await askProfile(question, { canSeeSensitive: true });
        assert.match(manager.answer, /Kín/, question);
        assert.doesNotMatch(JSON.stringify([member.payload, manager.payload]), /đường/, question);
    }
});

test('thiếu dữ liệu: người chưa ghi quê, người hỏi chưa gắn hồ sơ', async () => {
    assert.match((await askProfile('Ai cùng quê với Trần Văn Đạt?')).answer, /chưa ghi quê quán của Trần Văn Đạt/);
    const unlinked = await askProfile('Ai cùng quê với tôi?', { me: null });
    assert.equal(unlinked.payload.needsPersonSelection, true);
});

test('chỉ thêm một truy vấn gọn có clan_id; cột liên hệ bị từ chối', async () => {
    const { db } = await askProfile('Ai cùng quê với Trần Thị Mai?');
    const extra = db.find(/hometown/);
    assert.equal(extra.length, 1);
    assert.match(extra[0].sql, /^SELECT id, hometown FROM people WHERE clan_id = \? AND id IN/);
    assert.ok(!extra[0].params.slice(1).includes(20));
    await assert.rejects(loadPeopleFields(1, [1], ['address']), /không được phép/);
});
