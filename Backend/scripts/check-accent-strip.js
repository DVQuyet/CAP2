// L14 bước 4: không thêm chỗ bỏ dấu trong src/modules/chatbot ngoài text/vietnameseText.js (CLAUDE.md, "Tiếng Việt trong chatbot").
// Đếm số dòng có dấu hiệu bỏ dấu ở mỗi file. Chỗ cũ ghi trong scripts/accent-strip-allowlist.json và chỉ được giảm.
//   node scripts/check-accent-strip.js            thoát 1 nếu file mới có chỗ bỏ dấu hoặc file trong danh sách tăng
//   node scripts/check-accent-strip.js --update   hạ số trong danh sách khi đã gỡ bớt (không bao giờ nâng/thêm)
//   node scripts/check-accent-strip.js --init     ghi danh sách lần đầu (từ chối nếu đã có)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const allowFile = path.join(__dirname, 'accent-strip-allowlist.json');
const SCAN_ROOT = 'src/modules/chatbot';
const EXEMPT = new Set(['src/modules/chatbot/text/vietnameseText.js']);
// Dấu hiệu: tách dấu NFD, gọi hàm bỏ dấu cũ, hoặc xóa khoảng ký tự dấu kết hợp (viết thoát hoặc viết thẳng).
const MARKERS = [
    /normalize\(\s*['"]NFD['"]\s*\)/,
    /\bnormalizeText\(/,
    /\bstripDiacritics\(/,
    /\\u0300-\\u036f/i,
    /̀-ͯ/,
];

const isStripLine = (line) => MARKERS.some((marker) => marker.test(line));

function listFiles(dir = SCAN_ROOT) {
    const out = [];
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
        const rel = `${dir}/${entry.name}`;
        if (entry.isDirectory()) out.push(...listFiles(rel));
        else if (entry.name.endsWith('.js') && !EXEMPT.has(rel)) out.push(rel);
    }
    return out.sort();
}

// Trả { file: số dòng có dấu hiệu bỏ dấu } cho các file có ít nhất một dòng.
function measure(files = listFiles(), read = (file) => fs.readFileSync(path.join(root, file), 'utf8')) {
    const result = {};
    for (const file of files) {
        const count = read(file).split(/\r\n|\r|\n/).filter(isStripLine).length;
        if (count) result[file] = count;
    }
    return result;
}

// found: số hiện tại; allowed: số cho phép. Trả lỗi và các file đã giảm.
function compare(found, allowed) {
    const errors = [];
    const lowered = {};
    for (const [file, count] of Object.entries(found)) {
        const cap = allowed[file];
        if (cap === undefined) errors.push(`${file}: ${count} dòng bỏ dấu; dùng text/vietnameseText (toNFC, sameAt, stripAll) thay vì bỏ dấu`);
        else if (count > cap) errors.push(`${file}: ${count} dòng bỏ dấu, danh sách cho phép ${cap} (chỉ được giảm)`);
        else if (count < cap) lowered[file] = count;
    }
    for (const file of Object.keys(allowed)) if (!(file in found)) lowered[file] = 0;
    return { errors, lowered };
}

function writeAllow(files) {
    const sorted = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(allowFile, `${JSON.stringify({ files: sorted }, null, 4)}\n`);
}

function main() {
    const out = (text) => process.stdout.write(`${text}\n`);
    const mode = process.argv[2];
    const found = measure();
    if (mode === '--init') {
        if (fs.existsSync(allowFile)) { out('Đã có accent-strip-allowlist.json; dùng --update.'); process.exit(1); }
        writeAllow(found);
        out(`Đã ghi ${Object.keys(found).length} file còn chỗ bỏ dấu.`);
        return;
    }
    const allowed = JSON.parse(fs.readFileSync(allowFile, 'utf8')).files;
    const { errors, lowered } = compare(found, allowed);
    if (errors.length) {
        errors.forEach((error) => out(`✘ ${error}`));
        process.exit(1);
    }
    const loweredCount = Object.keys(lowered).length;
    if (mode === '--update') {
        const next = { ...allowed };
        for (const [file, count] of Object.entries(lowered)) {
            if (count) next[file] = count;
            else delete next[file];
        }
        writeAllow(next);
        out(`Đã cập nhật: còn ${Object.keys(next).length} file trong danh sách.`);
        return;
    }
    const total = Object.values(found).reduce((sum, count) => sum + count, 0);
    out(`Kiểm tra bỏ dấu xanh: ${total} dòng ở ${Object.keys(found).length} file, đều trong danh sách.`
        + (loweredCount ? ` ${loweredCount} file đã giảm: chạy node scripts/check-accent-strip.js --update.` : ''));
}

if (require.main === module) main();

module.exports = { measure, compare, isStripLine };
