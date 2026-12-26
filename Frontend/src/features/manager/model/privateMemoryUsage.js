// Mức dùng kỷ niệm riêng tư của từng thành viên (GET /api/manager/memories/private-usage): chỉ số tệp và dung lượng.
const MB = 1024 * 1024;
const toMb = (bytes) => Math.round(((Number(bytes) || 0) / MB) * 10) / 10;

// Trả các dòng đã đổi sang MB, kèm cờ `full` khi thành viên chạm một trong hai giới hạn.
export function privateUsageRows(data) {
  const maxFiles = Number(data?.limits?.max_files) || 0;
  const maxBytes = Number(data?.limits?.max_bytes) || 0;
  const members = Array.isArray(data?.members) ? data.members : [];
  return members.map((member) => {
    const files = Number(member.files) || 0;
    const bytes = Number(member.bytes) || 0;
    return {
      id: member.account_id,
      name: member.display_name || "",
      files,
      maxFiles,
      mb: toMb(bytes),
      maxMb: toMb(maxBytes),
      full: (maxFiles > 0 && files >= maxFiles) || (maxBytes > 0 && bytes >= maxBytes),
    };
  });
}
