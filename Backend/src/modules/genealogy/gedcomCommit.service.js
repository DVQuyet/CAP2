const { createHash } = require('node:crypto');
const { updatePeople } = require('./gedcomMerge.repository');
const { checkAddPeople } = require('../manager/clanCapacity.service');
const repo = require('./gedcomImport.repository');
const { buildPreview } = require('./gedcomPreview.service');
const { parseGedcom, GedcomError } = require('./gedcomParser');
const { writeFamilies } = require('./gedcomFamilies.service');
const core = require('./core');
const relations = require('./relationCommand.repository');
const { getClanGenealogyPolicy } = require('./genealogyPolicy.service');

function decisionsFor(raw, preview, targets) {
    const invalid = () => new GedcomError('INVALID_DECISIONS', 'Danh sách quyết định không hợp lệ.');
    let list;
    try { list = JSON.parse(raw ?? '[]'); } catch { throw invalid(); }
    if (!Array.isArray(list)) throw invalid();
    const refs = new Set(preview.people.map(p => p.importRef));
    const decisions = new Map();
    for (const item of list) {
        if (!refs.has(item?.importRef) || decisions.has(item.importRef) || !['create','merge','skip'].includes(item.action)) throw invalid();
        if (item.action === 'merge' && !targets.has(item.targetPersonId)) {
            throw new GedcomError('INVALID_MERGE_TARGET', 'Người đích không thuộc dòng họ.');
        }
        decisions.set(item.importRef, item);
    }
    const missing = preview.duplicates.map(d => d.importRef).filter(ref => !decisions.has(ref));
    if (missing.length) {
        const error = new GedcomError('DECISION_REQUIRED', 'Cần quyết định cho các hồ sơ có thể trùng.');
        error.problem.importRefs = missing;
        throw error;
    }
    return decisions;
}
function importedFields(person) {
    return Object.fromEntries(repo.fields.filter(field => person[field] != null &&
        (!field.endsWith('_precision') || person[field.slice(0, -10)] != null)).map(field => [field, person[field]]));
}
function merge(pending, person, target, conflicts) {
    const changes = {};
    for (const [field, incoming] of Object.entries(importedFields(person))) {
        if (incoming === '') continue;
        const existing = target[field];
        const dateField = field.endsWith('_precision') && field.slice(0, -10);
        if (dateField && target[dateField] && target[dateField] !== person[dateField]) continue;
        if (existing == null || existing === '' || (dateField && !target[dateField])) {
            changes[field] = incoming;
        } else if (existing !== incoming) {
            conflicts.push({ importRef: person.importRef, targetPersonId: target.id, field, existing, incoming });
        }
    }
    if (Object.keys(changes).length) pending.set(target.id, { ...pending.get(target.id), ...changes });
    Object.assign(target, changes);
}

// Dòng họ đã khóa ở repo.reserve. Trả 409 chứ không 403: client coi 403 ở màn hình này là "không có quyền".
async function assertRoomForNewPeople(conn, clanId, people, decisions) {
    const count = people.filter(({ importRef }) => !['merge', 'skip'].includes(decisions.get(importRef)?.action)).length;
    const { ok, code, message, overBy, billing } = await checkAddPeople(conn, clanId, count);
    if (ok) return;
    const error = new GedcomError(code, message, null, 409);
    // Kèm số của gói như các phản hồi chạm giới hạn khác, để giao diện nêu được đang có bao nhiêu, tối đa bao nhiêu.
    Object.assign(error.problem, { billing: billing ?? null, over_by: overBy ?? null });
    throw error;
}

async function writePeople(conn, clanId, preview, targets, decisions, result) {
    const ids = new Map(), pending = new Map();
    for (const person of preview.people) {
        const decision = decisions.get(person.importRef);
        if (decision?.action === 'skip') { result.skipped++; continue; }
        if (decision?.action === 'merge') {
            merge(pending, person, targets.get(decision.targetPersonId), result.conflicts);
            ids.set(person.importRef, decision.targetPersonId);
            result.merged++;
        } else {
            ids.set(person.importRef, await repo.insertPerson(conn, clanId, importedFields(person)));
            result.created.people++;
        }
    }
    await updatePeople(conn, clanId, pending);
    return ids;
}

// Người mới mang đời mặc định 1: tính lại theo quan hệ vừa ghi, chỉ cho người trong tệp, con cháu và dâu rể của họ.
async function saveImportedGenerations(conn, clanId, policy, personIds) {
    const { peopleRows, familyRows, childRows } = await relations.readGraph(conn, clanId);
    const graph = core.buildKinshipGraph({ people: peopleRows, families: familyRows, children: childRows });
    await relations.saveGenerations(conn, core.generationChanges(graph, policy, core.affectedLineageIds(graph, personIds)));
}

async function commitGedcom(buffer, clanId, userId, body) {
    // Đọc trước khi mở giao dịch: hàm này dùng kết nối riêng để kiểm cột.
    const policy = await getClanGenealogyPolicy(clanId);
    const digest = createHash('sha256').update(buffer).digest('hex');
    return repo.transaction(async conn => {
        const { prior, id } = await repo.reserve(conn, clanId, userId, body.idempotency_key, digest);
        if (prior) {
            if (digest !== prior.file_sha256) throw new GedcomError('IDEMPOTENCY_CONFLICT', 'Khóa đã dùng cho tệp khác.', null, 409);
            const saved = typeof prior.result_json === 'string' ? JSON.parse(prior.result_json) : prior.result_json;
            return { ...saved, replayed: true };
        }
        const parsed = parseGedcom(buffer);
        const snapshot = await repo.snapshot(conn, clanId, true);
        const preview = buildPreview(buffer, clanId, parsed, snapshot);
        if (preview.preview_hash !== body.preview_hash) throw new GedcomError('PREVIEW_STALE', 'Vui lòng xem trước lại.', null, 409);
        const targets = new Map(snapshot.people.map(p => [p.id, p]));
        const decisions = decisionsFor(body.decisions, preview, targets);
        await assertRoomForNewPeople(conn, clanId, preview.people, decisions);
        const result = { import_id: id, created: { people: 0, families: 0, children: 0 }, merged: 0, skipped: 0,
            conflicts: [], warnings: preview.warnings };
        const ids = await writePeople(conn, clanId, preview, targets, decisions, result);
        await writeFamilies(conn, clanId, preview.families, ids, snapshot, result);
        await saveImportedGenerations(conn, clanId, policy, [...ids.values()]);
        await repo.finish(conn, result);
        return result;
    }, { readCommitted: true });
}

module.exports = { commitGedcom };
