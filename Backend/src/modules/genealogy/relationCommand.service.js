// Ghi quan hệ gia phả an toàn: nạp đồ thị dòng họ -> áp thay đổi lên bản nháp -> kiểm tra
// (chỉ tính vấn đề mới phát sinh) -> ghi tất cả trong một transaction, kèm tính lại đời và lưu vết xác nhận.
const { db } = require('../manager/common.service');
const repository = require('./relationCommand.repository');
const core = require('./core');
const { ensureGenealogySchema } = require('./genealogySchema.service');
const { getClanGenealogyPolicy } = require('./genealogyPolicy.service');
const { can } = require('../../config/permissions');
const { EditableTree, RelationError, failure } = require('./relationDraft');
const { normalizeSourceType, normalizeOptionalText, toIsoDate } = require('./relationFields');

const STRUCTURAL_CODES = [
    'ANCESTOR_LOOP', 'SELF_PARENT', 'MULTIPLE_BIOLOGICAL_PARENTS', 'SAME_PERSON_AS_SPOUSE',
    'SAME_GENDER_SPOUSE', 'FEMALE_AS_HUSBAND', 'MALE_AS_WIFE', 'DUPLICATE_SPOUSE_FAMILY',
];

const normalizeFlag = (value) =>
    value === true || value === 1 || value === '1' || String(value || '').toLowerCase() === 'true';

const loadClanRows = async (connection, clanId) => {
    await ensureGenealogySchema();
    const { peopleRows, familyRows, childRows } = await repository.readGraph(connection, clanId);
    return {
        people: peopleRows.map((row) => ({
            ...row,
            id: Number(row.id),
            birth_date: toIsoDate(row.birth_date),
            death_date: toIsoDate(row.death_date),
            is_living: row.is_living === null || row.is_living === undefined ? null : Number(row.is_living),
        })),
        families: familyRows.map((row) => ({
            ...row,
            id: Number(row.id),
            marriage_date: toIsoDate(row.marriage_date),
            ended_at: toIsoDate(row.ended_at),
        })),
        children: childRows.map((row) => ({
            family_id: Number(row.family_id),
            person_id: Number(row.person_id),
            sort_order: Number(row.sort_order) || 0,
            child_type: row.child_type || 'biological',
            is_primary_lineage: row.is_primary_lineage === null || row.is_primary_lineage === undefined ? null : Number(row.is_primary_lineage),
        })),
    };
};

class RelationDraft extends EditableTree {
    constructor(options) {
        super(options);
        this.connection = options.connection;
    }

    static async load(connection, clanId, options = {}) {
        // Khóa theo dòng họ để hai người sửa quan hệ cùng lúc không ghi đè nhau.
        await repository.lockClan(connection, clanId);
        const rows = await loadClanRows(connection, clanId);
        const policy = options.policy || await getClanGenealogyPolicy(clanId, connection);
        return new RelationDraft({ connection, clanId, rows, policy, now: options.now });
    }

    // ---------- Kiểm tra ----------

    scope() {
        const personIds = new Set(this.touchedPeople);
        const familyIds = new Set([...this.touchedFamilies].filter((id) => this.family(id)));
        return { personIds, familyIds };
    }

    evaluate({ force = false, allowSensitive = false, reason = null } = {}) {
        const scope = this.scope();
        const originalGraph = core.buildKinshipGraph(this.original);
        const draftGraph = this.graph();
        const scopeForOriginal = {
            personIds: scope.personIds,
            familyIds: new Set([...scope.familyIds].filter((id) => originalGraph.family(id))),
        };
        const before = core.validateGraph(originalGraph, { policy: this.policy, now: this.now, scope: scopeForOriginal });
        const after = core.validateGraph(draftGraph, { policy: this.policy, now: this.now, scope });
        const fresh = core.diffIssues(before, after);
        const { blocking, confirm, notices } = core.classifyIssues(fresh, { allowSensitive });

        const generationScope = core.affectedLineageIds(draftGraph, this.lineageSeeds);
        const generationChanges = core.generationChanges(draftGraph, this.policy, generationScope);
        const computed = core.computeGenerations(draftGraph, this.policy);
        for (const [personId, generation] of this.explicitGenerations.entries()) {
            const derived = computed.get(personId);
            const hasParents = Boolean(core.lineageParentOf(draftGraph, personId, this.policy));
            if (hasParents && derived && derived !== generation) {
                blocking.push({
                    code: 'GENERATION_DERIVED_FROM_PARENTS',
                    severity: 'error',
                    personIds: [personId],
                    message: `Đời của ${core.labelOf(draftGraph.person(personId))} được tính theo cha/mẹ (đời ${derived}), không thể đặt là đời ${generation}.`,
                });
            }
        }

        // Lỗi cấu trúc (vòng lặp, tự làm cha mẹ...) nêu trước lỗi ngày tháng.
        blocking.sort((a, b) => (STRUCTURAL_CODES.indexOf(a.code) + 1 || 99) - (STRUCTURAL_CODES.indexOf(b.code) + 1 || 99));
        const result = {
            ok: true,
            blocking,
            confirm,
            notices: [...this.notices, ...notices],
            generationChanges,
            issues: fresh,
        };
        if (blocking.length) {
            const first = blocking[0];
            return {
                ...result,
                ok: false,
                level: 'error',
                code: first.strict ? 'STRICT_KINSHIP_CONFLICT' : first.code,
                requiresConfirmation: false,
                message: blocking.length > 1
                    ? `${first.message} (và ${blocking.length - 1} vấn đề khác)`
                    : first.message,
            };
        }
        const needsReason = confirm.some((issue) => issue.severity === 'legal');
        if (confirm.length && (!force || (needsReason && !normalizeOptionalText(reason)))) {
            const lines = confirm.map((issue) => `• ${issue.message}`).join('\n');
            return {
                ...result,
                ok: false,
                level: 'warning',
                code: confirm.some((issue) => issue.severity === 'legal') ? 'HISTORICAL_RELATION_WARNING' : 'RELATION_PLAUSIBILITY_WARNING',
                requiresConfirmation: true,
                reasonRequired: needsReason,
                message: `${lines}\n${needsReason
                    ? 'Quan hệ này trái quy định hiện hành nhưng có thể là dữ liệu lịch sử (ví dụ ghi trong gia phả giấy). Nhập lý do/nguồn để lưu.'
                    : 'Bạn có chắc muốn tiếp tục lưu không?'}`,
            };
        }
        return result;
    }

    childChanges(realFamilyId) {
        const removed = [], added = [], changed = [];
        const key = (row) => `${realFamilyId(row.family_id)}:${row.person_id}`;
        const originalChildren = new Map(this.original.children.map((row) => [`${row.family_id}:${row.person_id}`, row]));
        const nextChildren = new Map(this.rows.children.map((row) => [key(row), row]));
        for (const [childKey, row] of originalChildren.entries()) {
            if (!nextChildren.has(childKey) && !this.deletedFamilies.has(row.family_id)) {
                removed.push([row.family_id, row.person_id]);
            }
        }
        for (const [childKey, row] of nextChildren.entries()) {
            const familyId = realFamilyId(row.family_id);
            const before = originalChildren.get(childKey);
            const primary = Number(row.is_primary_lineage) === 1 ? 1 : 0;
            const sortOrder = Number(row.sort_order) || 0;
            const childType = row.child_type || 'biological';
            if (!before) {
                added.push([familyId, row.person_id, sortOrder, childType, primary]);
            } else if (
                Number(before.sort_order) !== Number(row.sort_order)
                || before.child_type !== row.child_type
                || Number(before.is_primary_lineage ?? 1) !== primary
            ) {
                changed.push({
                    family_id: familyId, person_id: row.person_id, sort_order: sortOrder,
                    child_type: childType, is_primary_lineage: primary,
                });
            }
        }
        return { removed, added, changed };
    }

    // ---------- Ghi ----------

    async commit({ evaluation, accountId = null, action = 'relation_change', reason = null, sourceType = null, sourceNote = null } = {}) {
        const connection = this.connection;
        const originalFamilies = new Map(this.original.families.map((row) => [row.id, row]));
        const confirmed = evaluation?.confirm || [];
        if (confirmed.length && this.policy?.sensitiveRelationVisibility === 'managers') {
            const privateIds = new Set(confirmed.filter(issue => issue.sensitive).map(issue => issue.familyId));
            for (const family of this.rows.families) {
                if (privateIds.has(family.id)) family.visibility = 'managers';
            }
        }
        await repository.removeFamilies(connection, this.clanId, [...this.deletedFamilies]);
        const idMap = await repository.saveFamilies(connection, this.clanId, originalFamilies, this.rows.families);
        const realFamilyId = (id) => (id < 0 ? idMap.get(id) : id);
        await repository.saveChildren(connection, this.childChanges(realFamilyId));
        const generationChanges = evaluation?.generationChanges || [];
        await repository.saveGenerations(connection, generationChanges);
        const overrides = confirmed.map(issue => {
            const familyId = issue.familyId ? realFamilyId(issue.familyId) : null;
            return [
                this.clanId, accountId, action, issue.code,
                core.issueKey({ ...issue, familyId }).slice(0, 255), issue.severity, issue.message,
                JSON.stringify(issue.personIds || []), familyId, normalizeOptionalText(reason),
                normalizeSourceType(sourceType), normalizeOptionalText(sourceNote),
            ];
        });
        await repository.saveOverrides(connection, overrides);

        return {
            familyIdMap: idMap,
            realFamilyId,
            generationChanges,
            notices: evaluation?.notices || [],
        };
    }
}

const isPool = (connection) => typeof connection?.getConnection === 'function';

// Chạy fn trong transaction. Nếu đã truyền vào một kết nối đang trong transaction thì dùng luôn.
const withRelationTransaction = async (connection, fn) => {
    const base = connection || db;
    if (!isPool(base)) return fn(base);
    const conn = await base.getConnection();
    try {
        // TiDB đọc theo ảnh chụp lúc BEGIN: chờ khóa dòng họ xong vẫn thấy dữ liệu cũ và ghi đè người vừa sửa.
        // READ COMMITTED (chỉ cho transaction kế tiếp) để lần đọc sau khi có khóa thấy bản mới nhất.
        await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        return result;
    } catch (error) {
        try {
            await conn.rollback();
        } catch (_) { /* bỏ qua lỗi rollback */ }
        throw error;
    } finally {
        conn.release();
    }
};

// Đọc các tùy chọn xác nhận từ body request.
const readOverrideOptions = (body = {}, user = null, permissionScope = 'all') => ({
    force: normalizeFlag(body.forceSaveHistoricalRelation ?? body.force_save_historical_relation),
    reason: normalizeOptionalText(body.historicalOverrideReason ?? body.override_reason ?? body.relation_override_reason),
    sourceType: normalizeSourceType(body.override_source_type ?? body.source_type),
    sourceNote: normalizeOptionalText(body.override_source_note ?? body.source_note),
    accountId: user?.id || null,
    allowSensitive: permissionScope === 'all' && can(user, 'tree.viewSensitive'),
});

// Đánh giá rồi ghi; ném RelationError nếu bị chặn hoặc cần xác nhận.
const evaluateAndCommit = async (draft, options = {}, action = 'relation_change') => {
    const evaluation = draft.evaluate(options);
    if (!evaluation.ok) throw new RelationError(evaluation);
    if (options.dryRun) return { ...evaluation, dryRun: true };
    const committed = await draft.commit({
        evaluation,
        accountId: options.accountId,
        action,
        reason: options.reason,
        sourceType: options.sourceType,
        sourceNote: options.sourceNote,
    });
    return { ...evaluation, ...committed };
};

const relationResultPayload = (result) => ({
    success: false,
    ok: false,
    level: result?.level || 'error',
    code: result?.code || 'RELATION_VALIDATION_ERROR',
    requiresConfirmation: Boolean(result?.requiresConfirmation),
    reasonRequired: Boolean(result?.reasonRequired),
    message: result?.message || 'Quan hệ gia phả không hợp lệ',
    issues: (result?.blocking?.length ? result.blocking : result?.confirm || []).map(publicIssue),
});

const publicIssue = (issue) => ({
    code: issue.code,
    severity: issue.severity,
    message: issue.message,
    person_ids: issue.personIds || [],
    family_id: issue.familyId || null,
    historical: issue.historical ?? null,
    sensitive: Boolean(issue.sensitive),
});

const successExtras = (result) => ({
    notices: (result?.notices || []).map(publicIssue),
    generation_changes: (result?.generationChanges || []).map((change) => ({
        person_id: change.personId,
        from: change.from,
        to: change.to,
    })),
});

module.exports = {
    RelationDraft,
    RelationError,
    loadClanRows,
    withRelationTransaction,
    evaluateAndCommit,
    readOverrideOptions,
    relationResultPayload,
    successExtras,
    publicIssue,
    toIsoDate,
    normalizeSourceType,
    failure,
};
