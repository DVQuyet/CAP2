/**
 * Bảng quyền ở một chỗ (Q-5): hành động -> vai trò được làm.
 *
 * - Vai trò của người dùng đọc từ role_id (verifyToken nạp lại từ bảng accounts mỗi request);
 *   chỉ khi không có role_id hợp lệ mới đọc role_name / role. Tên vai trò trùng cột roles.role_name.
 * - So vai trò của một tài khoản KHÁC (dòng accounts lấy từ DB) dùng roleNameOfId / isRoleId,
 *   không so trực tiếp với số.
 * - Phạm vi dòng họ (manager chỉ thao tác trong họ mình) vẫn do service kiểm; bảng này chỉ nói vai trò nào được làm.
 * - Mỗi route khai hành động ở config/routePermissions.js; tests/permissions.matrix.test.js đối chiếu.
 */
const { ROLES } = require('./roles');

const ADMIN = ROLES.ADMIN.name;
const MANAGER = ROLES.MANAGER.name;
const MEMBER = ROLES.MEMBER.name;
const ALL_ROLES = Object.freeze([ADMIN, MANAGER, MEMBER]);

const ROLE_BY_ID = Object.freeze({
  [ROLES.ADMIN.id]: ADMIN,
  [ROLES.MANAGER.id]: MANAGER,
  [ROLES.MEMBER.id]: MEMBER,
});

const ROLE_IDS = Object.freeze({
  [ADMIN]: ROLES.ADMIN.id,
  [MANAGER]: ROLES.MANAGER.id,
  [MEMBER]: ROLES.MEMBER.id,
});

// Hành động -> vai trò. Nhóm "route.*" là cổng ở route (checkRole); các nhóm còn lại dùng trong controller/service.
const PERMISSIONS = Object.freeze({
  // Cổng route
  'route.admin': [ADMIN], // khu quản trị hệ thống: /api/admin/*, trang giới thiệu, gói cước
  'route.clanManage': [ADMIN, MANAGER], // khu quản lý dòng họ: /api/manager/*, kiểm duyệt, quỹ
  'route.clanMember': [ADMIN, MANAGER, MEMBER], // tính năng của mọi thành viên: cây, bài viết, trợ lý, ghi âm
  'route.memberTasks': [MEMBER], // việc/sự kiện được giao cho chính thành viên
  'route.reminders': [MANAGER, MEMBER], // tự đặt nhắc việc
  // Dòng họ
  'clan.chooseAny': [ADMIN], // chọn dòng họ bất kỳ qua tham số; vai trò khác dùng dòng họ của mình
  'clan.manage': [ADMIN, MANAGER], // quản lý thành viên, sự kiện, quỹ, kiểm duyệt
  // Cây gia phả và dữ liệu người
  'tree.editAll': [ADMIN, MANAGER], // sửa cây không cần khóa sửa tạm; member cần khóa còn hạn
  'tree.viewSensitive': [ADMIN, MANAGER], // thấy quan hệ nhạy cảm
  'people.viewContacts': [ADMIN, MANAGER], // thấy SĐT, email, địa chỉ của người khác
  'account.assignRole': [ADMIN, MANAGER], // đổi vai trò manager/member của tài khoản trong họ
  // Nội dung
  'content.autoApprove': [ADMIN, MANAGER], // bài viết, kỷ niệm, hồ sơ không cần chờ duyệt
  // Hệ thống
  'system.admin': [ADMIN], // tài khoản admin, gói cước, thanh toán mọi dòng họ, ghi âm mọi người
});

const roleNameOfId = (roleId) => {
  if (roleId === null || roleId === undefined || roleId === '') return null;
  return ROLE_BY_ID[Number(roleId)] || null;
};

const isRoleId = (roleId, roleName) => roleNameOfId(roleId) === roleName;

const roleOf = (user) => {
  if (!user) return null;
  const byId = roleNameOfId(user.role_id);
  if (byId) return byId;
  const name = String(user.role_name || user.role || '').toLowerCase();
  return ALL_ROLES.includes(name) ? name : null;
};

const rolesFor = (action) => {
  const roles = PERMISSIONS[action];
  if (!roles) throw new Error(`Hành động chưa khai trong bảng quyền: ${action}`);
  return roles;
};

const can = (user, action) => {
  const role = roleOf(user);
  return Boolean(role) && rolesFor(action).includes(role);
};

const isAdmin = (user) => roleOf(user) === ADMIN;
const isManager = (user) => roleOf(user) === MANAGER;
const isMember = (user) => roleOf(user) === MEMBER;

module.exports = {
  ADMIN,
  MANAGER,
  MEMBER,
  ALL_ROLES,
  ROLE_IDS,
  PERMISSIONS,
  roleNameOfId,
  isRoleId,
  roleOf,
  rolesFor,
  can,
  isAdmin,
  isManager,
  isMember,
};
