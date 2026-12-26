const repo = require('./adminContent.repository');
const { archivePersonOrAccountForAdmin } = require('./adminAccount.service');

async function updatePostStatus(postId, status) {
  const rows = await repo.findPost(postId);
  if (!rows.length) return false;
  await repo.updatePostStatus(postId, status);
  return true;
}

async function deletePost(postId) {
  const rows = await repo.findPost(postId);
  if (!rows.length) return false;
  await repo.deletePost(postId);
  return true;
}

module.exports = {
  getMembers: repo.getMembers, updateMember: repo.updateMember, archivePersonOrAccountForAdmin,
  getEvents: repo.getEvents, createEvent: repo.createEvent, updateEvent: repo.updateEvent,
  deleteEvent: repo.deleteEvent, getGallery: repo.getGallery, deleteGalleryItem: repo.deletePost,
  getPostsByClan: repo.getPostsByClan, updatePostStatus, deletePost,
};
