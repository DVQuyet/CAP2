// Mệnh (nạp âm) theo năm sinh âm lịch; từ chối câu bói toán, hợp tuổi, xem ngày.
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const parser = require('../src/modules/chatbot/intentParserService');
const { NAP_AM, napAmOf, cycleIndex } = require('../src/modules/chatbot/napAmData');
const { describeElement, describeYear, FORTUNE_ANSWER } = require('../src/modules/chatbot/birthElementHandler');
const { canChiName } = require('../src/modules/chatbot/zodiacHandler');
const { askProfile } = require('./helpers.profileClan');

const entitiesOf = (question) => {
    const parsed = parser.parse(question);
    assert.equal(parsed.intent, 'birth_element', question);
    return parsed.entities;
};

test('bảng nạp âm: 30 mục, mỗi hành 6 mục, chữ cuối đúng hành, đúng mốc đã biết', () => {
    assert.equal(NAP_AM.length, 30);
    for (const hanh of ['Kim', 'Mộc', 'Thủy', 'Hỏa', 'Thổ']) assert.equal(NAP_AM.filter((item) => item.hanh === hanh).length, 6, hanh);
    for (const item of NAP_AM) assert.ok(item.napAm.endsWith(item.hanh), item.napAm);
    const known = [[1984, 'Giáp Tý', 'Hải Trung Kim'], [1985, 'Ất Sửu', 'Hải Trung Kim'], [1990, 'Canh Ngọ', 'Lộ Bàng Thổ'], [1975, 'Ất Mão', 'Đại Khê Thủy'],
        [2000, 'Canh Thìn', 'Bạch Lạp Kim'], [1983, 'Quý Hợi', 'Đại Hải Thủy'], [1924, 'Giáp Tý', 'Hải Trung Kim']];
    for (const [year, name, napAm] of known) assert.deepEqual([canChiName(year), napAmOf(year).napAm], [name, napAm], year);
    assert.equal(cycleIndex(3), 59);
});

test('bảng nạp âm và can chi của giao diện khớp với trợ lý', async () => {
    const frontend = (file) => import(pathToFileURL(path.join(__dirname, '..', '..', 'Frontend', 'src', 'shared', file)));
    assert.deepEqual((await frontend('data/napAm.js')).NAP_AM, NAP_AM);
    const { canChiName: shownName } = await frontend('utils/canChi.js');
    for (let year = 1000; year <= 2100; year += 1) assert.equal(shownName(year), canChiName(year), year);
});

test('nhận câu hỏi mệnh, có dấu và không dấu', () => {
    for (const question of ['Tôi mệnh gì?', 'toi menh gi', 'Tôi mạng gì?', 'Tôi thuộc mệnh gì?', 'Mệnh của tôi là gì?', 'Tôi menh gì']) {
        assert.equal(entitiesOf(question).person.self, true, question);
    }
    for (const question of ['Trần Thị Mai tuổi gì mệnh gì?', 'Trần Thị Mai mệnh gì, tuổi gì?', 'Trần Thị Mai sinh năm 1984 mệnh gì?', 'Nạp âm của Trần Thị Mai là gì?']) {
        assert.equal(entitiesOf(question).person.names[0], 'Trần Thị Mai', question);
    }
    for (const question of ['Sinh năm 1984 là mệnh gì?', 'sinh nam 1984 la menh gi', '1984 là tuổi gì?', 'Người sinh năm 1984 tuổi con gì?']) {
        assert.deepEqual(entitiesOf(question), { kind: 'year', year: 1984 }, question);
    }
});

test('không cướp câu của ý định khác; "mang" không dấu không phải "mạng"', () => {
    const others = ['Chú Nam tuổi con gì?', 'Chú Nam bao nhiêu tuổi?', 'Trong họ ai tuổi Thìn?', 'Ai sinh năm 1984?', 'Xem ngày giỗ ông Tổ', 'Giỗ ông Nam mang gì?', 'gio ong nam mang gi', 'Tết năm 2027 là ngày nào?'];
    for (const question of others) assert.notEqual(parser.parse(question).intent, 'birth_element', question);
});

test('sinh trước Tết thuộc năm âm lịch trước; chỉ ghi năm thì nói có thể lệch; thiếu năm sinh thì nói thiếu', () => {
    const person = (birth_date, birth_date_precision = 'exact') => ({ display_name: 'Trần Thị Mai', birth_date, birth_date_precision });
    // Tết Giáp Tý là 02/02/1984.
    assert.equal(describeElement(person('1984-02-02')), 'Trần Thị Mai sinh năm Giáp Tý (1984), mệnh Kim – Hải Trung Kim (vàng trong biển).');
    assert.match(describeElement(person('1984-02-01')), /năm Quý Hợi \(1983\), mệnh Thủy – Đại Hải Thủy.*01\/02\/1984 còn trước Tết nên tính theo năm âm lịch 1983/);
    assert.match(describeElement(person('1984-01-01', 'year')), /năm Giáp Tý \(1984\).*có thể lệch.*trước Tết năm 1984.*Quý Hợi \(1983\)/);
    assert.match(describeElement(person('1984-01-01', 'approximate')), /sinh khoảng năm Giáp Tý/);
    assert.match(describeElement(person(null)), /chưa ghi năm sinh của Trần Thị Mai/);
    assert.match(describeElement(person('1984-05-05', 'unknown'), { self: true }), /chưa ghi năm sinh của bạn/);
    assert.match(describeElement(person('1986-06-06')), /mệnh Hỏa – Lư Trung Hỏa/);
    assert.match(describeYear(2025), /Phú Đăng Hỏa, còn gọi Phúc Đăng Hỏa \(lửa ngọn đèn\)/);
});

test('câu bói toán, hợp tuổi, xem ngày: từ chối, không nêu ai', async () => {
    for (const question of ['Tôi hợp tuổi gì?', 'toi hop tuoi gi', 'Mệnh Kim hợp mệnh gì?', 'Tôi và Trần Thị Mai có hợp tuổi không?', 'Xem ngày cưới', 'Hôm nay ngày tốt không?', 'Xem bói cho tôi']) {
        const { answer, people } = await askProfile(question);
        assert.equal(answer, FORTUNE_ANSWER, question);
        assert.deepEqual(people, []);
    }
});

test('ngày cưới của bố mẹ, ông bà và ngày tốt nghiệp không phải câu xem ngày', () => {
    for (const question of ['Xem ngày cưới của bố mẹ tôi', 'xem ngay cuoi cua bo me toi', 'Coi ngày cưới của ông bà nội']) {
        assert.equal(parser.parse(question).intent, 'marriage_date', question);
    }
    assert.notEqual(parser.parse('Ngày tốt nghiệp của anh Nam là khi nào?').intent, 'birth_element');
    for (const question of ['Xem ngày cưới của tôi', 'Xem ngày cưới cho con gái tôi', 'Xem ngày cưới của bố mẹ tôi có tốt không', 'Tháng này có ngày tốt nào?']) {
        assert.deepEqual(parser.parse(question).entities, { kind: 'fortune' }, question);
    }
});

test('người bị ẩn: thành viên thường không biết năm sinh, mệnh; quản lý biết', async () => {
    const member = await askProfile('Lê Thị Kín mệnh gì?');
    assert.match(member.answer, /chưa tìm thấy/);
    assert.doesNotMatch(JSON.stringify(member.payload), /Kín|1960|mệnh/);
    assert.match((await askProfile('Lê Thị Kín mệnh gì?', { canSeeSensitive: true })).answer, /Lê Thị Kín sinh năm Canh Tý \(1960\), mệnh Thổ – Bích Thượng Thổ/);
});

test('năm nay là năm con gì: theo ngày Việt Nam, trước Tết vẫn là năm âm lịch cũ', () => {
    const { describeCurrentYear } = require('../src/modules/chatbot/birthElementHandler');
    const { parse } = require('../src/modules/chatbot/intentParserService');
    const asked = [['Năm nay là năm con gì?', 0], ['nam nay la nam con gi', 0], ['Năm sau là năm gì?', 1], ['Tết năm ngoái là năm con gì', -1]];
    for (const [question, offset] of asked) assert.deepEqual(parse(question).entities, { kind: 'current_year', offset }, question);
    assert.notEqual(parse('Năm nay có giỗ ai?').intent, 'birth_element');
    assert.match(describeCurrentYear(0, new Date('2026-12-26T03:00:00Z')), /năm âm lịch 2026\) là năm Bính Ngọ \(con ngựa\).*Tết 17\/02\/2026 đến trước Tết 06\/02\/2027/);
    assert.match(describeCurrentYear(0, new Date('2027-02-05T03:00:00Z')), /còn trước Tết nên năm âm lịch vẫn là 2026, năm Bính Ngọ.*Từ Tết 06\/02\/2027 mới sang năm Đinh Mùi/);
    assert.match(describeCurrentYear(0, new Date('2027-02-05T17:30:00Z')), /năm âm lịch 2027\) là năm Đinh Mùi/, '0h30 mùng 1 giờ Việt Nam');
    assert.match(describeCurrentYear(1, new Date('2026-12-26T03:00:00Z')), /^Năm sau \(năm âm lịch 2027\) là năm Đinh Mùi/);
});

test('bia mộ khắc tuổi không phải câu xem bói; khắc tuổi, hợp tuổi vẫn từ chối', () => {
    const { parse } = require('../src/modules/chatbot/intentParserService');
    assert.notEqual(parse('Bia mộ khắc tuổi của ông nội là bao nhiêu?').entities.kind, 'fortune');
    for (const question of ['Tuổi Tý khắc tuổi nào?', 'Tuổi tôi hợp tuổi vợ không?']) assert.equal(parse(question).entities.kind, 'fortune', question);
});
