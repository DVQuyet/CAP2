const { requireDbTests } = require('./guard');

requireDbTests();

// Gọi thẳng controller với DB thật, không qua HTTP: không tốn lượt đăng nhập, vẫn đi hết controller -> service -> repository.
async function callController(handler, { user, body = {}, params = {}, query = {}, file } = {}) {
    const events = [];
    const io = { to: () => ({ emit: (event, data) => events.push({ event, data }) }) };
    const res = {
        statusCode: 200,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(data) { this.body = JSON.parse(JSON.stringify(data)); return this; },
        set() { return this; },
    };
    await handler({ user, body, params, query, file, headers: {}, header: () => null, app: { locals: { io } } }, res);
    return { status: res.statusCode, body: res.body, events };
}

// Tạo nhiều người trong một dòng họ tạm, trả về { tên: id }.
async function seedPeople(db, clanId, people) {
    const rows = people.map((p) => [clanId, p.name, p.gender ?? 1, p.generation ?? 1, p.birth ?? null, 1, 2, 3]);
    await db.query(
        'INSERT INTO people (clan_id, display_name, gender, generation, birth_date, tree_x, tree_y, display_order) VALUES ?', [rows]
    );
    const [found] = await db.query('SELECT id, display_name FROM people WHERE clan_id = ?', [clanId]);
    return Object.fromEntries(found.map((row) => [row.display_name, row.id]));
}

module.exports = { callController, seedPeople };
