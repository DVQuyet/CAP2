const repo = require('./adminContent.repository');
const { archivePersonOrAccountForAdmin, buildDisplayNameFromParts } = require('./adminAccount.service');
const { clanExists } = require('./adminAccount.repository');
const { checkClanMove } = require('../genealogy/clanMove.service');
const { moveAccountClan } = require('../genealogy/treePerson.repository');
const { announcePostResult, emitPendingChange } = require('../manager/approvalNotice.service');
const { assertAllowed, reject, transaction } = require('./adminTransaction');

const NAME_PARTS = ['surname', 'middle_name', 'first_name'];
const MEMBER_FIELDS = ['display_name', ...NAME_PARTS, 'gender', 'birth_date', 'hometown', 'clan_id', 'generation'];
const EVENT_FIELDS = ['title', 'event_date', 'description'];

// Chỉ lấy trường client có gửi; ô để trống lưu NULL.
const sentFields = (data, fields) => Object.fromEntries(
  fields.filter((key) => data[key] !== undefined).map((key) => [key, data[key] === '' ? null : data[key]])
);

// Trả các dòng họ có cây thay đổi.
const updateMember = (personId, data) => transaction(async (connection) => {
  const current = await repo.findPerson(personId, connection);
  if (!current) reject(404, 'Không tìm thấy thành viên');
  const changes = sentFields(data, MEMBER_FIELDS);
  if (changes.generation === null) delete changes.generation;
  if (!changes.display_name && ['display_name', ...NAME_PARTS].some((key) => key in changes)) {
    const { surname, middle_name, first_name } = { ...current, ...changes };
    changes.display_name = buildDisplayNameFromParts(surname, middle_name, first_name);
    if (!changes.display_name) reject(400, 'Cần nhập họ tên thành viên');
  }
  if ('clan_id' in changes) assertAllowed(await checkClanMove(connection, personId, current.clan_id, changes.clan_id));
  await repo.updateMember(personId, changes, connection);
  if ('clan_id' in changes) await moveAccountClan(connection, personId, current.clan_id, changes.clan_id);
  return [...new Set([current.clan_id, changes.clan_id].filter(Boolean).map(Number))];
});

const archiveMember = (options) => transaction((connection) => archivePersonOrAccountForAdmin({ ...options, connection }));

async function createEvent(clanId, title, eventDate, description) {
  if (!await clanExists(clanId)) reject(400, 'Dòng họ không tồn tại');
  return repo.createEvent(clanId, title, eventDate || null, description);
}

async function updateEvent(eventId, data) {
  const changes = sentFields(data, EVENT_FIELDS);
  if (changes.title === null) reject(400, 'Vui lòng nhập tên sự kiện.');
  if (!await repo.findEvent(eventId)) reject(404, 'Không tìm thấy sự kiện');
  await repo.updateEvent(eventId, changes);
}

async function deleteEvent(eventId) {
  if (!await repo.deleteEvent(eventId)) reject(404, 'Không tìm thấy sự kiện');
}

async function deleteGalleryItem(postId) {
  if (!await repo.deletePost(postId)) reject(404, 'Không tìm thấy ảnh');
}

const POST_MESSAGES = {
  approved: 'Bài viết của bạn đã được quản trị viên duyệt.',
  rejected: 'Bài viết của bạn đã bị quản trị viên từ chối.',
};

async function updatePostStatus(postId, status, { actor, realtime }) {
  const [post] = await repo.findPost(postId);
  if (!post) return false;
  if (!await repo.updatePostStatus(postId, status)) return true; // không đổi gì thì không báo lại tác giả
  if (POST_MESSAGES[status]) await announcePostResult(realtime, post, status, { actor, message: POST_MESSAGES[status] });
  else await emitPendingChange(realtime, post.clan_id, 'post', status, postId);
  return true;
}

async function deletePost(postId) {
  const rows = await repo.findPost(postId);
  if (!rows.length) return false;
  await repo.deletePost(postId);
  return true;
}

module.exports = {
  getMembers: repo.getMembers, updateMember, archiveMember,
  getEvents: repo.getEvents, createEvent, updateEvent, deleteEvent, getGallery: repo.getGallery, deleteGalleryItem,
  getPostsByClan: repo.getPostsByClan, updatePostStatus, deletePost,
};
