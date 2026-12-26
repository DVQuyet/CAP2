import { isoToVietnamDate, vietnamDateToIso } from "../../../shared/utils/dateFormat.js";
import { passwordPolicyMessage } from "../../../shared/utils/passwordPolicy.js";
import { compactPayload } from "../utils/managerData.js";

export const emptyCreateForm = {
  email: "",
  password: "",
  surname: "",
  middle_name: "",
  first_name: "",
  gender: "1",
  birth_date: "",
  hometown: "",
  generation: "1",
  clan_id: "",
};

export const emptyEditForm = {
  email: "",
  status: "active",
  role_id: "3",
  surname: "",
  middle_name: "",
  first_name: "",
  gender: "1",
  birth_date: "",
  death_date: "",
  is_living: "1",
  generation: "1",
  branch: "",
  hometown: "",
  address: "",
  phone: "",
  people_email: "",
  avatar_url: "",
  bio: "",
  note: "",
  new_password: "",
};

export const isDeceasedMember = (member) => {
  const value = member?.is_living;
  const normalized = String(value ?? "").trim().toLowerCase();

  return (
    value === 0 ||
    value === false ||
    normalized === "0" ||
    normalized === "false" ||
    normalized === "dead" ||
    normalized === "deceased" ||
    Boolean(member?.death_date)
  );
};

export const toEditForm = (member) => ({
  ...emptyEditForm,
  email: member.email || "",
  status: member.status || "active",
  role_id: String(member.role_id ?? 3),
  surname: member.surname || "",
  middle_name: member.middle_name || "",
  first_name: member.first_name || "",
  gender: member.gender == null ? "" : String(member.gender),
  birth_date: isoToVietnamDate(member.birth_date),
  death_date: isoToVietnamDate(member.death_date),
  is_living: isDeceasedMember(member) ? "0" : "1",
  generation: member.generation == null ? "1" : String(member.generation),
  branch: member.branch == null ? "" : String(member.branch),
  hometown: member.hometown || "",
  address: member.address || "",
  phone: member.phone || "",
  people_email: member.people_email || "",
  avatar_url: member.avatar_url || "",
  bio: member.bio || "",
  note: member.note || "",
});

export function accountFieldValue(name, value) {
  if (["surname", "middle_name", "first_name"].includes(name)) {
    return value.replace(/[^\p{L}\s]/gu, "");
  }
  return value;
}

export function createPasswordError(createForm, t) {
  return createForm.password ? passwordPolicyMessage(t, createForm.password, { email: createForm.email }) : null;
}

export function editPasswordError(editForm, t) {
  return String(editForm.new_password || "").trim() ? passwordPolicyMessage(t, editForm.new_password, { email: editForm.email }) : null;
}

export function createAccountPayload(createForm, isAdmin) {
  const payload = compactPayload({
    ...createForm,
    birth_date: vietnamDateToIso(createForm.birth_date) || null,
  });

  if (!isAdmin) delete payload.clan_id;
  return payload;
}

export function editAccountPayload(editForm) {
  return compactPayload({
    ...editForm,
    birth_date: vietnamDateToIso(editForm.birth_date) || null,
    death_date:
      editForm.is_living === "1"
        ? null
        : vietnamDateToIso(editForm.death_date) || null,
  });
}
