// Parser ý định đọc chữ có dấu (bước L8, cờ CHATBOT_ACCENT_FIRST bật): mỗi câu viết có dấu, sai thanh,
// thiếu dấu vài chữ và không dấu phải ra cùng ý định; chữ khác dấu mang nghĩa khác thì không được nhận nhầm.
const test = require('node:test');
const assert = require('node:assert/strict');

const intentParser = require('../src/modules/chatbot/intentParserService');

function withFlag(flag, fn) {
    const saved = process.env.CHATBOT_ACCENT_FIRST;
    process.env.CHATBOT_ACCENT_FIRST = flag;
    try {
        return fn();
    } finally {
        if (saved === undefined) delete process.env.CHATBOT_ACCENT_FIRST;
        else process.env.CHATBOT_ACCENT_FIRST = saved;
    }
}

const parseAccent = (message) => withFlag('1', () => intentParser.parse(message));
const parseLegacy = (message) => withFlag('', () => intentParser.parse(message));

// [câu, ý định, kiểm tra thêm trên kết quả]
const SAME_INTENT = [
    ['Tôi là ai trong gia phả?', 'self_identity'],
    ['tôi la ai', 'self_identity'],
    ['toi la ai', 'self_identity'],
    ['Cho tôi xem thông tin cua tôi', 'self_identity'],
    ['Nhà thờ họ nằm ở đâu?', 'clan_info', (r) => r.entities.field === 'hall'],
    ['nha thờ họ ở đâu', 'clan_info', (r) => r.entities.field === 'hall'],
    ['Từ đường dòng họ ở chỗ nào', 'clan_info', (r) => r.entities.field === 'hall'],
    ['truong họ là ai', 'clan_info', (r) => r.entities.field === 'head'],
    ['Dòng họ có ai làm quan không', 'clan_info', (r) => r.entities.field === 'notable'],
    ['Dâu trưởng của dòng họ là ai', 'clan_info', (r) => r.entities.field === 'eldest_daughter_in_law'],
    ['Lịch sữ dòng họ thế nào', 'clan_history'],
    ['nguon goc dong ho', 'clan_history'],
    ['Xin chào', 'general_chat'],
    ['Trợ lý có thể giúp được những gì', 'general_chat', (r) => r.entities.topic === 'capabilities'],
    ['huong dan su dung', 'general_chat', (r) => r.entities.topic === 'capabilities'],
    ['Giỗ ông nội tôi vào ngày nào?', 'person_anniversary', (r) => r.entities.kinshipTerm === 'ông nội'],
    ['gio ong noi toi vao ngay nao', 'person_anniversary', (r) => r.entities.kinshipTerm === 'ông nội'],
    ['Bác Bình giỗ ngày nào', 'person_anniversary', (r) => r.entities.targetName.includes('Bác Bình')],
    ['Giỗ cụ tổ khi nào', 'person_anniversary', (r) => r.entities.source === 'clan'],
    ['Giỗ tổ là ngày nào', 'person_anniversary', (r) => r.entities.preferEvent === 'giỗ tổ'],
    ['Kỵ nhật của Trần Văn Cả năm nay là hôm nào', 'person_anniversary', (r) => r.entities.targetName.includes('Trần Văn Cả')],
    ['Hôm nay có giỗ ai không', 'events_upcoming', (r) => r.entities.window === 'today' && r.entities.kind === 'death_anniversary'],
    ['Tháng này có sinh nhật ai', 'events_upcoming', (r) => r.entities.window === 'month' && r.entities.kind === 'birthday'],
    ['sap toi co su kien gi cua dong ho', 'events_upcoming'],
    ['Họp họ năm nay tổ chức khi nào?', 'event_lookup', (r) => r.entities.keyword === 'Họp họ'],
    ['Lễ mừng thọ ông Bình vào ngày nào', 'event_lookup', (r) => r.entities.keyword === 'Lễ mừng thọ ông Bình'],
    ['Kể chuyện xưa của dòng họ', 'memories_stories'],
    ['Nhánh của ông Bình có bao nhiêu người?', 'descendant_count', (r) => r.entities.targetName.includes('ông Bình')],
    ['Ai trẻ nhất trong gia phả', 'stats_count', (r) => r.entities.metric === 'youngest_living'],
    ['Thế hệ nào nhiều người nhất', 'stats_count', (r) => r.entities.metric === 'largest_generation'],
    ['Gia phả có bao nhiêu người đã mất', 'stats_count', (r) => r.entities.metric === 'deceased_count'],
    ['Đời thứ 3 có bao nhiêu người', 'stats_count', (r) => r.entities.generation === 3],
    ['gia pha co bao nhieu nam va nu', 'stats_count', (r) => r.entities.metric === 'gender_count'],
    ['Dòng họ có mấy chi', 'stats_count', (r) => r.entities.metric === 'branch_count'],
    ['Trần Văn Nam sinh năm bao nhiêu', null, (r) => r.intent !== 'stats_count'],
    ['Những ai cùng thế hệ với Trần Văn Nam', 'same_generation', (r) => r.entities.targetName.includes('Trần Văn Nam')],
    ['Người cùng đời với dòng họ', 'same_generation', (r) => r.entities.source === 'clan'],
    ['Thủy tổ dòng họ là ai', 'list_ancestors', (r) => r.entities.source === 'clan'],
    ['Tổ tiên của tôi là ai', 'list_ancestors', (r) => r.entities.source === 'current_member'],
    ['Tôi thuộc đời thứ mấy', 'find_generation', (r) => r.entities.source === 'current_member'],
    ['Trần Văn Khôi thuộc đời thứ mấy', 'find_generation', (r) => r.entities.targetName.includes('Trần Văn Khôi')],
];

test('L8: câu có dấu, sai thanh, thiếu dấu và không dấu ra cùng ý định như bản cũ', () => {
    for (const [message, intent, check] of SAME_INTENT) {
        const accent = parseAccent(message);
        if (intent) assert.equal(accent.intent, intent, message);
        if (check) assert.ok(check(accent), `${message}: ${JSON.stringify(accent)}`);
        assert.equal(accent.intent, parseLegacy(message).intent, `${message}: bản mới khác ý định bản cũ`);
    }
});

test('L8: chữ khác dấu mang nghĩa khác không bị nhận nhầm khi bật cờ', () => {
    // "thơ" (không thanh) khác "thờ": bản cũ bỏ dấu nên nhận là nhà thờ.
    assert.equal(parseLegacy('Nhà thơ họ ở đâu').intent, 'clan_info');
    assert.notEqual(parseAccent('Nhà thơ họ ở đâu').intent, 'clan_info');
    // "giờ" không phải "giỗ"; "lẻ" không phải "lễ".
    assert.equal(parseLegacy('thêm lịch họp chi lúc 7 giờ tối').entities.kind, 'death_anniversary');
    assert.notEqual(parseAccent('thêm lịch họp chi lúc 7 giờ tối').entities.kind, 'death_anniversary');
    assert.equal(parseLegacy('Tuần sau có ngày lẻ nào').intent, 'events_upcoming');
    assert.equal(parseAccent('Tuần sau có ngày lẻ nào').intent, 'unknown');
    // "chị" không phải "chi" (chi họ).
    assert.equal(parseLegacy('Dòng họ có bao nhiêu chị').entities.metric, 'branch_count');
    assert.notEqual(parseAccent('Dòng họ có bao nhiêu chị').entities.metric, 'branch_count');
});

test('L8: sai thanh vẫn hiểu khi gọi thẳng parser (không qua normalizeTyping)', () => {
    assert.equal(parseLegacy('Giổ ông nội ngày nào').intent, 'unknown');
    const accent = parseAccent('Giổ ông nội ngày nào');
    assert.equal(accent.intent, 'person_anniversary');
    assert.equal(accent.entities.kinshipTerm, 'ông nội');
    assert.equal(parseAccent('Ngày giổ của ông nội tôi là ngày nào').intent, 'person_anniversary');
});
