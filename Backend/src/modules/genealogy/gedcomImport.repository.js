const { createHash } = require('node:crypto');
const db = require('../../config/db');
const { loadActivePeople } = require('./gedcomPreview.repository');

async function transaction(work) {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const result = await work(conn);
        await conn.commit();
        return result;
    } catch (error) {
        await conn.rollback();
        throw error;
    } finally {
        conn.release();
    }
}

const fields = ['display_name', 'surname', 'middle_name', 'first_name', 'gender', 'is_living',
    'birth_date', 'birth_date_precision', 'death_date', 'death_date_precision', 'bio'];

async function snapshot(conn, clanId, lock = false) {
    const suffix = lock ? ' FOR UPDATE' : '';
    const [people] = await conn.query(`SELECT p.*, CAST(p.birth_date AS CHAR) AS birth_date, CAST(p.death_date AS CHAR) AS death_date FROM people p WHERE clan_id = ? ORDER BY id` + suffix, [clanId]);
    const [families] = await conn.query('SELECT * FROM families WHERE clan_id = ? ORDER BY id' + suffix, [clanId]);
    const [children] = await conn.query(`SELECT c.* FROM children c JOIN families f ON f.id = c.family_id
        WHERE f.clan_id = ? ORDER BY c.id` + suffix, [clanId]);
    const active = await loadActivePeople(clanId, conn);
    return { people, families, children, active };
}

function previewHash(buffer, clanId, snapshot) {
    return createHash('sha256').update(buffer).update(JSON.stringify([clanId, snapshot])).digest('hex');
}

async function reserve(conn, clanId, userId, key, digest) {
    await conn.query('SELECT id FROM clans WHERE id = ? FOR UPDATE', [clanId]);
    const [[prior]] = await conn.query('SELECT file_sha256, result_json FROM gedcom_imports WHERE clan_id = ? AND idempotency_key = ? FOR UPDATE', [clanId, key]);
    if (prior) return { prior };
    const [row] = await conn.query('INSERT INTO gedcom_imports (clan_id,user_id,idempotency_key,file_sha256) VALUES (?,?,?,?)', [clanId,userId,key,digest]);
    return { id: row.insertId };
}

async function finish(conn, result) {
    await conn.query('UPDATE gedcom_imports SET result_json = ? WHERE id = ?', [JSON.stringify(result), result.import_id]);
}

async function insertPerson(conn, clanId, values) {
    const [row] = await conn.query('INSERT INTO people SET ?', { clan_id: clanId, ...values });
    return row.insertId;
}

async function updatePerson(conn, clanId, id, values) {
    await conn.query('UPDATE people SET ? WHERE clan_id = ? AND id = ?', [values, clanId, id]);
}

async function insertFamily(conn, clanId, father, mother, family) {
    const [row] = await conn.query(`INSERT INTO families (clan_id, father_id, mother_id, marriage_date, marriage_date_precision)
        VALUES (?,?,?,?,?)`, [clanId, father, mother, family.marriage_date, family.marriage_date_precision]);
    return row.insertId;
}

async function insertChild(conn, family, child) {
    await conn.query('INSERT INTO children (family_id, person_id) VALUES (?,?)', [family, child]);
}

module.exports = { transaction, fields, snapshot, previewHash, reserve, finish, insertPerson, updatePerson, insertFamily, insertChild };
