const { parseGedcom } = require('./gedcomParser');
const { checkAddPeople } = require('../manager/clanCapacity.service');
const repo = require('./gedcomImport.repository');
const { scorePair, confidenceOf, buildContext, MIN_SCORE } = require('./duplicates.service');

function importedRelations(families, byRef) {
    const children = [];
    const rows = families.map((family, index) => {
        const id = index + 1;
        for (const ref of family.children) {
            if (byRef.has(ref)) children.push({ family_id: id, person_id: byRef.get(ref) });
        }
        return { id, father_id: byRef.get(family.husbandRef), mother_id: byRef.get(family.wifeRef) };
    });
    return { families: rows, children };
}

// Cặp giữa bản ghi nhập và hồ sơ cùng họ, hoặc giữa hai bản ghi nhập.
// Xô lớn chỉ lấy tên chuẩn hóa giống hệt; cảnh báo nếu vẫn cần rà thủ công.
function duplicateRows(preview, existing) {
    const imported = preview.people.map((p, index) => ({ ...p, id: -(index + 1) }));
    const byRef = new Map(imported.map((p) => [p.importRef, p.id]));
    const people = [...existing, ...imported];
    const ctx = buildContext({ people, ...importedRelations(preview.families, byRef) });
    const buckets = new Map();
    function keys(p) {
        const name = ctx.normName(p.id);
        if (!name) return [];
        const words = name.split(' ');
        return ['exact:' + name, 'given:' + words.at(-1), 'surname:' + words[0] + ':' + words.at(-1)[0]];
    }
    for (const p of people) {
        for (const key of keys(p)) {
            if (!buckets.has(key)) buckets.set(key, []);
            buckets.get(key).push(p);
        }
    }
    const duplicates = [];
    for (const person of imported) {
        const pool = new Set();
        let partial = false;
        for (const key of keys(person)) {
            const group = buckets.get(key);
            if (group.length > 400) {
                partial = true;
                if (!key.startsWith('exact:')) continue;
            }
            for (const other of group.slice(0, 400)) if (other !== person) pool.add(other);
        }
        const candidates = [];
        for (const other of pool) {
            const result = scorePair(person, other, ctx);
            if (!result || result.score < MIN_SCORE) continue;
            candidates.push({ ...(other.importRef ? { importRef: other.importRef } : { id: other.id }),
                display_name: other.display_name || [other.surname, other.middle_name, other.first_name].filter(Boolean).join(' '),
                ...result, confidence: confidenceOf(result.score) });
        }
        candidates.sort((a, b) => b.score - a.score);
        if (partial || candidates.length > 20) preview.warnings.push({ line: person.line, code: 'REVIEW_DUPLICATES',
            message: 'Nhóm tên lớn, cần rà soát thêm ứng viên cho ' + person.importRef });
        if (candidates.length) duplicates.push({ importRef: person.importRef, candidates: candidates.slice(0, 20) });
    }
    return duplicates;
}

function buildPreview(buffer, clanId, parsed, snapshot) {
    const duplicates = duplicateRows(parsed, snapshot.active);
    const preview_hash = repo.previewHash(buffer, clanId, snapshot);
    return { ...parsed, clan_id: clanId, duplicates, preview_hash };
}

// Báo trước nếu tạo mới mọi người trong tệp thì vượt giới hạn gói. Chỉ là cảnh báo: gộp hoặc bỏ qua bớt vẫn nhập được,
// bước ghi mới chặn. Nằm ngoài preview_hash để đổi gói không làm bản xem trước hết hạn.
async function withPlanLimit(conn, preview) {
    const incoming = preview.people.length;
    const { ok, code, message, overBy, billing } = await checkAddPeople(conn, preview.clan_id, incoming);
    const plan_limit = {
        ok, code: code || null, incoming, over_by: overBy ?? null, plan_name: billing?.plan_name ?? null,
        person_limit: billing ? Number(billing.person_limit) : null, current_people: billing ? Number(billing.current_people) : null,
    };
    if (ok) return { ...preview, plan_limit };
    const advice = overBy ? ' Hãy gộp hoặc bỏ qua bớt người, hoặc nâng gói trước khi nhập.' : '';
    return { ...preview, plan_limit, warnings: [{ line: null, code: 'PLAN_LIMIT', message: message + advice }, ...preview.warnings] };
}

async function previewGedcom(buffer, clanId) {
    const parsed = parseGedcom(buffer);
    return repo.transaction(async conn => withPlanLimit(conn,
        buildPreview(buffer, clanId, parsed, await repo.snapshot(conn, clanId))));
}

module.exports = { previewGedcom, buildPreview };
