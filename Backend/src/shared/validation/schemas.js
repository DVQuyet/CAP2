// Schema kiểm tra đầu vào cho các route ghi rủi ro nhất. Đây chỉ là lớp kiểm tra thêm:
// controller vẫn giữ nguyên các kiểm tra và thông báo lỗi cũ. Thông báo ở đây cố ý khớp thông báo cũ.
// Từng nhóm nằm ở schemas/<nhóm>.js; file này xuất lại để route chỉ cần một đường dẫn. Schema mới thêm vào file nhóm.
const { register, login, forgotPassword, resetPassword, oauthExchange } = require('./schemas/auth');
const {
    createPerson, updatePerson, linkRelations, createFamily,
    updateFamily, addFamilyChild, dismissDuplicate,
} = require('./schemas/genealogy');
const { fundIncome, fundExpense, fundReportPayment } = require('./schemas/fund');
const { postComment, postCreate, postUpdate } = require('./schemas/posts');
const { assignTask, createEventTask, bulkAssignTasks, updateAssignedTask, taskIdParam, updateTaskStatus } = require('./schemas/tasks');
const { createFamilyMemory, updateFamilyMemory, updateMemberProfile, updateMyProfile, setCurrentPerson } = require('./schemas/profile');
const {
    createInvitation, updateAccountAccess, updateClanInfo, registerClan,
    registerClanWithManager, adminCreateAccount, adminCreateManager, adminDeleteAccount,
    archiveMember, restoreArchivedMember,
} = require('./schemas/accounts');
const { createCalendarEvent, updateCalendarEvent, deleteCalendarEvent, reviewCalendarEvent, rejectCalendarEvent } = require('./schemas/calendar');
const { biographyDraft, generatePostDraft, generateFundSummary } = require('./schemas/aiDrafts');
const {
    landingSectionKey, landingSection, landingReorderSections, landingItemCreate,
    landingItemUpdate, landingItemId, landingReorderItems, landingSeed,
} = require('./schemas/landing');

module.exports = { gedcomCommit: require('./gedcomCommit'), ...require('./managerSchemas'), ...require('./accountSchemas'), ...require('./aiSchemas'), ...require('./treeSchemas'), ...require('./adminSchemas'), ...require('./schemas/chatbot'),
    landingSectionKey, landingSection, landingReorderSections, landingItemCreate, landingItemUpdate, landingItemId, landingReorderItems, landingSeed,
    generatePostDraft, generateFundSummary, dismissDuplicate,
    createCalendarEvent, updateCalendarEvent, deleteCalendarEvent, reviewCalendarEvent, rejectCalendarEvent,
    assignTask, createEventTask, bulkAssignTasks, updateAssignedTask, taskIdParam, updateTaskStatus,
    createFamilyMemory, updateFamilyMemory, updateMemberProfile, updateMyProfile, setCurrentPerson,
    updateClanInfo, registerClan, registerClanWithManager,
    adminCreateAccount, adminCreateManager, adminDeleteAccount, archiveMember, restoreArchivedMember,
    register, login, forgotPassword, resetPassword, oauthExchange, biographyDraft,
    createPerson, updatePerson, linkRelations, createFamily, updateFamily, addFamilyChild,
    fundIncome, fundExpense, fundReportPayment,
    postComment, postCreate, postUpdate,
    createInvitation, updateAccountAccess,
};
