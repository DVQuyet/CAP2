const dashboardController = require('./dashboard.controller');
const memberController = require('./member.controller');
const moderationController = require('./moderation.controller');
const eventTaskController = require('./eventTask.controller');
const treeController = require('../genealogy/tree.controller');
const genealogyAuditController = require('../genealogy/genealogyAudit.controller');
const duplicatesController = require('../genealogy/duplicates.controller');
const gedcomController = require('../genealogy/gedcom.controller');
const bookPdfController = require('../genealogy/bookPdf.controller');

module.exports = {
    ...dashboardController,
    ...memberController,
    ...moderationController,
    ...eventTaskController,
    ...treeController,
    ...genealogyAuditController,
    ...duplicatesController,
    ...gedcomController,
    exportBookPdf: bookPdfController.exportBookPdfManager,
};
