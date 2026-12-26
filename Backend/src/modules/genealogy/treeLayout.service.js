const { db, parseTreeInt } = require('../manager/common.service');
const { ensureClanTreeStyleColumn, ensureTreeLayoutSettingsTable } = require('../../shared/utils/treeLayoutSettings');
const { isManager } = require('../../config/permissions');
const { withRelationTransaction } = require('./relationCommand.service');
const { reject } = require('./treeInput');
const repo = require('./treeLayout.repository');

const safeLayoutJsonParse = (value, fallback = {}) => {
    if (value == null) return fallback;
    if (typeof value === 'object') return value;
    try {
        const parsed = JSON.parse(value);
        return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : fallback;
    } catch (_) {
        return fallback;
    }
};

const normalizeLayoutPatchObject = (value) =>
    value && typeof value === 'object' && !Array.isArray(value) ? value : {};

const mergeNestedLayoutPatch = (current, patch) => {
    const next = { ...(current || {}) };
    Object.entries(normalizeLayoutPatchObject(patch)).forEach(([outerKey, innerValue]) => {
        if (!innerValue || typeof innerValue !== 'object' || Array.isArray(innerValue)) return;
        next[outerKey] = { ...(next[outerKey] || {}), ...innerValue };
    });
    return next;
};

const normalizeBatchNodeChanges = (body) => {
    const source = Array.isArray(body?.nodes)
        ? body.nodes
        : Array.isArray(body?.positions)
          ? body.positions
          : [];
    const byId = new Map();
    source.forEach((item) => {
        const personId = Number(item?.person_id ?? item?.id);
        if (!Number.isFinite(personId) || personId <= 0) return;
        byId.set(personId, {
            person_id: personId,
            tree_x: parseTreeInt(item.tree_x, 0),
            tree_y: parseTreeInt(item.tree_y, 0),
        });
    });
    return [...byId.values()];
};

async function move(personId, body, clanId) {
    const item = { person_id: personId, tree_x: parseTreeInt(body.tree_x, 0), tree_y: parseTreeInt(body.tree_y, 0) };
    const hasOrder = Object.hasOwn(body, 'display_order');
    if (hasOrder) item.display_order = parseTreeInt(body.display_order, 0);
    if (!await repo.writePositions(db, [item], hasOrder, clanId)) reject(409, 'Người này vừa được chuyển sang dòng họ khác. Hãy tải lại cây.');
    return { treeX: item.tree_x, treeY: item.tree_y };
}

// resolveManagedClanId đã lấy dòng họ của manager. Khóa giới hạn được kiểm trước khi vào đây.
// strict: có người không hợp lệ thì từ chối cả lô, ngược lại bỏ qua người đó.
async function savePositions(connection, nodes, user, clanId, strict) {
    const ids = [...new Set(nodes.map(node => node.person_id).filter(id => id > 0))];
    const people = await repo.readClans(connection, ids);
    const manager = isManager(user);
    const allowed = new Map();
    let updated = 0;
    for (const node of nodes) {
        const person = people.get(node.person_id);
        if (!person) {
            if (strict) reject(404, 'Khong tim thay nguoi trong gia pha');
            continue;
        }
        if (manager && clanId == null) {
            if (strict) reject(404, 'Khong xac dinh duoc dong ho cua manager');
            continue;
        }
        if (clanId != null && Number(person.clan_id) !== Number(clanId)) {
            if (strict) reject(403, 'Chi duoc thao tac voi nguoi trong cung dong ho');
            continue;
        }
        // PATCH people/layout đếm cả ID lặp, tọa độ cuối cùng thắng.
        updated++;
        allowed.set(node.person_id, node);
    }
    await repo.writePositions(connection, [...allowed.values()], !strict, clanId);
    return updated;
}

// Bản lưu đầy đủ thay hẳn đường nối, cỡ thẻ gửi kèm (không trộn như batch); mục không gửi thì giữ nguyên.
async function replaceSettings(connection, clanId, accountId, settings) {
    if (settings.line_routes || settings.card_sizes) {
        const current = await repo.lockSettings(connection, clanId, accountId);
        await repo.saveSettings(connection, clanId, accountId,
            settings.line_routes || safeLayoutJsonParse(current.line_routes),
            settings.card_sizes || safeLayoutJsonParse(current.card_sizes));
    }
    if (settings.tree_style) await repo.saveStyle(connection, clanId, settings.tree_style);
}

async function saveFull(clanId, user, body, people) {
    const lineRoutes = body.line_routes ?? body.lineRoutes;
    const cardSizes = body.card_sizes ?? body.cardSizes;
    const treeStyle = body.tree_style ?? body.treeStyle;
    const hasLineRoutes = lineRoutes && typeof lineRoutes === 'object' && !Array.isArray(lineRoutes);
    const hasCardSizes = cardSizes && typeof cardSizes === 'object' && !Array.isArray(cardSizes);
    const hasTreeStyle = treeStyle && typeof treeStyle === 'object' && !Array.isArray(treeStyle);
    const hasSettings = hasLineRoutes || hasCardSizes || hasTreeStyle;
    if (!people.length && !hasSettings) return null;
    const nodes = people.map(item => ({
        person_id: Number(item.id ?? item.person_id),
        tree_x: parseTreeInt(item.tree_x, 0),
        tree_y: parseTreeInt(item.tree_y, 0),
        display_order: parseTreeInt(item.display_order, 0),
    })).filter(item => Number.isFinite(item.person_id));
    const settings = {
        ...(hasLineRoutes ? { line_routes: lineRoutes } : {}),
        ...(hasCardSizes ? { card_sizes: cardSizes } : {}),
        ...(hasTreeStyle ? { tree_style: treeStyle } : {}),
    };
    const layout_saved = Boolean(clanId != null && hasSettings);
    if (layout_saved) {
        await ensureTreeLayoutSettingsTable();
        await ensureClanTreeStyleColumn();
    }
    // Vị trí ghi theo lô 400 người: lô nào lỗi thì hoàn tác hết, không để bố cục nửa cũ nửa mới.
    const updated = await withRelationTransaction(null, async connection => {
        const count = await savePositions(connection, nodes, user, clanId, false);
        if (layout_saved) await replaceSettings(connection, clanId, user?.id || null, settings);
        return count;
    });
    const layout = {
        nodes: nodes.map(({ person_id, tree_x, tree_y }) => ({ person_id, tree_x, tree_y })),
        line_routes_full: hasLineRoutes, card_sizes_full: hasCardSizes, ...settings,
    };
    return { updated, layout_saved, layout };
}

function batchLayout(body) {
    return {
        nodes: normalizeBatchNodeChanges(body),
        line_routes: normalizeLayoutPatchObject(body.line_routes ?? body.lineRoutes),
        card_sizes: normalizeLayoutPatchObject(body.card_sizes ?? body.cardSizes),
        tree_style: normalizeLayoutPatchObject(body.tree_style ?? body.treeStyle),
    };
}

async function saveBatch(clanId, user, layout) {
    const { nodes, line_routes, card_sizes, tree_style } = layout;
    const accountId = user?.id || user?.account_id || null;
    return withRelationTransaction(null, async connection => {
        const updated = await savePositions(connection, nodes, user, clanId, true);
        if (Object.keys(line_routes).length || Object.keys(card_sizes).length) {
            const current = await repo.lockSettings(connection, clanId, accountId);
            const lines = mergeNestedLayoutPatch(safeLayoutJsonParse(current.line_routes), line_routes);
            const sizes = { ...safeLayoutJsonParse(current.card_sizes), ...card_sizes };
            await repo.saveSettings(connection, clanId, accountId, lines, sizes);
        }
        if (Object.keys(tree_style).length) await repo.saveStyle(connection, clanId, tree_style);
        return updated;
    });
}

module.exports = { move, saveFull, batchLayout, saveBatch };
