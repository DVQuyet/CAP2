// Giá trị ban đầu của form trong ProfileDrawer, dựng từ hồ sơ tải về (hàm thuần).
const pick = (pending, current, empty) => (pending !== null && pending !== undefined ? pending || empty : current || empty);

export function buildDrawerForms(profile = {}) {
  return {
    basicForm: {
      display_name:
        profile.display_name ||
        [profile.surname, profile.middle_name, profile.first_name].filter(Boolean).join(" ").trim() ||
        "",
      email: profile.email || "",
      surname: profile.surname || "",
      middle_name: profile.middle_name || "",
      first_name: profile.first_name || "",
      hometown: profile.hometown || "",
      generation: profile.generation ?? "",
    },
    contentForm: {
      avatar_url: pick(profile.pending_avatar_url, profile.avatar_url, ""),
      avatar_media_id: pick(profile.pending_avatar_media_id, profile.avatar_media_id, null),
      bio: pick(profile.pending_bio, profile.bio, ""),
    },
  };
}
