import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { changeMemberPassword, getMemberDashboard, proposeProfileUpdate, updateMemberProfile } from "../../../api/memberService";
import { getAuthToken, getStoredUser } from "../../../shared/utils/auth";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { passwordPolicyMessage } from "../../../shared/utils/passwordPolicy";
import useAsyncData from "../../../shared/hooks/useAsyncData.js";
import { buildProfileForms, refreshForm } from "../model/profileForms.js";

const EMPTY_PROFILE = {};
const EMPTY_LIST = [];

// session: phiên lúc gửi. Đã đăng nhập tài khoản khác trong lúc chờ thì không ghi tên người cũ vào phiên mới.
function updateStoredUser(profile, session) {
  if (getAuthToken() !== session) return;
  const current = getStoredUser() || {};
  const next = {
    ...current,
    name: profile.display_name || current.name,
    email: profile.email || current.email,
    status: profile.status || current.status,
    role_id: profile.role_id || current.role_id,
    avatar_url: profile.pending_avatar_url || profile.avatar_url || current.avatar_url,
    avatar_media_id: profile.pending_avatar_media_id || profile.avatar_media_id || current.avatar_media_id || null,
  };
  localStorage.setItem("user", JSON.stringify(next));
  localStorage.setItem("auth_user", JSON.stringify(next));
}

function useRelationChoices({ profile, treeMembers, relationForm, setRelationForm }) {
  const relationCandidates = useMemo(() => {
    return treeMembers.filter((member) => Number(member.id) !== Number(profile.person_id));
  }, [profile.person_id, treeMembers]);

  const childCandidates = useMemo(() => {
    return relationCandidates.filter((member) => String(member.id) !== String(relationForm.spouse_id));
  }, [relationCandidates, relationForm.spouse_id]);

  const selectedChildren = useMemo(() => new Set(relationForm.children_ids.map(Number)), [relationForm.children_ids]);

  const toggleChild = (id) => {
    setRelationForm((current) => {
      const next = new Set(current.children_ids.map(Number));
      if (next.has(Number(id))) next.delete(Number(id));
      else next.add(Number(id));
      return { ...current, children_ids: [...next].sort((a, b) => a - b) };
    });
  };

  return { relationCandidates, childCandidates, selectedChildren, toggleChild };
}

function usePasswordForm({ t, setError, setNotice }) {
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordForm, setPasswordForm] = useState({ current: "", next: "", confirm: "" });

  const savePassword = async (event) => {
    event.preventDefault();
    setError(""); setNotice("");
    const localError = !passwordForm.current
      ? t("member.profile.messages.passwordCurrentRequired")
      : passwordPolicyMessage(t, passwordForm.next, { email: getStoredUser()?.email })
        || (passwordForm.next !== passwordForm.confirm ? t("member.profile.messages.passwordMismatch") : null);
    if (localError) { setError(localError); return; } // hiện thẳng: friendlyErrorMessage coi lỗi không status là lỗi mạng
    setSavingPassword(true);
    try {
      await changeMemberPassword({
        current_password: passwordForm.current,
        new_password: passwordForm.next,
      });
      setPasswordForm((current) => (current === passwordForm ? { current: "", next: "", confirm: "" } : current));
      setNotice(t("member.profile.messages.passwordSuccess"));
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingPassword(false);
    }
  };

  return { passwordForm, setPasswordForm, savePassword, savingPassword };
}

export default function useMemberProfile() {
  const { t } = useTranslation();
  const [savingBasic, setSavingBasic] = useState(false);
  const [savingRelations, setSavingRelations] = useState(false);
  const [savingContent, setSavingContent] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { data, loading, error: loadError, reload: loadProfile } = useAsyncData(getMemberDashboard);
  const profile = data?.profile || EMPTY_PROFILE;
  const treeMembers = data?.treeMembers || EMPTY_LIST;
  const [formsSource, setFormsSource] = useState(null);
  const [baseline, setBaseline] = useState(() => buildProfileForms()); // giá trị form ở lần nạp hoặc lần lưu gần nhất
  const [basicForm, setBasicForm] = useState(baseline.basicForm);
  const [contentForm, setContentForm] = useState(baseline.contentForm);
  const [biographyOpen, setBiographyOpen] = useState(false);
  const [relationForm, setRelationForm] = useState(baseline.relationForm);

  // Mỗi lần tải xong thì nạp lại các form không gõ dở từ dữ liệu mới (chỉnh state lúc render, không dùng effect).
  if (data && data !== formsSource) {
    const forms = buildProfileForms(data.profile || {});
    setFormsSource(data);
    setBaseline(forms);
    setBasicForm(refreshForm("basicForm", baseline, forms));
    setContentForm(refreshForm("contentForm", baseline, forms));
    setRelationForm(refreshForm("relationForm", baseline, forms));
  }
  // Lưu xong: form vừa gửi hết là "gõ dở", lần tải lại ngay sau đó lấy giá trị máy chủ đã nhận.
  const reloadAfterSaving = (saved) => {
    setBaseline((current) => ({ ...current, ...saved }));
    loadProfile();
  };
  const shownError = error || (loadError ? friendlyErrorMessage(loadError, t) : "");

  const relationChoices = useRelationChoices({ profile, treeMembers, relationForm, setRelationForm });
  const passwordActions = usePasswordForm({ t, setError, setNotice });

  const saveBasicProfile = async (event) => {
    event.preventDefault();
    setError("");
    setNotice("");
    const generationText = String(basicForm.generation ?? "").trim();
    const generation = generationText === "" ? null : Number(generationText);
    if (generationText !== "" && !Number.isFinite(generation)) {
      setError(t("member.profile.messages.generationInvalid"));
      return;
    }

    setSavingBasic(true);
    const session = getAuthToken();
    try {
      const response = await updateMemberProfile({
        ...basicForm,
        generation,
      });
      updateStoredUser(response.profile || {}, session);
      setNotice(t("member.profile.messages.basicSuccess"));
      reloadAfterSaving({ basicForm });
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingBasic(false);
    }
  };

  const saveContentForReview = async (event) => {
    event.preventDefault();
    setSavingContent(true);
    setError("");
    setNotice("");
    try {
      await proposeProfileUpdate({
        bio: contentForm.bio,
        avatar_url: contentForm.avatar_url,
        avatar_media_id: contentForm.avatar_media_id || null,
      });
      setNotice(t("member.profile.messages.proposeSuccess"));
      reloadAfterSaving({ contentForm });
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingContent(false);
    }
  };

  const saveRelations = async (event) => {
    event.preventDefault();
    setSavingRelations(true);
    setError("");
    setNotice("");
    const session = getAuthToken();
    try {
      const spouseId = String(relationForm.spouse_id || "").trim();
      const response = await updateMemberProfile({
        spouse_id: spouseId === "" ? null : Number(spouseId),
        children_ids: relationForm.children_ids,
      });
      updateStoredUser(response.profile || {}, session);
      setNotice(t("member.profile.messages.relationsSuccess"));
      reloadAfterSaving({ relationForm });
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSavingRelations(false);
    }
  };

  return {
    t, profile, loading: loading && !data, shownError, notice,
    basicForm, setBasicForm, saveBasicProfile, savingBasic,
    contentForm, setContentForm, saveContentForReview, savingContent, biographyOpen, setBiographyOpen,
    relationForm, setRelationForm, saveRelations, savingRelations, ...relationChoices, ...passwordActions,
  };
}
