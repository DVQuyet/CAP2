// Route bí danh của cây gia phả (gắn ở /api): /api/people, /api/families, /api/clans/:clanId/family-tree.
// Trước đây khai thẳng trong server.js; bản chính nằm ở /api/manager/... (manager.routes.js).
const express = require('express');
const managerController = require('../manager/manager.controller');
const { verifyToken, checkRole } = require('../../middleware/authMiddleware');

const router = express.Router();

router.get('/clans/:clanId/family-tree', verifyToken, checkRole(['admin', 'manager']), managerController.getFamilyTree);
router.patch('/clans/:clanId/family-tree/layout', verifyToken, checkRole(['admin', 'manager']), managerController.saveTreeLayout);
router.post('/people', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.createPerson);
router.patch('/people/layout', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.saveTreeLayout);
router.patch('/people/link', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.linkRelations);
router.patch('/people/:id/position', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.updatePersonPosition);
router.patch('/people/:id', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.updateTreePerson);
router.delete('/people/:id', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.deleteTreePerson);
router.post('/families', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.createFamily);
router.post('/families/:familyId/children', verifyToken, checkRole(['admin', 'manager', 'member']), managerController.addFamilyChild);

module.exports = router;
