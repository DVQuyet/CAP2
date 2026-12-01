const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

// E7.4: cache cấp module trong modules/ phải đi qua platform/cache.js. Map rỗng khai báo ở cấp module là cache
// (bảng tra hằng như `new Map([[...]])` không bị tính). Ngoại lệ ghi rõ lý do:
const ALLOWED = {
    'chatbot/conversationMemoryService.js': 'luồng L10 đang chuyển bộ nhớ hội thoại sang DB',
    'chatbot/text/lexicon/typoCandidates.js': 'L11: bảng tra kiểu gõ VNI/Telex dựng một lần lúc nạp module, không phải cache',
};

function listJs(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return listJs(full);
        return entry.name.endsWith('.js') ? [full] : [];
    });
}

test('không còn new Map() rỗng cấp module trong src/modules ngoài danh sách cho phép', () => {
    const root = path.join(__dirname, '..', 'src', 'modules');
    const offenders = [];
    for (const file of listJs(root)) {
        const relative = path.relative(root, file).split(path.sep).join('/');
        if (ALLOWED[relative]) continue;
        const source = fs.readFileSync(file, 'utf8');
        if (/^(?:const|let|var)\s+\w+\s*=\s*new Map\(\s*\)/m.test(source)) offenders.push(relative);
    }
    assert.deepEqual(offenders, []);
});
