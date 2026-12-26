// Ngăn sửa hồ sơ có nội dung chưa lưu hay không (hàm thuần).
// initialForms / currentForms: { basicForm, contentForm, passwordForm } — tên form và tên ô lấy từ useProfileDrawer.

const PASSWORD_FIELD = /password/i;

const asText = (value) => (value === null || value === undefined ? "" : String(value));

// Ô thường so sau khi bỏ khoảng trắng hai đầu; ô mật khẩu có ký tự nào cũng tính là đang gõ dở.
function fieldChanged(name, before, after) {
  if (PASSWORD_FIELD.test(name)) return asText(before) !== asText(after);
  return asText(before).trim() !== asText(after).trim();
}

function formChanged(before, after) {
  const names = new Set([...Object.keys(before || {}), ...Object.keys(after || {})]);
  return [...names].some((name) => fieldChanged(name, before?.[name], after?.[name]));
}

export function isProfileDrawerDirty(initialForms, currentForms) {
  const forms = new Set([...Object.keys(initialForms || {}), ...Object.keys(currentForms || {})]);
  return [...forms].some((form) => formChanged(initialForms?.[form], currentForms?.[form]));
}
