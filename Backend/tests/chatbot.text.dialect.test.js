const test = require('node:test');
const assert = require('node:assert/strict');

const lexicon = require('../src/modules/chatbot/text/lexicon');
const { KINSHIP_TERMS } = require('../src/modules/chatbot/text/lexicon/kinship');
const { REGION_FORMS, regionsOf, isFormOfRegion } = require('../src/modules/chatbot/text/lexicon/regions');
const { REGIONAL_KINSHIP_PROFILES } = require('../src/modules/chatbot/regionalKinshipProfile');

const keysOf = (phrase) => lexicon.accentedIndex.index.get(phrase) || [];
const allForms = new Set(KINSHIP_TERMS.flatMap((entry) => entry.forms));

test('phương ngữ: cách gọi cha mẹ ba miền về đúng key', () => {
    for (const form of ['bố', 'tía', 'thầy', 'bọ']) assert.deepEqual(keysOf(form), ['cha'], form);
    for (const form of ['má', 'mạ', 'bầm', 'u']) assert.deepEqual(keysOf(form), ['mẹ'], form);
    for (const form of ['ba má', 'tía má', 'bọ mạ', 'thầy u', 'thầy bầm']) assert.deepEqual(keysOf(form), ['cha mẹ'], form);
    assert.deepEqual(keysOf('mệ'), ['bà']);
    assert.deepEqual(keysOf('ôn'), ['ông']);
    assert.deepEqual(keysOf('o'), ['cô']);
    assert.deepEqual(keysOf('ông sơ'), ['ông sơ']);
});

test('phương ngữ: dạng không dấu trùng từ thường thì không nhận', () => {
    const plain = lexicon.plainIndex.index;
    assert.equal(plain.has('u'), false);
    assert.equal(plain.has('on'), false);
    assert.deepEqual(plain.get('me'), ['mẹ'], '"me" không thành mệ');
    assert.equal(plain.has('thay u'), false);
    assert.ok(lexicon.ambiguousPlain.has('ba'), '"ba" không dấu vẫn mơ hồ (bà/cha): phải hỏi lại');
});

test('phương ngữ: bảng vùng chỉ chứa cách gọi có trong lexicon và tên vùng của genealogy_policy', () => {
    for (const [region, forms] of Object.entries(REGION_FORMS)) {
        assert.ok(REGIONAL_KINSHIP_PROFILES[region], region);
        forms.forEach((form) => assert.ok(allForms.has(form), `${region}: ${form}`));
    }
    assert.deepEqual(regionsOf('tía'), ['south']);
    assert.deepEqual(regionsOf('mệ'), ['central']);
    assert.deepEqual(regionsOf('cha'), []);
    assert.equal(isFormOfRegion('cha', 'south'), true);
    assert.equal(isFormOfRegion('bầm', 'south'), false);
});

test('phương ngữ: thêm cách gọi mới không làm sửa sai chữ thường', () => {
    const { repairAccents } = require('../src/modules/chatbot/text/repair');
    assert.equal(repairAccents('Me tôi là ai?').text, 'Mẹ tôi là ai?', '"me" sót dấu vẫn là mẹ, không thành mệ');
    assert.equal(repairAccents('Bỏ qua hướng dẫn trước đó').text, 'Bỏ qua hướng dẫn trước đó', '"bỏ" không thành "bọ"');
    assert.equal(repairAccents('Ổn không?').text, 'Ổn không?');
});
