// Chặn tái diễn thông báo không dấu ở hai controller của cây: mọi chuỗi sau `message:` phải có chữ tiếng Việt có dấu.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const FILES = ['treeLayout.controller.js', 'treeRelations.controller.js'];
const LITERAL = /message:\s*(['"`])((?:\\.|(?!\1)[^\\])*)\1/g;
const ACCENTED = /[\u00C0-\u1EF9]/; // khối Latin mở rộng chứa các chữ có dấu tiếng Việt

const messagesOf = (file) => {
    const source = fs.readFileSync(path.join(__dirname, '../src/modules/genealogy', file), 'utf8');
    return [...source.matchAll(LITERAL)].map((match) => match[2]);
};

test('thông báo của treeLayout và treeRelations đều viết có dấu, không lẫn từ kỹ thuật', () => {
    for (const file of FILES) {
        const messages = messagesOf(file);
        assert.ok(messages.length >= 4, `${file}: phải đọc được các chuỗi message`);
        for (const message of messages) {
            assert.match(message, ACCENTED, `${file}: "${message}" chưa có dấu`);
            assert.doesNotMatch(message, /\b(family|batch|Loi|Khong)\b/, `${file}: "${message}"`);
        }
    }
    assert.ok(messagesOf('treeLayout.controller.js').includes('Không lưu được bố cục cây.'));
    assert.ok(messagesOf('treeRelations.controller.js').includes('Không tìm thấy gia đình.'));
});
