// Giữ nguyên bề mặt export cũ: route, test và module khác vẫn nạp từ file này.
// Mã đã tách theo nhóm route sang các controller memberXxx.controller.js.
module.exports = {
  ...require("./memberDashboard.controller"),
  ...require("./memberProfile.controller"),
  ...require("./memberAccount.controller"),
  ...require("./memberNotification.controller"),
  ...require("./memberChat.controller"),
  ...require("./memberPost.controller"),
  ...require("./memberPostInteraction.controller"),
  ...require("./memberTask.controller"),
  ...require("./memberMemory.controller"),
  loadClanTreeForAdmin: require("./memberTree.service").loadClanTreeForAdmin,
  ensurePostInteractionTables: require("./memberPosts.helpers").ensurePostInteractionTables,
  ensureTaskTables: require("./memberTasks.helpers").ensureTaskTables,
  ensureFamilyMemoriesSchema: require("./memberMemory.helpers").ensureFamilyMemoriesSchema,
};
