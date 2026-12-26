// Route bí danh của cây gia phả (gắn ở /api): /api/people, /api/families, /api/clans/:clanId/family-tree.
// Bản chính nằm ở /api/manager/... (manager.routes.js); cả hai dùng chung mảng middleware trong
// treeRouteChains.js (xác thực, vai trò, schema), nên gọi qua bí danh vẫn bị kiểm đầu vào như bản chính.
const express = require('express');
const chains = require('./treeRouteChains');

const router = express.Router();

router.get('/clans/:clanId/family-tree', chains.getFamilyTree);
router.get('/tree-revision', chains.getTreeRevision);
router.patch('/clans/:clanId/family-tree/layout', chains.saveClanTreeLayout);
router.post('/people', chains.createPerson);
router.patch('/people/layout', chains.saveTreeLayout);
router.patch('/people/link', chains.linkRelations);
router.patch('/people/:id/position', chains.updatePersonPosition);
router.patch('/people/:id', chains.updatePerson);
router.delete('/people/:id', chains.deletePerson);
router.post('/families', chains.createFamily);
router.post('/families/:familyId/children', chains.addFamilyChild);

module.exports = router;
