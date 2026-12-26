const express = require('express');
const router = express.Router();

const chatbotController = require('./chatbotController');
const { verifyToken, checkRole } = require('../../middleware/authMiddleware');
const { chatbotRateLimit, relationshipRateLimit } = require('./chatbotSecurity');

router.use(verifyToken, checkRole(['admin', 'manager', 'member']));

// Đứng trước chatbotRateLimit: xem nhanh nhiều người trên cây không làm khung chat báo hỏi quá nhanh.
router.get('/relationship/:id', relationshipRateLimit, chatbotController.getRelationshipById);

router.use(chatbotRateLimit);

router.post('/ask', chatbotController.ask);
router.post('/message', chatbotController.ask);
router.post('/voice', chatbotController.voice);
router.get('/history', chatbotController.history);
router.delete('/history', chatbotController.clearHistory);
router.post('/messages/:id/feedback', chatbotController.feedback);
router.get('/suggestions', chatbotController.suggestions);
router.get('/path', chatbotController.getPath);

module.exports = router;
