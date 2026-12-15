// Cách nói thường ngày và ba loại câu về một người (sinh nhật, mất bao lâu, nghề, anh em khác mẹ).
const test = require('node:test');
const assert = require('node:assert');
const parser = require('../src/modules/chatbot/intentParserService');
const { normalizeTyping } = require('../src/modules/chatbot/typingNormalizer');
const { describeBirthday, describeSinceDeath, halfSiblingsOf } = require('../src/modules/chatbot/personExtraHandler');

test('cách nói khác được đổi về dạng đã hiểu', () => {
    assert.match(normalizeTyping('Nhà tôi có mấy anh em?'), /^anh chị em của tôi gồm những ai/i);
    assert.match(normalizeTyping('Kể cho tôi nghe về cụ Thành'), /^cụ Thành là ai/);
    assert.match(normalizeTyping('Bà Nga là ai trong họ?'), /^Bà Nga là ai/);
    assert.match(normalizeTyping('Bác Lâm và bố tôi ai sinh trước?'), /^ai lớn tuổi hơn, Bác Lâm hay bố tôi/i);
    assert.match(normalizeTyping('Kể về dòng họ'), /dòng họ$/);
});

test('nhận câu sinh nhật, mất bao lâu, nghề, khác mẹ', () => {
    const kinds = [
        ['Còn bao lâu nữa đến sinh nhật mẹ tôi?', 'birthday'],
        ['Ông nội mất bao lâu rồi?', 'since_death'],
        ['Bác Lâm làm nghề gì?', 'job'],
        ['Tôi có anh em cùng cha khác mẹ không?', 'half_siblings'],
    ];
    for (const [question, kind] of kinds) assert.strictEqual(parser.parse(question).entities.kind, kind, question);
    assert.strictEqual(parser.parse('Anh chị em cùng mẹ khác cha với Lan là ai?').entities.shared, 'mother');
});

const NOW = new Date(2026, 9, 15);

test('tính ngày', () => {
    const person = { display_name: 'A', is_living: 1, birth_date: '1968-09-09' };
    assert.match(describeBirthday(person, NOW), /Còn 329 ngày.*09\/09\/2027/);
    assert.match(describeBirthday({ ...person, birth_date: '1990-10-15' }, NOW), /Hôm nay/);
    assert.match(describeSinceDeath({ display_name: 'B', is_living: 0, death_date: '1999-11-20' }, NOW), /đến nay 26 năm/);
    assert.match(describeSinceDeath({ display_name: 'C', is_living: 0, death_date: '2000-01-01', death_date_precision: 'year' }, NOW), /năm 2000, đến nay khoảng 26 năm/);
});

test('anh chị em cùng cha khác mẹ', () => {
    const people = new Map([1, 2, 3, 4, 5].map((id) => [id, { id, display_name: `P${id}` }]));
    const parents = (father, mother) => [{ type: 'father', to: father }, { type: 'mother', to: mother }];
    const graph = {
        people,
        families: new Map([[10, { id: 10, father_id: 1, mother_id: 2 }], [11, { id: 11, father_id: 1, mother_id: 3 }]]),
        childrenByFamily: new Map([[10, [{ person_id: 4 }]], [11, [{ person_id: 5 }]]]),
        adjacency: new Map([[4, parents(1, 2)], [5, parents(1, 3)]]),
    };
    assert.deepStrictEqual(halfSiblingsOf(graph, 4, 'father').map((p) => p.id), [5]);
    assert.deepStrictEqual(halfSiblingsOf(graph, 4, 'mother'), []);
    assert.strictEqual(halfSiblingsOf(graph, 1, 'father'), null);
});
