// Dựng giá trị ban đầu của ba form hồ sơ từ profile tải về (hàm thuần).
export function buildProfileForms(profile = {}) {
  const hasPendingAvatar = profile.pending_avatar_url != null;
  return {
    basicForm: {
      surname: profile.surname || "",
      middle_name: profile.middle_name || "",
      first_name: profile.first_name || "",
      email: profile.email || "",
      hometown: profile.hometown || "",
      generation: profile.generation ?? "",
    },
    contentForm: {
      bio: profile.pending_bio != null ? profile.pending_bio || "" : profile.bio || "",
      avatar_url: hasPendingAvatar ? profile.pending_avatar_url : profile.avatar_url || "",
      avatar_media_id:
        profile.pending_avatar_media_id != null
          ? profile.pending_avatar_media_id || null
          : profile.avatar_media_id || null,
    },
    relationForm: {
      spouse_id: profile.spouse_id ?? "",
      children_ids: Array.isArray(profile.children_ids) ? profile.children_ids.map(Number) : [],
    },
  };
}

const sameForm = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// Tải lại hồ sơ: form còn đúng như lần nạp trước (baseline) thì lấy giá trị mới; form đang gõ dở thì giữ.
export const refreshForm = (name, baseline, next) => (current) => (sameForm(current, baseline[name]) ? next[name] : current);
