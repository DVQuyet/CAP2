const express = require('express');
const router = express.Router();
const calendarController = require('./calendar.controller');
const approvalController = require('./calendarApproval.controller');
const { verifyToken, checkRole } = require('../../middleware/authMiddleware');
const schemas = require('../../shared/validation/schemas');
const { calendarCreateRateLimit } = require('../../middleware/actionRateLimit');

router.get('/events', verifyToken, checkRole(['admin', 'manager', 'member']), calendarController.listEvents);
router.get('/events/pending', verifyToken, checkRole(['admin', 'manager']), approvalController.listPendingEvents);
router.post('/events/:id/approve', verifyToken, checkRole(['admin', 'manager']), schemas.reviewCalendarEvent, approvalController.approveEvent);
router.post('/events/:id/reject', verifyToken, checkRole(['admin', 'manager']), schemas.rejectCalendarEvent, approvalController.rejectEvent);
router.post('/events', verifyToken, checkRole(['admin', 'manager', 'member']), calendarCreateRateLimit, schemas.createCalendarEvent, calendarController.createEvent);
router.put('/events/:id', verifyToken, checkRole(['admin', 'manager', 'member']), schemas.updateCalendarEvent, calendarController.updateEvent);
router.delete('/events/:id', verifyToken, checkRole(['admin', 'manager', 'member']), schemas.deleteCalendarEvent, calendarController.deleteEvent);
router.post('/reminders/run', verifyToken, checkRole(['admin', 'manager']), calendarController.runDueReminders);

module.exports = router;
