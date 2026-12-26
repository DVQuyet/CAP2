const { ARCHIVED_MEMBER_JOIN_SQL } = require('../manager/common.service');
const { batches, insertRows, updateRows } = require('./relationBatch.repository');

const FAMILY_FIELDS = [
    'father_id', 'mother_id', 'marriage_date', 'marriage_date_precision', 'relationship_status', 'ended_at',
    'ended_at_precision', 'relation_note', 'union_type', 'wife_rank', 'husband_rank', 'source_type',
    'source_note', 'visibility',
];

const defaultFamilyValue = (key) => {
    if (key === 'relationship_status') return 'active';
    if (key === 'union_type') return 'marriage';
    if (key === 'visibility') return 'public';
    if (key === 'marriage_date_precision' || key === 'ended_at_precision') return 'exact';
    return null;
};

async function lockClan(connection, clanId) {
    await connection.query('SELECT id FROM clans WHERE id = ? LIMIT 1 FOR UPDATE', [clanId]);
}

// ORDER BY id: khi dữ liệu cũ có vòng quan hệ, đời tính ra phụ thuộc thứ tự duyệt nên thứ tự hàng phải cố định.
async function readGraph(connection, clanId) {
    const [peopleRows] = await connection.query(
        `
        SELECT p.id, p.clan_id, p.display_name, p.surname, p.middle_name, p.first_name, p.gender, p.generation,
               p.birth_date, p.birth_date_precision, p.death_date, p.death_date_precision, p.is_living,
               p.source_type, MAX(a.id) AS account_id
        FROM people p
        LEFT JOIN accounts a ON a.person_id = p.id
        ${ARCHIVED_MEMBER_JOIN_SQL}
        WHERE p.clan_id = ? AND am.id IS NULL
        GROUP BY p.id
        ORDER BY p.id
        `,
        [clanId]
    );
    const [familyRows] = await connection.query(
        `
        SELECT id, clan_id, father_id, mother_id, marriage_date, marriage_date_precision, relationship_status,
               ended_at, ended_at_precision, relation_note, union_type, wife_rank, husband_rank,
               source_type, source_note, visibility
        FROM families
        WHERE clan_id = ?
        ORDER BY id
        `,
        [clanId]
    );
    const [childRows] = await connection.query(
        `
        SELECT c.family_id, c.person_id, c.sort_order, c.child_type, c.is_primary_lineage
        FROM children c
        INNER JOIN families f ON f.id = c.family_id
        WHERE f.clan_id = ?
        ORDER BY c.family_id, c.sort_order, c.id
        `,
        [clanId]
    );
    return { peopleRows, familyRows, childRows };
}

async function removeFamilies(connection, clanId, ids) {
    for (const batch of batches(ids)) {
        const idsSql = batch.map(() => '?').join(', ');
        await connection.query(`DELETE FROM children WHERE family_id IN (${idsSql})`, batch);
        await connection.query(`DELETE FROM families WHERE id IN (${idsSql}) AND clan_id = ?`, [...batch, clanId]);
    }
}

// Ghi từng gia đình theo đúng thứ tự trong bản nháp, không gom lô: cặp cha mẹ là khóa duy nhất trong dòng họ
// (uk_families_clan_spouse_pair), nên gia đình cũ phải nhả cặp trước khi gia đình khác nhận cặp đó.
async function saveFamilies(connection, clanId, original, families) {
    const idMap = new Map();
    for (const family of families) {
        if (family.id < 0) {
            const [result] = await connection.query(
                `INSERT INTO families (clan_id, ${FAMILY_FIELDS.join(', ')}) VALUES (?, ${FAMILY_FIELDS.map(() => '?').join(', ')})`,
                [clanId, ...FAMILY_FIELDS.map((key) => family[key] ?? defaultFamilyValue(key))]
            );
            idMap.set(family.id, result.insertId);
            continue;
        }
        const before = original.get(family.id);
        const changed = FAMILY_FIELDS.filter((key) => String(before?.[key] ?? '') !== String(family[key] ?? ''));
        if (!changed.length) continue;
        await connection.query(
            `UPDATE families SET ${changed.map((key) => `${key} = ?`).join(', ')} WHERE id = ? AND clan_id = ?`,
            [...changed.map((key) => family[key] ?? defaultFamilyValue(key)), family.id, clanId]
        );
    }
    return idMap;
}

async function saveChildren(connection, { removed, added, changed }) {
    for (const batch of batches(removed)) {
        const pairs = batch.map(() => '(?, ?)').join(', ');
        await connection.query(`DELETE FROM children WHERE (family_id, person_id) IN (${pairs})`, batch.flat());
    }
    await insertRows(connection,
        'INSERT INTO children (family_id, person_id, sort_order, child_type, is_primary_lineage)', added);
    await updateRows(connection, 'children', ['family_id', 'person_id'],
        ['sort_order', 'child_type', 'is_primary_lineage'], changed);
}

async function saveGenerations(connection, generationChanges) {
    for (const chunk of batches(generationChanges)) {
        await connection.query(
            `UPDATE people SET generation = CASE id ${chunk.map(() => 'WHEN ? THEN ?').join(' ')} END WHERE id IN (${chunk.map(() => '?').join(',')})`,
            [...chunk.flatMap((change) => [change.personId, change.to]), ...chunk.map((change) => change.personId)]
        );
    }
}

async function saveOverrides(connection, rows) {
    await insertRows(connection,
        `INSERT INTO genealogy_relation_overrides
         (clan_id, account_id, action, issue_code, issue_key, severity, message, person_ids, family_id, reason, source_type, source_note)`,
        rows);
}

module.exports = { lockClan, readGraph, removeFamilies, saveFamilies, saveChildren, saveGenerations, saveOverrides };
