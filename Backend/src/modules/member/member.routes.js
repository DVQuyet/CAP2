const express = require("express");
const router = express.Router();
const { exportBookPdfMember } = require("../genealogy/bookPdf.controller");
const { showClanStats } = require("../genealogy/clanStats.controller");
const memberController = require("./member.controller");
const { verifyToken, checkRole } = require("../../middleware/authMiddleware");
const schemas = require("../../shared/validation/schemas");
const { passwordChangeRateLimit, emailChangeRateLimit, contentCreateRateLimit, commentCreateRateLimit, chatSendRateLimit } = require("../../middleware/authRateLimit");
const { chatbotRateLimit } = require("../chatbot/chatbotSecurity");
const { reminderCreateRateLimit, fundReportRateLimit, bookPdfRateLimit } = require("../../middleware/actionRateLimit");

// Member dashboard: role 3 (member), 2 (manager), 1 (admin) khi có person_id.
router.get("/dashboard", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getDashboard);
// Sổ gia phả dạng PDF, đúng phạm vi cây mà thành viên được xem (ẩn quan hệ visibility=managers).
router.get("/genealogy-book.pdf", verifyToken, checkRole(["admin", "manager", "member"]), bookPdfRateLimit, exportBookPdfMember);
// Thống kê dòng họ (số liệu gộp) cho cả ba vai trò; service tự chọn dòng họ và lọc người theo quyền xem.
router.get("/clan-stats", verifyToken, checkRole(["admin", "manager", "member"]), showClanStats);
router.get("/notifications", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getNotifications);
router.patch("/notifications/read-all", verifyToken, checkRole(["admin", "manager", "member"]), memberController.markAllNotificationsRead);
router.patch("/notifications/:id/read", verifyToken, checkRole(["admin", "manager", "member"]), schemas.memberItemId, memberController.markNotificationRead);
router.get("/profile", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getProfile);
router.put("/profile", verifyToken, checkRole(["admin", "manager", "member"]), emailChangeRateLimit, schemas.updateMemberProfile, memberController.updateProfile);
router.put("/password", verifyToken, checkRole(["admin", "manager", "member"]), passwordChangeRateLimit, schemas.changeMemberPassword, memberController.changePassword);
router.post("/tree-edit-session", verifyToken, checkRole(["admin", "manager", "member"]), schemas.verifyTreeEditSession, memberController.verifyTreeEditSession);

router.get("/chat", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getChatMessages);
router.post("/chat", verifyToken, checkRole(["admin", "manager", "member"]), chatSendRateLimit, chatbotRateLimit, schemas.memberChat, memberController.sendChatMessage);

router.post("/reminders", verifyToken, checkRole(["manager", "member"]), reminderCreateRateLimit, schemas.createMemberReminder, memberController.createReminder);
router.get("/tasks", verifyToken, checkRole(["member"]), memberController.getAssignedTasks);
router.get("/events", verifyToken, checkRole(["member"]), memberController.getAssignedEvents);
router.patch("/tasks/:id/status", verifyToken, checkRole(["member"]), schemas.updateTaskStatus, memberController.updateTaskStatus);

router.post("/content/profile", verifyToken, checkRole(["admin", "manager", "member"]), schemas.proposeProfile, memberController.proposeProfileUpdate);
router.post("/content/post", verifyToken, checkRole(["admin", "manager", "member"]), contentCreateRateLimit, schemas.postCreate, memberController.submitMaterial);

// New Routes for General Posts & Submissions
router.get("/posts/general", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getGeneralPosts);
router.get("/posts/:id/comments", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getPostComments);
router.post("/posts/:id/comments", verifyToken, checkRole(["admin", "manager", "member"]), commentCreateRateLimit, schemas.postComment, memberController.addPostComment);
router.post("/posts/:id/like", verifyToken, checkRole(["admin", "manager", "member"]), schemas.memberItemId, memberController.togglePostLike);
router.get("/submissions", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getMySubmissions);
router.get("/memories", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getFamilyMemories);
router.get("/memories/reader-options", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getMemoryReaderOptions);
router.get("/memories/private-quota", verifyToken, checkRole(["admin", "manager", "member"]), memberController.getPrivateMemoryQuota);
router.post("/memories", verifyToken, checkRole(["admin", "manager", "member"]), contentCreateRateLimit, schemas.createFamilyMemory, memberController.createFamilyMemory);
router.patch("/memories/:id", verifyToken, checkRole(["admin", "manager", "member"]), schemas.updateFamilyMemory, memberController.updateFamilyMemory);
router.delete("/memories/:id", verifyToken, checkRole(["admin", "manager", "member"]), schemas.memberItemId, memberController.deleteFamilyMemory);

router.delete("/posts/:id", verifyToken, checkRole(["admin", "manager", "member"]), schemas.memberItemId, memberController.deletePost);
router.patch("/posts/:id", verifyToken, checkRole(["admin", "manager", "member"]), schemas.postUpdate, memberController.updatePost);

// --- 💰 QUẢN LÝ QUỸ DÒNG HỌ (CLAN FUND) 💰 ---
const fundController = require("../fund/fund.controller");
router.get("/fund/campaigns", verifyToken, checkRole(["admin", "manager", "member"]), fundController.getCampaigns);
router.get("/fund/transactions", verifyToken, checkRole(["admin", "manager", "member"]), fundController.getTransactions);
router.get("/fund/campaigns/:id", verifyToken, checkRole(["admin", "manager", "member"]), fundController.getCampaignDetails);
router.post("/fund/report-payment", verifyToken, checkRole(["admin", "manager", "member"]), fundReportRateLimit, schemas.fundReportPayment, fundController.reportPayment);
router.get("/fund/stats", verifyToken, checkRole(["admin", "manager", "member"]), fundController.getFundStats);
router.post("/fund/income", verifyToken, checkRole(["admin", "manager", "member"]), schemas.fundIncome, fundController.addIncome);
// Khoản chi chỉ do manager/admin ghi qua /api/manager/fund/expense.

module.exports = router;
