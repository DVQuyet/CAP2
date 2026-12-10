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
const parseLegacy = (message) => withFlag('0', () => intentParser.parse(message));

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
    ['Đinh Văn Phúc là con ruột hay con nuôi', 'child_status', (r) => r.entities.targetName.includes('Đinh Văn Phúc')],
    ['dinh van phuc co phai con nuoi khong', 'child_status'],
    ['Con nuôi của Đinh Văn Bình là ai', 'list_children', (r) => r.entities.childFilter === 'adopted'],
    ['Con thứ hai của Đinh Văn Bình là ai', 'list_children', (r) => r.entities.order === 2],
    ['Con út của Đinh Văn Bình la ai', 'list_children', (r) => r.entities.order === 'last' && r.entities.targetName.includes('Đinh Văn Bình')],
    ['Đinh Văn Bình có mấy con trai', 'list_children', (r) => r.entities.count && r.entities.childFilter === 'son'],
    ['Ai là con của Đinh Văn Bình', 'list_children', (r) => r.entities.targetName.includes('Đinh Văn Bình')],
    ['Đinh Văn Bình có mấy vợ', 'find_spouse', (r) => r.entities.count && r.entities.spouseType === 'wife'],
    ['Đinh Thị Mai lấy ai', 'find_spouse'],
    ['Vợ lẽ của Đinh Văn Bình là ai', 'find_spouse', (r) => r.entities.rank === 'secondary'],
    ['Vợ cả của Đinh Văn Bình là ai', 'find_spouse', (r) => r.entities.rank === 'first'],
    ['Chồng của cô Út la ai', 'find_spouse', (r) => r.entities.spouseType === 'husband' && r.entities.targetName.includes('cô Út')],
    ['Ai là cha mẹ của Đinh Văn Bình', 'find_parents', (r) => r.entities.parentType === 'both'],
    ['Mẹ của Đinh Văn Bình là ai', 'find_parents', (r) => r.entities.parentType === 'mother'],
    ['ai la bo cua dinh van binh', 'find_parents', (r) => r.entities.parentType === 'father'],
    ['Đinh Văn Bình với Đinh Văn Hùng là gì của nhau', 'compare_relationship', (r) => r.entities.personAName.includes('Đinh Văn Bình')],
    ['Tôi và Đinh Văn Hùng có quan hệ gì', 'compare_relationship', (r) => r.entities.personASelf === true],
    ['Quan hệ giữa Trần Văn A và Trần Văn B', 'compare_relationship', (r) => r.entities.personAName.includes('Trần Văn A')],
    ['Tôi gọi Đinh Văn Hùng là gì', 'find_relationship', (r) => r.entities.targetName.includes('Đinh Văn Hùng')],
    ['Chồng của em gái mẹ tôi gọi là gì', 'kinship_call_term', (r) => r.entities.term === 'dượng (chồng của dì)'],
    ['vo cua anh trai toi goi la gi', 'kinship_call_term', (r) => r.entities.term === 'chị dâu'],
    ['Đinh Văn Hùng là gì của tôi', 'find_relationship', (r) => r.entities.source === 'current_member'],
    ['dinh van hung la gi cua toi', 'find_relationship'],
    ['Ai quan hệ gần nhất với tôi', 'nearest_relatives'],
    ['Trong gia phả có ai tên Lan không', 'person_exists', (r) => r.entities.rawName === 'lan'],
    ['Tìm Đinh Văn Bình', 'person_exists', (r) => r.entities.targetName.includes('Đinh Văn Bình')],
    ['tim dinh van binh', 'person_exists'],
    ['Đinh Văn Hòa mất năm nào', 'person_info', (r) => r.subtype === 'death_info' && r.entities.includes('Đinh Văn Hòa')],
    ['Trần Văn Nam sinh nam nào', 'person_info', (r) => r.subtype === 'birth_info' && r.entities.includes('Trần Văn Nam')],
    ['Quê quán của Đinh Văn Lâm ở đâu', 'person_info', (r) => r.subtype === 'hometown_info' && r.entities.includes('Đinh Văn Lâm')],
    ['Sđt cũa chu Nam', 'person_info', (r) => r.subtype === 'contact_info'],
    ['Giới thiệu về Đinh Văn Bình', 'person_info', (r) => r.subtype === 'overview'],
    ['Đinh Văn Bình là ai', 'person_info', (r) => r.subtype === 'overview'],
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
    // "bà" không phải "ba" (cha); "còn" không phải "con".
    assert.equal(parseLegacy('Ai là bà của Đinh Văn Bình').intent, 'find_parents');
    assert.notEqual(parseAccent('Ai là bà của Đinh Văn Bình').intent, 'find_parents');
    assert.equal(parseLegacy('Đinh Văn Bình có còn sống không').intent, 'list_children');
    assert.notEqual(parseAccent('Đinh Văn Bình có còn sống không').intent, 'list_children');
    // "bà già" (mẹ) không phải cha.
    assert.equal(parseAccent('Bà già của Đinh Văn Bình là ai').entities.parentType, 'mother');
    // Câu không dấu "ba cua X la ai" (cha hay bà) để parser quan hệ hỏi lại, không đoán.
    assert.notEqual(parseAccent('ba cua dinh van binh la ai').intent, 'find_parents');
    // Tên người giữ dấu: "Hòa" không bị đọc thành "hoa".
    assert.equal(parseLegacy('Trong gia phả có ai tên Hòa không').entities.rawName, 'hoa');
    assert.equal(parseAccent('Trong gia phả có ai tên Hòa không').entities.rawName, 'hòa');
    // Đuôi hỏi gõ sai thanh / thiếu dấu không dính vào tên.
    assert.deepEqual(parseAccent('Sđt cũa chu Nam').entities, ['chu Nam', 'Nam']);
});

test('L8: sai thanh vẫn hiểu khi gọi thẳng parser (không qua normalizeTyping)', () => {
    assert.equal(parseLegacy('Giổ ông nội ngày nào').intent, 'unknown');
    const accent = parseAccent('Giổ ông nội ngày nào');
    assert.equal(accent.intent, 'person_anniversary');
    assert.equal(accent.entities.kinshipTerm, 'ông nội');
    assert.equal(parseAccent('Ngày giổ của ông nội tôi là ngày nào').intent, 'person_anniversary');
});
