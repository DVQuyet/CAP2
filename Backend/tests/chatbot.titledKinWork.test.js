// Lượt 22/12/2026: danh xưng ghép + tên/thứ bậc ("Bà cô Năm", "ông chú Bình", "bà thím", "ông dượng"),
// câu "X làm gì" (nghề hay việc đang làm), "Còn con thì sao?" sau "Chồng bà ấy là ai?", viết tắt "t" = tôi.
// Chạy trên dòng họ mẫu của scripts/chatbot-e2e-check.js (DB giả, không gọi Groq), người hỏi là thành viên thường.
const test = require('node:test');
const assert = require('node:assert/strict');
const { ask, DATASETS } = require('../scripts/chatbot-e2e-check');
const { parseTitledName, orderReadings } = require('../src/modules/chatbot/titledKinName');
const { ACTIVITY_QUESTION } = require('../src/modules/chatbot/intents/personActivity');
const { describeWork } = require('../src/modules/chatbot/personWork');
const { rewriteEllipsis } = require('../src/modules/chatbot/conversationFlowService');
const { collapseSelfOf } = require('../src/modules/chatbot/intents/selfOf');
const { normalizeTyping } = require('../src/modules/chatbot/typingNormalizer');
const { parse } = require('../src/modules/chatbot/intentParserService');

// Bản sao một dòng họ mẫu với clan id riêng (đồ thị đệm theo clan id), có thể thêm người/gia đình hoặc sửa người.
function variant(base, clanId, { people = [], families = [], edit = (row) => row } = {}) {
    return {
        ...base,
        clanId,
        people: [...base.people.map(edit), ...people].map((row) => ({ ...row, clan_id: clanId })),
        families: [...base.families, ...families].map((row) => ({ ...row, clan_id: clanId })),
        clan: { ...base.clan, id: clanId },
    };
}

test('tách danh xưng ghép và tên/thứ bậc, chỉ nhận ông/bà + chú/bác/cô/dì/cậu/thím/mợ/dượng', () => {
    assert.deepEqual(parseTitledName('Bà cô Năm'), { keys: ['bà cô'], kin: 'cô', nameText: 'năm', accented: true });
    assert.deepEqual(parseTitledName('ba co nam').keys, ['bà cô', 'cụ bà'], 'không dấu: "ba co" còn là bà cố');
    assert.equal(parseTitledName('bà thím Nga').kin, 'thím');
    assert.equal(parseTitledName('Bà cô Mai tôi').nameText, 'mai', 'bỏ từ tự xưng');
    for (const name of ['bà cô', 'bà nội Lan', 'chú Nam', 'Bà Mai', 'ông nội tôi']) assert.equal(parseTitledName(name), null, name);
    assert.deepEqual(orderReadings('nam', 'cô', false).map((order) => order.n), [4], '"nam" không dấu = năm (thứ bậc)');
    assert.deepEqual(orderReadings('năm', 'cô', true).map((order) => order.n), [4]);
    assert.equal(orderReadings('nam', 'cô', true).length, 0, 'gõ có dấu "Nam" là tên, không phải thứ bậc');
    assert.equal(orderReadings('út', 'chú', true)[0].kind, 'youngest');
});

test('"Bà cô Năm": người mang đúng cách gọi và đúng tên; không đoán sang người cùng tên khác cách gọi', async () => {
    assert.match((await ask('Bà cô Năm là ai?', 'bcn-1', 'accent')).body.answer, /^Trần Thị Năm: đời thứ 2/);
    assert.match((await ask('ba co nam sinh nam nao', 'bcn-2', 'accent')).body.answer, /Trần Thị Năm sinh ngày 08\/08\/1938/);
    assert.match((await ask('bà cô út là ai', 'bcn-3', 'accent')).body.answer, /^Trần Thị Năm/, 'út theo thứ tự anh chị em của ông nội');
    const dinh = (await ask('Bà cô Năm là ai?', 'bcn-4', 'dinh')).body.answer;
    assert.match(dinh, /chưa tìm thấy/);
    assert.doesNotMatch(dinh, /Đinh Văn Nam/, 'trước đây trả nhầm Đinh Văn Nam');
    assert.match((await ask('Ông chú Bình có mấy người con?', 'bcn-5', 'dinh')).body.answer, /Đinh Văn Bình có 2 con/);
    assert.match((await ask('Bà cô Mai của tôi là ai?', 'bcn-6', 'dinh')).body.answer, /^Đinh Thị Mai: đời thứ 2/);
    assert.equal(collapseSelfOf('bà cô Mai của tôi'), 'bà cô Mai tôi');
    assert.equal(collapseSelfOf('Nam của tôi'), 'Nam của tôi');
});

test('bà thím, ông dượng: vợ/chồng của anh chị em ông bà', async () => {
    assert.match((await ask('Bà thím của tôi là ai?', 'bt-1', 'dinh')).body.answer, /bà thím của bạn là: Hoàng Thị Nga/);
    assert.match((await ask('Ông dượng tôi là ai?', 'bt-2', 'dinh')).body.answer, /ông dượng của bạn là: Phạm Văn Đức/);
    assert.match((await ask('Bà thím Nga sinh năm nào?', 'bt-3', 'dinh')).body.answer, /Hoàng Thị Nga sinh ngày 06\/06\/1945/);
});

test('thành viên thường không thấy ông dượng nối bằng quan hệ nhạy cảm', async () => {
    const husband = { ...DATASETS.accent.people.find((row) => row.id === 3), id: 60, display_name: 'Lý Văn Ẩn', surname: 'Lý', middle_name: 'Văn', first_name: 'Ẩn', is_living: 1 };
    const marriage = (visibility) => ({ ...DATASETS.accent.families[0], id: 60, father_id: 60, mother_id: 5, visibility });
    DATASETS.l22Hidden = variant(DATASETS.accent, 815, { people: [husband], families: [marriage('managers')] });
    DATASETS.l22Open = variant(DATASETS.accent, 816, { people: [husband], families: [marriage('public')] });
    assert.match((await ask('Ông dượng Ẩn là ai?', 'od-1', 'l22Open')).body.answer, /^Lý Văn Ẩn/, 'quan hệ công khai thì thấy');
    for (const question of ['Ông dượng Ẩn là ai?', 'Ông dượng tôi là ai?', 'Chồng bà cô Năm là ai?']) {
        assert.doesNotMatch((await ask(question, `od-h-${question}`, 'l22Hidden')).body.answer, /Lý Văn Ẩn/, question);
    }
});

test('"X làm gì": nhận khi chủ ngữ là người, nói rõ giới hạn của cả hai cách hiểu', async () => {
    assert.deepEqual(ACTIVITY_QUESTION.match('Chú Nam làm gì').groups, { name: 'Chú Nam', now: '' });
    assert.equal(ACTIVITY_QUESTION.match('bố tôi đang làm gì').groups.now, 'now');
    assert.equal(ACTIVITY_QUESTION.match('chu nam lam gi').groups.name, 'chu nam');
    for (const question of ['Cúng giỗ cần làm gì', 'Tôi nên làm gì', 'Bố tôi cần làm gì', 'làm gì']) assert.equal(ACTIVITY_QUESTION.match(question), null, question);
    assert.equal(parse('Chú Lâm làm nghề gì?').entities.kind, 'job');
    assert.equal(parse('Chú Lâm làm gì?').entities.kind, 'activity');
    assert.match(describeWork({ name: 'A', kind: 'activity' }), /không có mục nghề nghiệp.*A làm nghề gì hay đang làm gì.*chưa có tiểu sử/);
    assert.match(describeWork({ name: 'A', kind: 'activity', now: true, bio: 'Thầy giáo' }), /không ghi việc A đang làm lúc này.*Tiểu sử của A ghi: "Thầy giáo"/);
    assert.match(describeWork({ name: 'A', kind: 'job' }), /^Gia phả không có mục nghề nghiệp riêng\./);
    assert.match((await ask('Chú Nam làm gì?', 'job-1', 'accent')).body.answer, /Trần Văn Nam làm nghề gì hay đang làm gì/);
    const plain = await ask('chu nam lam gi', 'job-2', 'accent');
    assert.equal(plain.body.needsClarification, true, 'không dấu: Nam/Năm -> hỏi lại');
    assert.match((await ask('2', 'job-2', 'accent')).body.answer, /Trần Văn Nam làm nghề gì hay đang làm gì/);
    assert.match((await ask('Cụ Thành làm gì?', 'job-3', 'dinh')).body.answer, /Tiểu sử của Đinh Công Thành ghi/);
});

test('tiểu sử trích cho câu "làm gì" vẫn che SĐT của người khác với thành viên thường', async () => {
    const bio = 'Cụ tổ. Liên hệ con cháu: 0912345678.';
    DATASETS.l22Bio = variant(DATASETS.dinh, 817, { edit: (row) => (row.id === 1 ? { ...row, bio } : row) });
    const answer = (await ask('Cụ Thành làm gì?', 'bio-1', 'l22Bio')).body.answer;
    assert.match(answer, /Cụ tổ/);
    assert.doesNotMatch(answer, /0912345678/);
    assert.match(answer, /đã ẩn thông tin liên hệ/);
});

test('"Còn con thì sao?" sau "Chồng bà ấy là ai?" hỏi con của người đó', async () => {
    const memory = { lastQuestion: 'Chồng Đinh Thị Mai là ai?', lastFocusText: 'Đinh Thị Mai' };
    assert.equal(rewriteEllipsis('Còn con thì sao?', memory).message, 'con của Đinh Thị Mai là ai?');
    assert.equal(rewriteEllipsis('Còn con thì sao?', { lastQuestion: 'Vợ của Đinh Văn Lâm là ai?' }).message, 'con của Đinh Văn Lâm là ai?');
    for (const [question, expected] of [['Bà cô Mai sinh năm nào?', /1935/], ['Chồng bà ấy là ai?', /Phạm Văn Đức/], ['Còn con thì sao?', /con của Đinh Thị Mai là: Phạm Minh Tuấn/]]) {
        assert.match((await ask(question, 'conv-l22', 'dinh')).body.answer, expected, question);
    }
});

test('viết tắt "t" = tôi chỉ sau cách gọi hoặc "của", không đụng tên viết hoa', () => {
    assert.equal(normalizeTyping('bố t sinh năm bn'), 'bố tôi sinh năm bao nhiêu');
    assert.equal(normalizeTyping('ck của bà cô t là ai'), 'chồng của bà cô tôi là ai');
    for (const text of ['Anh T là ai', 'Đinh Văn T là ai', 'con t có mấy đứa']) assert.equal(normalizeTyping(text), text);
});
