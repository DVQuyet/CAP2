// Mảng middleware dùng chung cho route ghi cây gia phả: bản /api/manager/... (manager.routes.js)
// và bản bí danh /api/... (tree.routes.js) trỏ vào CÙNG một mảng, nên bí danh không thể thiếu
// xác thực, kiểm vai trò hay schema mà bản chính có.
const managerController = require('../manager/manager.controller');
const { getTreeRevision } = require('./treeRevision.controller');
const { verifyToken, checkRole } = require('../../middleware/authMiddleware');
const schemas = require('../../shared/validation/schemas');

const managers = checkRole(['admin', 'manager']);
const editors = checkRole(['admin', 'manager', 'member']);

module.exports = Object.freeze({
    getFamilyTree: [verifyToken, managers, managerController.getFamilyTree],
    getTreeRevision: [verifyToken, editors, getTreeRevision],
    saveClanTreeLayout: [verifyToken, managers, schemas.saveClanTreeLayout, managerController.saveTreeLayout],
    saveTreeLayout: [verifyToken, editors, schemas.saveTreeLayout, managerController.saveTreeLayout],
    createPerson: [verifyToken, editors, schemas.createPerson, managerController.createPerson],
    linkRelations: [verifyToken, editors, schemas.linkRelations, managerController.linkRelations],
    updatePersonPosition: [verifyToken, editors, schemas.movePerson, managerController.updatePersonPosition],
    updatePerson: [verifyToken, editors, schemas.updatePerson, managerController.updateTreePerson],
    deletePerson: [verifyToken, editors, schemas.deletePerson, managerController.deleteTreePerson],
    createFamily: [verifyToken, editors, schemas.createFamily, managerController.createFamily],
    addFamilyChild: [verifyToken, editors, schemas.addFamilyChild, managerController.addFamilyChild],
});
