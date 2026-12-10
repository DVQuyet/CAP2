// memberSearchService không còn tự bỏ dấu: khóa so khớp mức 3 đi qua text/vietnameseText.stripAll (L14 bước 4).
// Khóa mới phải giống hệt hàm cũ để kết quả tìm người không đổi; điểm theo dấu vẫn do applyAccentScore chấm.
const test = require('node:test');
const assert = require('node:assert/strict');

const { plainKey, findPersonByName } = require('../src/modules/chatbot/memberSearchService');

// Bản cũ (đã xóa khỏi src), giữ ở đây làm mốc so sánh.
const OLD_MARKS = new RegExp('[\\u0300-\\u036f]', 'g');
const oldNormalize = (value) => String(value || '')
    .normalize('NFD').replace(OLD_MARKS, '')
    .replace(/đ/g, 'd').replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();

const SAMPLES = [
    'Trần Văn Hùng', 'tran van hung', 'ĐINH CÔNG THÀNH', 'Nguyễn Thị Hoà', 'Nguyễn Thị Hòa', 'Hoa', 'Hóa',
    'Lê Thị Út', '  Phạm   Văn Cường?! ', 'Vũ Thị Sáu (bà ngoại)', 'Đỗ Thị Hóa, 1972', '', null, undefined,
    'Trần Văn Hùng'.normalize('NFD'), 'Khuê/Thủy', 'Ngô Văn Bảo-2',
];

test('plainKey giống hệt hàm bỏ dấu cũ trên mọi kiểu tên', () => {
    for (const sample of SAMPLES) assert.equal(plainKey(sample), oldNormalize(sample), JSON.stringify(sample));
});

test('findPersonByName vẫn chấm theo dấu: gõ "Hòa" chỉ lấy Hòa, gõ không dấu thì ra cả ba', () => {
    const people = [
        { id: 1, display_name: 'Nguyễn Thị Hoa', surname: 'Nguyễn', middle_name: 'Thị', first_name: 'Hoa' },
        { id: 2, display_name: 'Phạm Thị Hòa', surname: 'Phạm', middle_name: 'Thị', first_name: 'Hòa' },
        { id: 3, display_name: 'Đỗ Thị Hóa', surname: 'Đỗ', middle_name: 'Thị', first_name: 'Hóa' },
    ];
    assert.deepEqual(findPersonByName('Phạm Thị Hòa', people).map((row) => row.id), [2]);
    assert.deepEqual(findPersonByName('pham thi hoa', people).map((row) => row.id), [2]);
    assert.deepEqual(findPersonByName('Hòa', people).map((row) => row.id), [2]);
    assert.deepEqual(findPersonByName('hoa', people).map((row) => row.id).sort(), [1, 2, 3]);
});
