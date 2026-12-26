    const express = require('express');
    const router = express.Router();
    const multer = require('multer');
    const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 5 * 1024 * 1024, files: 1 } });
    // File nằm trọn trong bộ nhớ nên phải chặn cỡ; lỗi multer trả 400 thay vì rơi xuống 500 chung.
    const receiveFundExcel = (req, res, next) => upload.single('file')(req, res, (error) => {
        if (!error) return next();
        const message = error.code === 'LIMIT_FILE_SIZE'
            ? 'File Excel vượt quá 5 MB. Vui lòng chia nhỏ file rồi nhập lại.'
            : 'Không nhận được file. Vui lòng chọn một file Excel .xlsx.';
        return res.status(400).json({ success: false, message });
    });
    const managerController = require('./manager.controller');
    const {
        verifyToken,
        checkRole
    } = require('../../middleware/authMiddleware');
    const schemas = require('../../shared/validation/schemas');
    const treeChains = require('../genealogy/treeRouteChains');

    // Chỉ Admin (1) và Manager (2) mới được truy cập manager dashboard
    router.get('/stats', verifyToken, checkRole(['admin', 'manager']), managerController.getStats);
    router.get('/tree', verifyToken, checkRole(['admin', 'manager']), managerController.getFamilyTree);
    router.get('/clan-info', verifyToken, checkRole(['admin', 'manager']), managerController.getClanInfo);
    router.put('/clan-info', verifyToken, checkRole(['admin', 'manager']), schemas.updateClanInfo, managerController.updateClanInfo);
    router.get('/members', verifyToken, checkRole(['admin', 'manager']), managerController.getAllMembers);
    router.get('/tree-edit-keys', verifyToken, checkRole(['admin', 'manager']), managerController.getActiveTreeEditKeys);
    router.post('/tree-edit-keys', verifyToken, checkRole(['admin', 'manager']), schemas.createTreeEditKeys, managerController.createTemporaryTreeEditKey);
    router.post('/members', verifyToken, checkRole(['admin', 'manager']), schemas.createManagedMember, managerController.createMember);
    router.get('/members/:id/relations', verifyToken, checkRole(['admin', 'manager']), managerController.getMemberRelations);
    router.put('/members/:id/relations', verifyToken, checkRole(['admin', 'manager']), schemas.updateManagedRelations, managerController.updateMemberRelations);
    router.get('/members/:id', verifyToken, checkRole(['admin', 'manager']), managerController.getMemberDetail);
    router.put('/members/:id', verifyToken, checkRole(['admin', 'manager']), schemas.updateManagedMember, managerController.updateMemberByManager);
    router.post('/members/:id/archive', verifyToken, checkRole(['admin', 'manager']), schemas.archiveMember, managerController.archiveMember);
    router.get('/members-archive', verifyToken, checkRole(['admin', 'manager']), managerController.getArchivedMembers);
    router.post('/members-archive/:id/restore', verifyToken, checkRole(['admin', 'manager']), schemas.restoreArchivedMember, managerController.restoreArchivedMember);
    router.delete('/members-archive', verifyToken, checkRole(['admin', 'manager']), managerController.deleteAllArchivedMembersPermanently);
    router.delete('/members-archive/:id', verifyToken, checkRole(['admin', 'manager']), schemas.archivedMemberId, managerController.deleteArchivedMemberPermanently);
    router.get('/pending', verifyToken, checkRole(['admin', 'manager']), managerController.getPendingUsers);

    // Admin (1) và Manager (2) đều có thể duyệt/từ chối tài khoản chờ
    router.post('/approve/:id', verifyToken, checkRole(['admin', 'manager']), schemas.approveItem, managerController.approveUser);
    router.post('/reject/:id', verifyToken, checkRole(['admin', 'manager']), schemas.rejectWithLongReason, managerController.rejectUser);

    // Routes duyệt bài viết/media
    router.get('/pending-posts', verifyToken, checkRole(['admin', 'manager']), managerController.getPendingPosts);
    router.post('/approve-post/:id', verifyToken, checkRole(['admin', 'manager']), schemas.approveItem, managerController.approvePost);
    router.post('/reject-post/:id', verifyToken, checkRole(['admin', 'manager']), schemas.rejectItem, managerController.rejectPost);

    // Routes duyệt yêu cầu cập nhật Profile cá nhân (Bio, Avatar)
    router.get('/pending-profiles', verifyToken, checkRole(['admin', 'manager']), managerController.getPendingProfileUpdates);
    router.post('/approve-profile/:id', verifyToken, checkRole(['admin', 'manager']), schemas.approveItem, managerController.approveProfileUpdate);
    router.post('/reject-profile/:id', verifyToken, checkRole(['admin', 'manager']), schemas.rejectItem, managerController.rejectProfileUpdate);
    router.get('/pending-memories', verifyToken, checkRole(['admin', 'manager']), managerController.getPendingMemories);
    router.post('/approve-memory/:id', verifyToken, checkRole(['admin', 'manager']), schemas.approveItem, managerController.approveMemory);
    router.post('/reject-memory/:id', verifyToken, checkRole(['admin', 'manager']), schemas.rejectWithLongReason, managerController.rejectMemory);

    // Route Quản lý Đa phương tiện (Media Management)
    router.get('/media', verifyToken, checkRole(['admin', 'manager']), managerController.getMedia);

    // --- 🌟 CÁC ROUTES MỚI CHO TÍNH NĂNG PHÂN CÔNG & GIA PHẢ 🌟 ---
    // 1. Sự kiện và phân công công việc
    router.get('/events', verifyToken, checkRole(['admin', 'manager']), managerController.getManagerEvents);
    router.post('/events', verifyToken, checkRole(['admin', 'manager']), schemas.createManagerEvent, managerController.createManagerEvent);
    router.put('/events/:id', verifyToken, checkRole(['admin', 'manager']), schemas.updateManagerEvent, managerController.updateManagerEvent);
    router.delete('/events/:id', verifyToken, checkRole(['admin', 'manager']), schemas.deleteManagerEvent, managerController.deleteManagerEvent);
    router.post('/events/:eventId/tasks', verifyToken, checkRole(['admin', 'manager']), schemas.createEventTask, managerController.createTaskForEvent);

    router.post('/assign-task', verifyToken, checkRole(['admin', 'manager']), schemas.assignTask, managerController.assignTask);
    router.post('/tasks/bulk-assign', verifyToken, checkRole(['admin', 'manager']), schemas.bulkAssignTasks, managerController.bulkAssignTasks);
    router.get('/tasks', verifyToken, checkRole(['admin', 'manager']), managerController.getAssignedTasks);
    router.put('/tasks/:id', verifyToken, checkRole(['admin', 'manager']), schemas.updateAssignedTask, managerController.updateAssignedTask);
    router.delete('/tasks/:id', verifyToken, checkRole(['admin', 'manager']), schemas.taskIdParam, managerController.deleteAssignedTask);
    router.patch('/tasks/:id/complete', verifyToken, checkRole(['admin', 'manager']), schemas.taskIdParam, managerController.completeTask);
    // 2. Quản lý Gia phả (Lineage)
    router.get('/clans/:clanId/family-tree', treeChains.getFamilyTree);
    router.patch('/clans/:clanId/family-tree/layout', treeChains.saveClanTreeLayout);
    router.post('/tree/layout/batch', verifyToken, checkRole(['admin', 'manager', 'member']), schemas.saveTreeLayoutBatch, managerController.saveTreeLayoutBatch);
    router.post('/people', treeChains.createPerson);
    router.post('/people/create', treeChains.createPerson);
    router.patch('/people/link', treeChains.linkRelations);
    router.post('/people/link/preview', verifyToken, checkRole(['admin', 'manager', 'member']), schemas.linkRelations, managerController.previewRelations);
    // Kiểm tra toàn cây, sửa đời hàng loạt, chính sách gia phả, lịch sử xác nhận, tra xưng hô.
    router.get('/tree/audit', verifyToken, checkRole(['admin', 'manager']), managerController.auditFamilyTree);
    // Gợi ý người trùng lặp (chỉ đọc) và bỏ qua cặp đã xem; không tự gộp.
    router.get('/tree/duplicates', verifyToken, checkRole(['admin', 'manager']), managerController.listDuplicateCandidates);
    const gedcomPreview = require('../genealogy/gedcomPreview.controller');
    router.post('/tree/import.gedcom/preview', verifyToken, checkRole(['admin', 'manager']), gedcomPreview.receiveGedcom, schemas.gedcomPreview, gedcomPreview.preview);
    router.post('/tree/import.gedcom/commit', verifyToken, checkRole(['admin', 'manager']), gedcomPreview.receiveCommit, schemas.gedcomCommit, gedcomPreview.commit);
    router.get('/tree/export.gedcom', verifyToken, checkRole(['admin', 'manager']), managerController.exportGedcom);
    // Tải Sổ gia phả dạng PDF (cùng phạm vi dữ liệu như trang cây của quản lý; thành viên dùng /api/member/genealogy-book.pdf).
    router.get('/tree/genealogy-book.pdf', verifyToken, checkRole(['admin', 'manager']), managerController.exportBookPdf);
    router.post('/tree/duplicates/dismiss', verifyToken, checkRole(['admin', 'manager']), schemas.dismissDuplicate, managerController.dismissDuplicate);
    router.post('/tree/recompute-generations', verifyToken, checkRole(['admin', 'manager']), schemas.recomputeGenerations, managerController.recomputeGenerations);
    router.get('/tree/genealogy-policy', verifyToken, checkRole(['admin', 'manager']), managerController.getGenealogyPolicy);
    router.put('/tree/genealogy-policy', verifyToken, checkRole(['admin', 'manager']), schemas.updateGenealogyPolicy, managerController.updateGenealogyPolicy);
    router.get('/tree/relation-overrides', verifyToken, checkRole(['admin', 'manager']), managerController.listRelationOverrides);
    router.get('/tree/kinship', verifyToken, checkRole(['admin', 'manager']), managerController.describeKinshipBetween);
    router.patch('/people/layout', treeChains.saveTreeLayout);
    router.patch('/people/:id/position', treeChains.updatePersonPosition);
    router.patch('/people/:id', treeChains.updatePerson);
    router.post('/families', treeChains.createFamily);
    router.patch('/families/:familyId', verifyToken, checkRole(['admin', 'manager', 'member']), schemas.updateFamily, managerController.updateFamily);
    router.post('/families/:familyId/children', treeChains.addFamilyChild);
    router.delete('/people/:id', treeChains.deletePerson);
    // --- 💰 QUẢN LÝ QUỸ DÒNG HỌ (CLAN FUND) 💰 ---
    const fundController = require('../fund/fund.controller');
    router.get('/fund/overview', verifyToken, checkRole(['admin', 'manager']), fundController.getFundOverview || ((req,res)=>res.json({success:true}))); // Placeholder for old overview if needed
    router.get('/fund/campaigns', verifyToken, checkRole(['admin', 'manager']), fundController.getCampaigns);
    router.get('/fund/transactions', verifyToken, checkRole(['admin', 'manager']), fundController.getTransactions);
    router.get('/fund/export', verifyToken, checkRole(['admin', 'manager']), fundController.exportFundExcel);
    router.post('/fund/import', verifyToken, checkRole(['admin', 'manager']), receiveFundExcel, fundController.importFundExcel);
    router.post('/fund/campaigns', verifyToken, checkRole(['admin', 'manager']), schemas.createCampaign, fundController.createCampaign);
    router.patch('/fund/campaigns/:id', verifyToken, checkRole(['admin', 'manager']), schemas.updateCampaign, fundController.updateCampaign);
    router.get('/fund/campaigns/:id', verifyToken, checkRole(['admin', 'manager']), fundController.getCampaignDetails);
    router.post('/fund/approve', verifyToken, checkRole(['admin', 'manager']), schemas.approveContribution, fundController.approvePayment);
    router.get('/fund/stats', verifyToken, checkRole(['admin', 'manager']), fundController.getFundStats);
    router.post('/fund/income', verifyToken, checkRole(['admin', 'manager']), schemas.fundIncome, fundController.addIncome);
    router.post('/fund/expense', verifyToken, checkRole(['admin', 'manager']), schemas.fundExpense, fundController.addExpense);

    module.exports = router;
