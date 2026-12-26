// Tệp tải lên rồi bỏ dở (không dữ liệu nào dùng). Mặc định chỉ báo cáo, không xóa.
//   node scripts/media-orphans.js [--days 30]
//   node scripts/media-orphans.js --days 30 --delete --database <tên DB> --confirm <mã trong báo cáo>
// Mã xác nhận gắn với đúng danh sách tệp đã báo cáo: danh sách đổi thì phải xem báo cáo lại. Nên chạy lúc ít người dùng.
// Sao lưu bảng media_files trước khi xóa. Không chạy trong tác vụ nền.
require('../src/config/loadEnv');
const { parseArgs } = require('node:util');

const megabytes = (files) => (files.reduce((sum, file) => sum + Number(file.file_size_bytes || 0), 0) / 1048576).toFixed(1);

function report(database, days, files) {
    const lines = [`DB ${database}: ${files.length} tệp cũ hơn ${days} ngày không dữ liệu nào dùng, ${megabytes(files)} MB.`];
    const groups = {};
    for (const file of files) (groups[`${file.usage_type}, ${file.clan_id ? 'có' : 'không'} ghi dòng họ`] ||= []).push(file);
    for (const [name, group] of Object.entries(groups)) lines.push(`  ${name}: ${group.length} tệp, ${megabytes(group)} MB`);
    files.slice(0, 50).forEach((file) => lines.push(`  #${file.id} ${file.mime_type} ${file.file_size_bytes} byte, dòng họ ${file.clan_id ?? '-'}, người tải ${file.owner_account_id ?? '-'}`));
    if (files.length > 50) lines.push(`  ... và ${files.length - 50} tệp nữa: ${files.slice(50).map((file) => `#${file.id}`).join(' ')}`);
    return lines.join('\n');
}

async function main(argv, print = (text) => process.stdout.write(`${text}\n`)) {
    const { values } = parseArgs({ args: argv, options: {
        days: { type: 'string', default: '30' }, delete: { type: 'boolean', default: false },
        database: { type: 'string' }, confirm: { type: 'string' },
    } });
    const db = require('../src/config/db');
    const { confirmCode, findOrphans, deleteOrphans } = require('../src/modules/media/orphanMedia');
    const [[{ name }]] = await db.query('SELECT DATABASE() AS name');
    const days = Number(values.days);
    if (!values.delete) {
        const files = await findOrphans(days);
        print(report(name, days, files));
        print('Chỉ báo cáo, chưa xóa gì.');
        if (files.length) print(`Muốn xóa đúng các tệp trên: --days ${days} --delete --database ${name} --confirm ${confirmCode(files)}`);
        return;
    }
    if (values.database !== name || !/^\d+-[0-9a-f]{12}$/.test(values.confirm || '')) {
        throw new Error(`Muốn xóa phải ghi rõ --database ${name} --confirm <mã trong báo cáo>. Chưa xóa gì.`);
    }
    const { deleted, kept } = await deleteOrphans(days, values.confirm);
    print(`Đã xóa ${deleted} tệp trong DB ${name}.`);
    if (kept.length) print(`Giữ lại ${kept.length} tệp vừa có dữ liệu dùng tới: ${kept.map((id) => `#${id}`).join(' ')}`);
}

if (require.main === module) {
    main(process.argv.slice(2))
        .catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; })
        .finally(() => require('../src/config/db').end());
}

module.exports = { main };
