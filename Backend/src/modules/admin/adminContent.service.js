const repo = require('./adminContent.repository');
const { archivePersonOrAccountForAdmin } = require('./adminAccount.service');
const { clanMoveError } = require('../genealogy/clanMove.service');
const { reject } = require('./adminTransaction');

async function updateMember(personId, data) {
  const current = await repo.findPerson(personId);
  if (!current) reject(404, 'Không tìm thấy thành viên');
  const moveError = await clanMoveError(personId, current.clan_id, data.clan_id);
  if (moveError) reject(400, moveError);
  await repo.updateMember(personId, data);
}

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
  getMembers: repo.getMembers, updateMember, archivePersonOrAccountForAdmin,
  getEvents: repo.getEvents, createEvent: repo.createEvent, updateEvent: repo.updateEvent,
  deleteEvent: repo.deleteEvent, getGallery: repo.getGallery, deleteGalleryItem: repo.deletePost,
  getPostsByClan: repo.getPostsByClan, updatePostStatus, deletePost,
};
