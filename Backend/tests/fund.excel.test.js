process.env.JWT_SECRET ||= 'test-secret';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createMockDb, mockRes } = require('./helpers.mockDb');
const db = require('../src/config/db');
const { rowsToWorkbookBuffer, readFirstSheetRows } = require('../src/shared/utils/workbook');
const fund = require('../src/modules/fund/fund.controller');

const user = { id: 8, role_id: 2 };
const income = { type: 'income', amount: 200, date: '2026-12-25', note: 'Thu' };
const expense = { type: 'expense', amount: 80, date: new Date('2026-12-24'), note: 'In ấn' };

function setup(failExpense = false) {
    const mock = createMockDb((sql, params) => {
        if (/SELECT p.clan_id FROM accounts/.test(sql)) return [[{ clan_id: 7 }]];
        if (/INFORMATION_SCHEMA/.test(sql)) {
            const names = ['recipient_person_id', 'recipient_note', 'paid_to_manager', 'status', 'method', 'evidence_media_id', 'target_goal'];
            return [names.map(COLUMN_NAME => ({ COLUMN_NAME }))];
        }
        if (/FROM event_contributions ec/.test(sql)) {
            return [/ec.status = 'approved'/.test(sql) ? [{ amount: 200 }] : [{ amount: 200 }, { amount: 100 }]];
        }
        if (/INSERT INTO event_costs/.test(sql) && failExpense) throw new Error('lỗi ghi chi giả lập');
        if (/^INSERT/.test(sql)) return [{ affectedRows: params[0].length || 1 }];
    });
    const getConnection = db.getConnection;
    db.getConnection = async () => ({
        ...await getConnection(),
        release: () => mock.calls.push({ sql: 'RELEASE' }),
    });
    return mock;
}

async function importRows(rows) {
    const buffer = await rowsToWorkbookBuffer([{ name: 'Quỹ', rows }]);
    const res = mockRes();
    await fund.importFundExcel({ user, file: { buffer } }, res);
    return res;
}

test('xuất Excel chỉ lấy thu chi đã duyệt và giữ bộ lọc chiến dịch', async () => {
    const mock = setup();
    const res = mockRes();
    res.setHeader = res.type = () => {};
    res.send = (buffer) => { res.buffer = buffer; };
    await fund.exportFundExcel({ user, query: { campaign_id: '50' } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(await readFirstSheetRows(res.buffer), [{ amount: 200 }]);
    const queries = mock.find(/FROM event_(contributions|costs) /);
    assert.equal(queries.length, 2);
    for (const { sql, params } of queries) {
        assert.match(sql, /status = 'approved'/);
        assert.deepEqual(params, [7, '50']);
    }
});

test('tên tệp xuất chỉ nhận số từ địa chỉ, chữ lạ không lọt vào header', async () => {
    setup();
    for (const [query, name] of [
        [{ campaign_id: '50' }, 'Bao_Cao_Chien_Dich_50.xlsx'], [{ year: '2026' }, 'Bao_Cao_Nam_2026.xlsx'], [{}, 'Bao_Cao_Nam_Tat_Ca.xlsx'],
        [{ campaign_id: '5"; filename="x.exe' }, 'Bao_Cao_Chien_Dich_0.xlsx'], [{ year: 'năm\r\nnay' }, 'Bao_Cao_Nam_Tat_Ca.xlsx'],
    ]) {
        const res = mockRes();
        const headers = {};
        res.setHeader = (key, value) => { headers[key] = value; };
        res.type = res.send = () => {};
        await fund.exportFundExcel({ user, query }, res);
        assert.equal(headers['Content-Disposition'], `attachment; filename="${name}"`);
    }
});

test('nhập theo lô trong một transaction, không tính dòng bị bỏ', async () => {
    const mock = setup();
    const res = await importRows([income, { type: 'other' }, expense, { ...income, amount: '150' }]);
    assert.equal(res.statusCode, 200);
    assert.match(res.body.message, / 3 dòng/);
    const writes = mock.find(/^(BEGIN|INSERT|COMMIT|ROLLBACK|RELEASE)/);
    assert.deepEqual(writes.map(c => c.sql.split(' ')[0]), ['BEGIN', 'INSERT', 'INSERT', 'COMMIT', 'RELEASE']);
    assert.deepEqual(writes[1].params[0].map(row => row.slice(0, 2)), [[7, 200], [7, 150]]);
    assert.equal(writes[2].params[0][0][3], 'In ấn');
});

test('file nhiều dòng được chia lô trong cùng một transaction', async () => {
    const mock = setup();
    const res = await importRows(Array(501).fill(income));
    assert.equal(res.statusCode, 200);
    assert.match(res.body.message, / 501 dòng/);
    const batches = mock.find(/^INSERT INTO event_contributions/);
    assert.deepEqual(batches.map(c => c.params[0].length), [250, 250, 1]);
    assert.equal(mock.find(/^BEGIN/).length, 1);
    assert.equal(mock.find(/^COMMIT/).length, 1);
});

test('số tiền, ngày hoặc nội dung chi sai ở cuối file đều bị từ chối trước khi ghi', async () => {
    for (const invalid of [
        { ...income, amount: -10 }, { ...income, amount: 'abc' }, { ...income, date: '2026-02-30' },
        { ...expense, note: ' ' }, { ...expense, category: 'a'.repeat(101) },
    ]) {
        const mock = setup();
        const res = await importRows([income, invalid]);
        assert.equal(res.statusCode, 400);
        assert.equal(mock.find(/^(BEGIN|INSERT)/).length, 0);
    }
});

test('lỗi ghi chi sau khi ghi thu phải rollback và trả kết nối', async (t) => {
    t.mock.method(console, 'error', () => {});
    const mock = setup(true);
    const res = await importRows([income, expense]);
    assert.equal(res.statusCode, 500);
    assert.deepEqual(mock.find(/^(BEGIN|INSERT|COMMIT|ROLLBACK|RELEASE)/).map(c => c.sql.split(' ')[0]),
        ['BEGIN', 'INSERT', 'INSERT', 'ROLLBACK', 'RELEASE']);
});

test('khoản chi có ghi giờ được hiểu là giờ Việt Nam, chỉ có ngày thì giữ nguyên ngày', async () => {
    const mock = setup();
    const dates = ['2026-12-31 20:00:00', new Date('2026-12-31T20:00:00Z'), '2027-01-01T00:30', '2026-12-31', new Date('2026-12-31')];
    const res = await importRows(dates.map(date => ({ ...expense, date })));
    assert.equal(res.statusCode, 200);
    // Thời điểm ghi bằng giây Unix nên không phụ thuộc múi giờ của máy chủ hay của phiên DB.
    const at = iso => `FROM_UNIXTIME(${Date.parse(iso) / 1000})`;
    const written = mock.find(/^INSERT INTO event_costs/)[0].params[0].map(row => row[2]?.toSqlString?.() ?? row[2]);
    assert.deepEqual(written, [at('2026-12-31T13:00Z'), at('2026-12-31T13:00Z'), at('2026-12-31T17:30Z'), '2026-12-31', '2026-12-31']);
});
