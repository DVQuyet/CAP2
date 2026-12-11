// Giỗ đầu (tiểu tường): parser intents/firstAnniversary.js và câu trả lời firstAnniversaryHandler.firstAnniversaryAnswer.
const test = require('node:test');
const assert = require('node:assert/strict');
const { parseFirstAnniversary } = require('../src/modules/chatbot/intents/firstAnniversary');
const intentParser = require('../src/modules/chatbot/intentParserService');
const { firstAnniversaryAnswer } = require('../src/modules/chatbot/firstAnniversaryHandler');

test('parser: giỗ đầu của cách gọi hoặc họ tên; không lẫn câu ngày giỗ thường', () => {
    const kin = parseFirstAnniversary('Giỗ đầu của ông nội là ngày nào?');
    assert.equal(kin.intent, 'first_anniversary');
    assert.equal(kin.entities.kinshipTerm, 'ông nội');
    assert.equal(parseFirstAnniversary('gio dau cua ong noi la ngay nao').intent, 'first_anniversary', 'không dấu');
    assert.ok(parseFirstAnniversary('Giỗ đầu ông Đinh Văn Hòa vào ngày nào').entities.targetName.length > 0);
    assert.equal(parseFirstAnniversary('Ngày giỗ của ông nội là ngày nào?'), null);
    assert.equal(parseFirstAnniversary('Giỗ đầu của cụ tổ là ngày nào?'), null, 'giỗ tổ không có giỗ đầu');
    assert.equal(intentParser.parse('Giỗ đầu của ông nội là ngày nào?').intent, 'first_anniversary', 'đứng trước câu ngày giỗ');
});

test('câu trả lời: một năm âm lịch sau ngày mất', () => {
    const now = new Date(2026, 9, 15);
    const hoa = { id: 3, display_name: 'Đinh Văn Hòa', is_living: 0, death_date: '1999-11-20', death_date_precision: 'exact' };
    assert.match(firstAnniversaryAnswer(hoa, now), /^Giỗ đầu của Đinh Văn Hòa là ngày 13\/10 âm lịch năm 2000, tức 08\/11\/2000 dương lịch \(đã qua\)\./);
    const recent = { ...hoa, death_date: '2026-03-01' };
    assert.match(firstAnniversaryAnswer(recent, now), /năm 2027, tức \d{2}\/\d{2}\/2027 dương lịch, còn \d+ ngày nữa/);
    const yearOnly = { ...hoa, death_date: '1950-01-01', death_date_precision: 'year', death_anniversary_lunar: '03-10' };
    assert.match(firstAnniversaryAnswer(yearOnly, now), /ngày 10\/3 âm lịch, một năm sau năm mất \(1950\)/);
    assert.match(firstAnniversaryAnswer({ ...hoa, is_living: 1 }, now), /còn sống/);
    assert.match(firstAnniversaryAnswer({ ...hoa, death_date: null }, now), /chưa ghi ngày mất/);
});
