// Vùng xưng hô mà dòng họ đã chọn rõ trong clans.genealogy_policy (north | central | south), hoặc null.
// Khác relationshipEngine.loadClanKinshipRegion: không điền vùng mặc định, vì vùng mặc định không phải lựa chọn của dòng họ.
const { REGIONS } = require('./text/lexicon/regions');

function createClanRegionRepository(getDb = () => require('../../config/db')) {
    async function explicitRegion(clanId) {
        if (!(Number(clanId) > 0)) return null;
        try {
            const [rows] = await getDb().query('SELECT genealogy_policy FROM clans WHERE id = ? LIMIT 1', [clanId]);
            const raw = rows[0]?.genealogy_policy;
            const policy = typeof raw === 'string' ? JSON.parse(raw) : raw || {};
            return REGIONS.includes(policy?.region) ? policy.region : null;
        } catch (_) {
            return null; // thiếu cột, JSON hỏng hay DB lỗi: coi như chưa rõ vùng, chatbot sẽ hỏi lại.
        }
    }
    return { explicitRegion };
}

module.exports = { createClanRegionRepository, defaultClanRegionRepository: createClanRegionRepository() };
