// E6: file JS Backend tối đa 400 dòng. File cũ vượt ngưỡng nằm trong scripts/file-size-allowlist.json và chỉ được giảm.
//   node scripts/check-file-size.js            thoát 1 nếu file mới >400 dòng hoặc file trong danh sách tăng
//   node scripts/check-file-size.js --update   hạ số trong danh sách khi file đã giảm, bỏ file về ≤400 (không bao giờ nâng/thêm)
//   node scripts/check-file-size.js --init     ghi danh sách lần đầu (từ chối nếu đã có)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const allowFile = path.join(__dirname, 'file-size-allowlist.json');
const LIMIT = 400;
const ROOTS = ['src', 'scripts', 'tests', 'tests-integration'];
const SINGLE_FILES = ['server.js'];

function countLines(text) {
    if (!text) return 0;
    const lines = text.split(/\r\n|\r|\n/);
    return text.endsWith('\n') ? lines.length - 1 : lines.length;
}

function listFiles() {
    const out = [...SINGLE_FILES.filter((f) => fs.existsSync(path.join(root, f)))];
    const walk = (dir) => {
        for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
            const rel = `${dir}/${entry.name}`;
            if (entry.isDirectory()) { if (entry.name !== 'node_modules') walk(rel); } else if (entry.name.endsWith('.js')) out.push(rel);
        }
    };
    ROOTS.filter((r) => fs.existsSync(path.join(root, r))).forEach(walk);
    return out.sort();
}

function measureOversize(limit = LIMIT) {
    const result = {};
    for (const file of listFiles()) {
        const n = countLines(fs.readFileSync(path.join(root, file), 'utf8'));
        if (n > limit) result[file] = n;
    }
    return result;
}

// oversize: { file: lines } hiện tại; allowed: { file: lines } cho phép. Trả lỗi và các file đã giảm.
function compare(oversize, allowed) {
    const errors = [];
    const lowered = {};
    for (const [file, n] of Object.entries(oversize)) {
        const cap = allowed[file];
        if (cap === undefined) errors.push(`${file}: ${n} dòng, vượt ${LIMIT} và không nằm trong danh sách cho phép`);
        else if (n > cap) errors.push(`${file}: ${n} dòng, danh sách cho phép ${cap} (chỉ được giảm)`);
        else if (n < cap) lowered[file] = n;
    }
    for (const file of Object.keys(allowed)) if (!(file in oversize)) lowered[file] = 0;
    return { errors, lowered };
}

function writeAllow(files) {
    const sortedFiles = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
    fs.writeFileSync(allowFile, `${JSON.stringify({ limit: LIMIT, files: sortedFiles }, null, 4)}\n`);
}

function main() {
    const out = (s) => process.stdout.write(`${s}\n`);
    const mode = process.argv[2];
    const oversize = measureOversize();
    if (mode === '--init') {
        if (fs.existsSync(allowFile)) { out('Đã có file-size-allowlist.json; dùng --update.'); process.exit(1); }
        writeAllow(oversize);
        out(`Đã ghi ${Object.keys(oversize).length} file >${LIMIT} dòng.`);
        return;
    }
    const allowed = JSON.parse(fs.readFileSync(allowFile, 'utf8')).files;
    const { errors, lowered } = compare(oversize, allowed);
    if (mode === '--update') {
        if (errors.length) { out(errors.join('\n')); out('Có file vượt: sửa trước, --update không nâng danh sách.'); process.exit(1); }
        const next = { ...allowed };
        for (const [file, n] of Object.entries(lowered)) { if (n === 0 || n <= LIMIT) delete next[file]; else next[file] = n; }
        writeAllow(next);
        out(`Đã cập nhật: còn ${Object.keys(next).length} file trong danh sách.`);
        return;
    }
    if (errors.length) { out(errors.join('\n')); out(`Kiểm tra cỡ file ĐỎ: file mới tối đa ${LIMIT} dòng, file cũ chỉ được giảm.`); process.exit(1); }
    const n = Object.keys(lowered).length;
    out(`Kiểm tra cỡ file xanh: ${Object.keys(oversize).length} file >${LIMIT} dòng, đều trong danh sách.${n ? ` ${n} file đã giảm: chạy node scripts/check-file-size.js --update.` : ''}`);
}

if (require.main === module) main();

module.exports = { countLines, compare, LIMIT };
