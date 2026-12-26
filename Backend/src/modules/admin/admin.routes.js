const express = require("express");
const router = express.Router();
const adminController = require("./admin.controller");
const schemas = require("../../shared/validation/schemas");
const { verifyToken, checkRole } = require("../../middleware/authMiddleware");

router.get("/clans", verifyToken, checkRole(["admin"]), adminController.listClans);
router.post("/clans", verifyToken, checkRole(["admin"]), schemas.adminCreateClan, adminController.createClan);
router.put("/clans/:clanId", verifyToken, checkRole(["admin"]), schemas.adminUpdateClan, adminController.updateClan);
router.delete("/clans/:clanId", verifyToken, checkRole(["admin"]), schemas.adminDeleteClan, adminController.deleteClan);
router.get("/clans/:clanId/tree", verifyToken, checkRole(["admin"]), adminController.getClanTree);
router.get("/clans/:clanId/tasks", verifyToken, checkRole(["admin"]), adminController.getTasksByClan);
router.get("/accounts", verifyToken, checkRole(["admin"]), adminController.listAccounts);
router.post("/accounts", verifyToken, checkRole(["admin"]), schemas.adminCreateAccount, adminController.createAccount);
router.put("/accounts/:id", verifyToken, checkRole(["admin"]), schemas.updateAccountAccess, adminController.updateAccountAccess);
router.delete("/accounts/:id", verifyToken, checkRole(["admin"]), schemas.adminDeleteAccount, adminController.deleteAccount);
router.post("/managers", verifyToken, checkRole(["admin"]), schemas.adminCreateManager, adminController.createManagerAccount);

// Quản lý Thành viên
router.get("/members", verifyToken, checkRole(["admin"]), adminController.getMembers);
router.put("/members/:id", verifyToken, checkRole(["admin"]), schemas.adminUpdateMember, adminController.updateMember);
router.delete("/members/:id", verifyToken, checkRole(["admin"]), schemas.adminDeleteMember, adminController.deleteMember);

// Quản lý Sự kiện
router.get("/events", verifyToken, checkRole(["admin"]), adminController.getEvents);
router.post("/events", verifyToken, checkRole(["admin"]), schemas.adminCreateEvent, adminController.createEvent);
router.put("/events/:id", verifyToken, checkRole(["admin"]), schemas.adminUpdateEvent, adminController.updateEvent);
router.delete("/events/:id", verifyToken, checkRole(["admin"]), schemas.adminDeleteEvent, adminController.deleteEvent);

// Quản lý Thư viện
router.get("/gallery", verifyToken, checkRole(["admin"]), adminController.getGallery);
router.delete("/gallery/:id", verifyToken, checkRole(["admin"]), schemas.adminDeleteGalleryItem, adminController.deleteGalleryItem);

// Thống kê & Bài viết
router.get("/dashboard-stats", verifyToken, checkRole(["admin"]), adminController.getDashboardStats);
router.get("/posts/clan/:clanId", verifyToken, checkRole(["admin"]), adminController.getPostsByClan);
router.patch("/posts/:postId/status", verifyToken, checkRole(["admin"]), schemas.adminPostStatus, adminController.updatePostStatus);
router.delete("/posts/:postId", verifyToken, checkRole(["admin"]), schemas.adminDeletePost, adminController.deletePost);

// Chẩn đoán: máy chủ nhận người gọi là địa chỉ nào (để chỉnh TRUST_PROXY)
router.get("/diagnostics/client-address", verifyToken, checkRole(["admin"]), adminController.getClientAddress);

module.exports = router;
