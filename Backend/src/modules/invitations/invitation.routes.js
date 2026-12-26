const express = require("express");
const router = express.Router();
const invitationController = require("./invitation.controller");
const { verifyToken, checkRole } = require("../../middleware/authMiddleware");
const schemas = require("../../shared/validation/schemas");
const { invitationVerifyRateLimit, invitationAcceptRateLimit, invitationCreateRateLimit } = require("../../middleware/authRateLimit");

// Health check - không cần token
router.get("/health", (req, res) => {
  res.json({ message: "Invitation API is working" });
});

router.get("/verify", invitationVerifyRateLimit, invitationController.verifyInvitation);
router.post("/accept", invitationAcceptRateLimit, schemas.acceptInvitation, invitationController.acceptInvitation);

router.get(
  "/",
  verifyToken,
  checkRole(["admin", "manager"]),
  invitationController.listInvitations
);

router.post(
  "/",
  verifyToken,
  checkRole(["admin", "manager"]),
  invitationCreateRateLimit,
  schemas.createInvitation,
  invitationController.createInvitation
);

module.exports = router;
