const db = require('../../config/db');

async function linkTarget(personId) {
    const [[person]] = await db.query('SELECT id, clan_id FROM people WHERE id = ? LIMIT 1', [personId]);
    return person;
}

async function familyContext(familyId) {
    const [[family]] = await db.query(
        `SELECT clan_id, father_id, mother_id
         FROM (SELECT * FROM families WHERE id = ?) AS target LIMIT 1`,
        [familyId]
    );
    return family;
}

module.exports = { linkTarget, familyContext };
