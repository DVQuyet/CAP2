const { assertTreeMutationPermission } = require('../manager/common.service');
const { assertCanManagePersonId, resolveManagedClanId } = require('../manager/managerClan.service');
const { ensurePeopleTreeLayoutColumns } = require('./familyRelation.service');
const { ensureClanTreeStyleColumn, ensureTreeLayoutSettingsTable } = require('../../shared/utils/treeLayoutSettings');
const { announceTreeChange } = require('./treeChange');
const { isDbInputError, sendDbInputError } = require('../../shared/utils/dbInputError');
const { TreeInputError } = require('./treeInput');
const service = require('./treeLayout.service');

const updatePersonPosition = async (req, res) => {
    try {
        await ensurePeopleTreeLayoutColumns();
        const personId = Number(req.params.id);
        const permission = await assertTreeMutationPermission(req, {
            action: 'move_person',
            affectedPersonIds: [personId],
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }
        const gate = await assertCanManagePersonId(req, personId);
        if (!gate.ok) return res.status(gate.status).json({ success: false, message: gate.message });
        const clanId = permission.clanId || gate.person.clan_id || null;
        const { treeX, treeY } = await service.move(personId, req.body || {}, clanId);

        const change = announceTreeChange(req, clanId, { action: 'person_position_updated', person_id: personId });

        res.json({ success: true, person_id: personId, tree_x: treeX, tree_y: treeY, ...change });
    } catch (error) {
        if (error instanceof TreeInputError) return res.status(error.status).json(error.payload);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('updatePersonPosition error:', error);
        res.status(500).json({ success: false, message: 'Không lưu được vị trí trong cây.' });
    }
};

const saveTreeLayout = async (req, res) => {
    try {
        await ensurePeopleTreeLayoutColumns();
        const people = Array.isArray(req.body?.positions)
            ? req.body.positions
            : Array.isArray(req.body?.people)
              ? req.body.people
              : [];
        const permission = await assertTreeMutationPermission(req, {
            action: 'bulk_layout',
            affectedPersonIds: people.map((item) => item.id ?? item.person_id),
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }
        const clanId = permission.scope === 'limited' ? permission.clanId : await resolveManagedClanId(req, req.body || {});
        const result = await service.saveFull(clanId, req.user, req.body || {}, people);
        if (!result) return res.json({ success: true, updated: 0 });
        const change = announceTreeChange(req, clanId, {
            action: 'tree_layout_updated',
            ...result,
            client_layout_id: req.body?.client_layout_id || req.body?.clientLayoutId || null,
        });
        res.json({ success: true, updated: result.updated, layout_saved: result.layout_saved, ...change });
    } catch (error) {
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('saveTreeLayout error:', error);
        res.status(500).json({ success: false, message: 'Không lưu được bố cục cây.' });
    }
};

const saveTreeLayoutBatch = async (req, res) => {
    try {
        await ensurePeopleTreeLayoutColumns();
        await ensureTreeLayoutSettingsTable();
        await ensureClanTreeStyleColumn();

        const body = req.body || {};
        const layout = service.batchLayout(body);
        const { nodes, card_sizes } = layout;
        if (Object.values(layout).every(value => !Object.keys(value).length)) {
            return res.json({ success: true, updated: 0, layout });
        }
        const affectedPersonIds = [
            ...nodes.map(item => item.person_id),
            ...Object.keys(card_sizes).map(Number).filter(id => Number.isFinite(id) && id > 0),
        ];
        const permission = await assertTreeMutationPermission(req, {
            action: 'bulk_layout',
            affectedPersonIds,
        });
        if (!permission.ok) {
            return res.status(permission.status).json({ success: false, message: permission.message });
        }

        const clanId = permission.scope === 'limited' ? permission.clanId : await resolveManagedClanId(req, body);
        if (!clanId) {
            return res.status(400).json({ success: false, message: 'Không xác định được dòng họ để lưu bố cục.' });
        }

        const updated = await service.saveBatch(clanId, req.user, layout);
        const change = announceTreeChange(req, clanId, {
            action: 'tree_layout_updated',
            updated,
            client_layout_id: body.client_layout_id || body.clientLayoutId || null,
            layout,
        });

        return res.json({ success: true, updated, layout, ...change });
    } catch (error) {
        if (error instanceof TreeInputError) return res.status(error.status).json(error.payload);
        if (isDbInputError(error)) return sendDbInputError(res);
        console.error('saveTreeLayoutBatch error:', error);
        return res.status(500).json({ success: false, message: 'Không lưu được bố cục cây.' });
    }
};

module.exports = { updatePersonPosition, saveTreeLayout, saveTreeLayoutBatch };
