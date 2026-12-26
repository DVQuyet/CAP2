const { ensureManagerTaskEventLink } = require('../manager/task.service');
const { ensureTaskTables } = require('../member/memberTasks.helpers');
const { dashboardStats } = require('./adminDashboard.service');
const { describeClientAddress } = require('../../middleware/clientAddress');
const clan = require('./adminClan.controller');
const account = require('./adminAccount.controller');
const content = require('./adminContent.controller');

async function getDashboardStats(req, res) {
  try {
    return res.json(await dashboardStats());
  } catch (e) {
    console.error("getDashboardStats:", e);
    return res.status(500).json({ success: false, message: "Lỗi thống kê" });
  }
}

const getClientAddress = (req, res) => res.json(describeClientAddress(req));

module.exports = {
  listClans: clan.listClans,
  getTasksByClan: clan.getTasksByClan,
  createClan: clan.createClan,
  updateClan: clan.updateClan,
  deleteClan: clan.deleteClan,
  getClanTree: clan.getClanTree,
  createManagerAccount: account.createManagerAccount,
  listAccounts: account.listAccounts,
  createAccount: account.createAccount,
  updateAccountAccess: account.updateAccountAccess,
  deleteAccount: account.deleteAccount,
  getMembers: content.getMembers,
  updateMember: content.updateMember,
  deleteMember: content.deleteMember,
  getEvents: content.getEvents,
  createEvent: content.createEvent,
  updateEvent: content.updateEvent,
  deleteEvent: content.deleteEvent,
  getGallery: content.getGallery,
  deleteGalleryItem: content.deleteGalleryItem,
  getPostsByClan: content.getPostsByClan,
  updatePostStatus: content.updatePostStatus,
  deletePost: content.deletePost,
  getDashboardStats,
  getClientAddress,
  // Giữ điểm gọi cho scripts/migrate.js.
  ensureTaskTables,
  ensureManagerTaskEventLink,
};
