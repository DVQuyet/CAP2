import { isDeceasedMember } from "./accountForms.js";
import { normalizeSearchText } from "../../../shared/utils/searchText.js";

export const getGenderLabel = (gender, t) => {
  if (String(gender) === "1" || String(gender).toLowerCase() === "male") return t("manager.accounts.form.genderMale");
  if (String(gender) === "2" || String(gender).toLowerCase() === "female") return t("manager.accounts.form.genderFemale");
  return t("manager.accounts.form.genderUnknown");
};

export const getLivingLabel = (member, t) => {
  if (isDeceasedMember(member)) return t("manager.accounts.form.statusDead");
  return t("manager.accounts.form.statusLiving");
};

export const getStatusLabel = (status, t) => {
  if (status === "active") return t("common.status.active");
  if (status === "pending") return t("common.status.pending");
  if (status === "rejected") return t("common.status.rejected");
  if (status === "no_account" || !status) return t("manager.accounts.status.noAccount");
  return status || t("manager.accounts.form.genderUnknown");
};

export function listGenerations(members) {
  return [...new Set(members.map((m) => m.generation).filter(Boolean))]
    .sort((a, b) => Number(a) - Number(b))
    .map(String);
}

const normalizeText = (value) => normalizeSearchText(value).replace(/\s+/g, " ");

export function filterMembers(members, { search, genderFilter, livingFilter, statusFilter, generationFilter }) {
  const q = normalizeText(search);

  return members.filter((member) => {
    const matchSearch =
      !q ||
      [
        member.display_name,
        [member.surname, member.middle_name, member.first_name].filter(Boolean).join(" "),
        member.email,
        member.hometown,
        member.phone,
        member.person_id,
        member.account_id,
        member.branch,
        member.generation,
      ]
        .filter((value) => value != null)
        .some((value) => normalizeText(value).includes(q));

    const matchGender =
      !genderFilter || String(member.gender || "") === String(genderFilter);

    const matchLiving =
      !livingFilter ||
      (livingFilter === "living" &&
        !isDeceasedMember(member)) ||
      (livingFilter === "dead" &&
        isDeceasedMember(member));

    const matchStatus =
      !statusFilter || String(member.status || "") === String(statusFilter);

    const matchGeneration =
      !generationFilter ||
      String(member.generation || "") === String(generationFilter);

    return matchSearch && matchGender && matchLiving && matchStatus && matchGeneration;
  });
}

export function summarizeMembers(members) {
  const total = members.length;
  const male = members.filter((m) => String(m.gender) === "1").length;
  const female = members.filter((m) => String(m.gender) === "2").length;
  const living = members.filter(
    (m) => !isDeceasedMember(m)
  ).length;
  const pending = members.filter((m) => m.status === "pending").length;

  return { total, male, female, living, pending };
}
