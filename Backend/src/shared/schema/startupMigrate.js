// RUN_MIGRATIONS_ON_START=true: chạy lúc khởi động đúng thứ tự của `npm run migrate` (scripts/migrate.js):
// database/schema/*.sql -> database/migrations/*.sql mới sau mốc -> các hàm ensure*() cũ. Mọi bước nằm trong db.allowDdl
// nên request đến cùng lúc vẫn bị DISABLE_RUNTIME_DDL chặn. runPendingMigrations tự giữ khóa, hai máy cùng khởi động không giẫm nhau.
const defaultDeps = () => ({
    ...require('../../../scripts/sqlFiles'),
    runAllSchemaEnsures: require('./registry').runAllSchemaEnsures,
});

// Không ném lỗi của file .sql ra ngoài: ghi vào sqlError để nơi gọi quyết định. File .sql lỗi thì KHÔNG chạy tiếp các
// hàm ensure (giống npm run migrate), vì schema đang dở.
async function runStartupMigrations(db, { log = () => {}, deps = {} } = {}) {
    const { runSchemaFiles, runPendingMigrations, runAllSchemaEnsures } = { ...defaultDeps(), ...deps };
    try {
        await db.allowDdl(async () => { await runSchemaFiles(db, { log }); await runPendingMigrations(db, { log }); });
    } catch (error) {
        return { sqlOk: false, sqlError: String(error?.message || error), ensureResults: [] };
    }
    const ensureResults = await db.allowDdl(() => runAllSchemaEnsures({ log }));
    return { sqlOk: true, sqlError: null, ensureResults };
}

const stdout = (line) => process.stdout.write(`${line}\n`);
const stderr = (line) => process.stderr.write(`${line}\n`);

// Dùng ở server.js. File .sql lỗi (hoặc lỗi bất ngờ) thì báo rõ và dừng tiến trình với mã 1, không chạy tiếp với schema dở.
// Hàm ensure cũ lỗi thì chỉ cảnh báo từng bước như trước.
async function runStartupMigrationsOrExit(db, { out = stdout, err = stderr, exit = (code) => process.exit(code), ...options } = {}) {
    let result;
    try {
        result = await runStartupMigrations(db, options);
    } catch (error) {
        result = { sqlOk: false, sqlError: String(error?.message || error), ensureResults: [] };
    }
    if (!result.sqlOk) {
        err(`Migrate khi khởi động lỗi, dừng máy chủ: ${result.sqlError}`);
        err('Sửa lỗi rồi chạy `npm run migrate`, hoặc bỏ RUN_MIGRATIONS_ON_START để khởi động không migrate.');
        exit(1);
        return result;
    }
    const failed = result.ensureResults.filter((item) => !item.ok);
    out(`Migrate khi khởi động: file .sql xong; ensure ${result.ensureResults.length - failed.length}/${result.ensureResults.length} bước thành công.`);
    failed.forEach((item) => err(`  ✖ ${item.label}: ${item.error}`));
    return result;
}

module.exports = { runStartupMigrations, runStartupMigrationsOrExit };
