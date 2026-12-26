// "Vợ con tôi gọi bác Đại là gì?": một câu hỏi cách gọi cho nhiều người (vợ, con, con dâu, con rể) của người hỏi.
process.env.GROQ_API_KEY = '';
const test = require('node:test');
const assert = require('node:assert/strict');
const { ask } = require('../scripts/chatbot-e2e-check');
const parser = require('../src/modules/chatbot/intentParserService');

const rolesOf = (question) => parser.parse(question).entities.roles;
const answer = async (question, dataset) => (await ask(question, `ghep-${question}`, dataset)).body.answer;

test('tách đúng từng chủ thể trong câu ghép', () => {
    for (const [question, roles] of [
        ['Vợ con tôi gọi bác Đại là gì?', ['vợ', 'con']],
        ['vợ tôi và con tôi gọi chú Nam là gì', ['vợ', 'con']],
        ['vợ với các con tôi phải gọi cậu Cường là gì', ['vợ', 'con']],
        ['chồng con tôi gọi chú Nam là gì', ['chồng', 'con']],
        ['con dâu tôi gọi mẹ tôi là gì', ['con dâu']],
        ['con dâu với con rể tôi gọi dì Thủy thế nào', ['con dâu', 'con rể']],
        ['vợ chồng con tôi gọi chú Nam là gì', ['con']],
        ['vo con toi goi chu Nam la gi', ['vợ', 'con']],
        ['Con tôi gọi chú Nam là gì?', ['con']],
    ]) assert.deepEqual(rolesOf(question), roles, question);
});

test('trả lời riêng cho từng người, đúng vai', async () => {
    assert.match(await answer('Vợ con tôi gọi bác Đại là gì?', 'le'), /^Lê Văn Đại là bác của bạn, nên vợ bạn gọi theo bạn là bác; con bạn gọi Lê Văn Đại là ông bác\./);
    assert.match(await answer('vợ tôi và con tôi gọi chú Nam là gì', 'accent'), /vợ bạn gọi theo bạn là chú; con bạn gọi Trần Văn Nam là ông chú/);
    assert.match(await answer('con dâu tôi gọi mẹ tôi là gì', 'accent'), /^Phạm Thị Hòa là mẹ của bạn, nên con dâu bạn gọi theo chồng là bà nội\./);
    assert.match(await answer('con dâu tôi gọi tôi là gì', 'accent'), /^Con dâu bạn gọi theo chồng là cha\./);
});

test('hai người "và" nhau mà không hỏi cách gọi thì vẫn là câu so quan hệ', () => {
    assert.equal(parser.parse('Chú Nam và cô Út là gì').intent, 'compare_relationship');
});
