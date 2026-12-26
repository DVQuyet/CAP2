// SQL đọc quan hệ gia đình của một người (vợ/chồng, con, cha mẹ) và cột bố cục cây ở bảng people.
const { db } = require('../manager/common.service');

async function listPeopleTreeLayoutColumns() {
    const [columns] = await db.query(
        `
        SELECT COLUMN_NAME
        FROM INFORMATION_SCHEMA.COLUMNS
        WHERE TABLE_SCHEMA = DATABASE()
          AND TABLE_NAME = 'people'
          AND COLUMN_NAME IN ('tree_x', 'tree_y', 'display_order')
        `
    );
    return columns;
}

async function addPeopleColumn(name, definition) {
    await db.query(`ALTER TABLE people ADD COLUMN ${name} ${definition}`);
}

async function listPeopleIds(ids) {
    const placeholders = ids.map(() => '?').join(',');
    const [rows] = await db.query(`SELECT id FROM people WHERE id IN (${placeholders})`, ids);
    return rows;
}

async function listFamiliesOfPerson(connection, personId) {
    const [familyRows] = await connection.query(
        `
        SELECT
            f.id AS family_id,
            f.clan_id,
            f.father_id,
            f.mother_id,
            CASE WHEN f.father_id = ? THEN f.mother_id ELSE f.father_id END AS spouse_id,
            sp.display_name AS spouse_display_name,
            sp.surname AS spouse_surname,
            sp.middle_name AS spouse_middle_name,
            sp.first_name AS spouse_first_name,
            sp.is_living AS spouse_is_living,
            sp.death_date AS spouse_death_date,
            f.relationship_status,
            f.union_type,
            f.wife_rank,
            f.husband_rank,
            f.marriage_date,
            f.marriage_date_precision,
            f.ended_at,
            f.ended_at_precision,
            f.relation_note,
            f.source_type,
            f.source_note,
            f.visibility
        FROM families f
        LEFT JOIN people sp
          ON sp.id = CASE WHEN f.father_id = ? THEN f.mother_id ELSE f.father_id END
        WHERE f.father_id = ? OR f.mother_id = ?
        ORDER BY f.relationship_status = 'active' DESC,
                 COALESCE(CASE WHEN f.father_id = ? THEN f.wife_rank ELSE f.husband_rank END, 255),
                 f.id DESC
        `,
        [personId, personId, personId, personId, personId]
    );
    return familyRows;
}

async function listChildrenOfFamilies(connection, familyIds) {
    const [childRows] = await connection.query(
        `
        SELECT
            c.family_id,
            c.person_id,
            c.sort_order,
            c.child_type,
            c.is_primary_lineage,
            p.display_name,
            p.surname,
            p.middle_name,
            p.first_name
        FROM children c
        INNER JOIN people p ON p.id = c.person_id
        WHERE c.family_id IN (${familyIds.map(() => '?').join(',')})
        ORDER BY c.family_id, c.sort_order, c.id
        `,
        familyIds
    );
    return childRows;
}

async function findActiveSpouseFamily(connection, clanId, personId, excludeFamilyId) {
    const [rows] = await connection.query(
        `
        SELECT
            f.id AS family_id,
            CASE WHEN f.father_id = ? THEN f.mother_id ELSE f.father_id END AS spouse_id,
            sp.display_name AS spouse_display_name,
            sp.surname AS spouse_surname,
            sp.middle_name AS spouse_middle_name,
            sp.first_name AS spouse_first_name
        FROM families f
        INNER JOIN people sp
          ON sp.id = CASE WHEN f.father_id = ? THEN f.mother_id ELSE f.father_id END
        WHERE f.clan_id = ?
          AND (f.father_id = ? OR f.mother_id = ?)
          AND f.relationship_status = 'active'
          AND (? IS NULL OR f.id <> ?)
          AND sp.id IS NOT NULL
          AND sp.is_living = 1
          AND sp.death_date IS NULL
        ORDER BY f.id DESC
        LIMIT 1
        `,
        [personId, personId, clanId, personId, personId, excludeFamilyId, excludeFamilyId]
    );
    return rows[0] || null;
}

async function listParentFamiliesOfPerson(personId) {
    const [rows] = await db.query(
        `
      SELECT c.family_id, c.child_type, c.is_primary_lineage, c.sort_order,
             f.father_id AS parent_father_id, f.mother_id AS parent_mother_id
      FROM children c
      INNER JOIN families f ON c.family_id = f.id
      WHERE c.person_id = ?
      ORDER BY c.child_type = 'biological' DESC, c.is_primary_lineage DESC, c.id ASC
    `, [personId]
    );
    return rows;
}

module.exports = {
    listPeopleTreeLayoutColumns,
    addPeopleColumn,
    listPeopleIds,
    listFamiliesOfPerson,
    listChildrenOfFamilies,
    findActiveSpouseFamily,
    listParentFamiliesOfPerson,
};
