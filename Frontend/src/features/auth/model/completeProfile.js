import { isVietnamDate, vietnamDateToIso } from "../../../shared/utils/dateFormat.js";

export const initialForm = {
  full_name: "",
  gender: "",
  birth_date: "",
  phone: "",
  address: "",
  hometown: "",
  bio: "",
};

export function prepareCompleteProfile(form) {
  const fullName = form.full_name.trim();
  if (!fullName) return { errorKey: "auth.completeProfile.nameRequired" };
  if (!form.gender) return { errorKey: "auth.completeProfile.genderRequired" };

  const birthDate = vietnamDateToIso(form.birth_date);
  if (form.birth_date && (!isVietnamDate(form.birth_date) || !birthDate)) {
    return { birthDateErrorKey: "auth.register.errors.birthDateRequired" };
  }

  return { payload: { ...form, full_name: fullName, birth_date: birthDate } };
}
