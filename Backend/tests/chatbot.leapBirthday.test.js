// Sinh nhật 29/02: năm không nhuận tính 28/02 như lịch (calendar/calendarRecurrence.sameDayInYear), ở mọi chỗ trợ lý nói về sinh nhật và tuổi.
const test = require('node:test');
const assert = require('node:assert/strict');
const { describeBirthday } = require('../src/modules/chatbot/personExtraHandler');
const { ageOf } = require('../src/modules/chatbot/chatbotFormat');
const { personEventDate } = require('../src/modules/chatbot/handlers/eventCommands');

const person = { display_name: 'An', is_living: 1, birth_date: '2000-02-29', birth_date_precision: 'exact' };
const at = (iso) => new Date(`${iso}T09:00:00+07:00`);

test('năm không nhuận: sinh nhật rơi vào 28/02', () => {
    assert.match(describeBirthday(person, at('2027-02-27')), /Còn 1 ngày nữa.*28\/02\/2027/);
    assert.match(describeBirthday(person, at('2027-02-28')), /^Hôm nay/);
    assert.match(describeBirthday(person, at('2026-10-15')), /28\/02\/2027/);
    assert.equal(personEventDate(person, 'birthday', at('2026-10-15')).date, '2027-02-28');
    assert.equal(ageOf(person, at('2027-02-27')).age, 26);
    assert.equal(ageOf(person, at('2027-02-28')).age, 27);
    assert.equal(ageOf(person, at('2027-03-01')).age, 27);
});

test('năm nhuận: sinh nhật vẫn là 29/02', () => {
    assert.match(describeBirthday(person, at('2028-02-28')), /Còn 1 ngày nữa.*29\/02\/2028/);
    assert.match(describeBirthday(person, at('2028-02-29')), /^Hôm nay/);
    assert.match(describeBirthday(person, at('2027-03-01')), /29\/02\/2028/, 'qua 28/02/2027 thì tính tới năm nhuận kế tiếp');
    assert.equal(personEventDate(person, 'birthday', at('2027-03-01')).date, '2028-02-29');
    assert.equal(ageOf(person, at('2028-02-28')).age, 27);
    assert.equal(ageOf(person, at('2028-02-29')).age, 28);
});
