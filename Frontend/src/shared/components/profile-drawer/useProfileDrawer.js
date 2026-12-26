import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../../services/api";
import { uploadImage } from "../../../api/mediaUpload";
import { getStoredUser, persistAuthSession } from "../../utils/auth";
import { ensureMediaToken } from "../../../services/mediaToken";
import { isEmailChange, profileUpdateBody, emailChangeErrorMessage } from "../../utils/profileEmailChange.js";
import { friendlyErrorMessage } from "../../utils/friendlyError";
import { withMediaAccess } from "../../utils/media";
import { buildDrawerForms } from "../../utils/profileDrawerForms.js";
import useAsyncData from "../../hooks/useAsyncData.js";
import useProfileDrawerAvatar from "./useProfileDrawerAvatar.js";
import useProfilePassword from "./useProfilePassword.js";
import useProfileDrawerClose from "./useProfileDrawerClose.js";

const buildName = (profile) =>
  profile?.display_name ||
  [profile?.surname, profile?.middle_name, profile?.first_name].filter(Boolean).join(" ").trim() ||
  profile?.email ||
  "";

function syncStoredUser(profile, setCurrentUser) {
  if (!profile) return;

  const storedUser = getStoredUser() || {};
  const profileName = buildName(profile);

  const nextUser = {
    ...storedUser,
    email: profile.email || storedUser.email,
    display_name: profile.display_name || storedUser.display_name,
    name: profileName || storedUser.name,
    role_id: profile.role_id || storedUser.role_id,
    status: profile.status || storedUser.status,
    avatar_url: profile.avatar_url || storedUser.avatar_url || "",
  };

  localStorage.setItem("auth_user", JSON.stringify(nextUser));
  localStorage.setItem("user", JSON.stringify(nextUser));

  if (typeof setCurrentUser === "function") {
    setCurrentUser(nextUser);
  }
}

function useProfileData(open, setCurrentUser, setMessage, resetAvatar, setContentForm) {
  const [profile, setProfile] = useState({});
  const [basicForm, setBasicForm] = useState(() => buildDrawerForms().basicForm);
  const setCurrentUserRef = useRef(setCurrentUser);
  useEffect(() => {
    setCurrentUserRef.current = setCurrentUser;
  });

  const loadProfileData = useCallback(async () => {
    // Endpoint nhẹ chỉ trả hồ sơ; dashboard tải cả cây gia phả nên chậm. Máy chủ cũ chưa có thì dùng dashboard.
    let data;
    try {
      data = await apiRequest("/api/member/profile");
    } catch (profileError) {
      if (profileError?.status !== 404) throw profileError;
      data = await apiRequest("/api/member/dashboard");
    }
    const nextProfile = data.profile || {};
    syncStoredUser(nextProfile, setCurrentUserRef.current);
    return nextProfile;
  }, []);

  const { data: loadedProfile, loading, error: loadError, reload: loadProfile } = useAsyncData(loadProfileData, {
    enabled: open,
  });
  const [formsSource, setFormsSource] = useState(null);
  const [prevOpen, setPrevOpen] = useState(open);

  // Chỉnh state lúc render: mở lại thì tải lại; đóng thì bỏ ảnh đang sửa; có dữ liệu mới thì nạp lại form.
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setMessage("");
      loadProfile();
    } else {
      resetAvatar();
    }
  }
  if (loadedProfile && loadedProfile !== formsSource) {
    const forms = buildDrawerForms(loadedProfile);
    setFormsSource(loadedProfile);
    setProfile(loadedProfile);
    setBasicForm(forms.basicForm);
    setContentForm(forms.contentForm);
  }

  return {
    profile, setProfile, basicForm, setBasicForm,
    loading, loadError, loadProfile,
  };
}

function useSaveBasicInfo({ profile, basicForm, setBasicForm, setProfile, setCurrentUser, loadProfile, setMessage, t }) {
  const [savingBasic, setSavingBasic] = useState(false);

  const saveBasicInfo = useCallback(async () => {
    setMessage("");

    if (profile.person_id == null) {
      setMessage(t("shared.profile.notLinked"));
      return;
    }

    const generationText = String(basicForm.generation || "").trim();
    const generation = generationText === "" ? null : Number(generationText);

    if (generationText && !Number.isFinite(generation)) {
      setMessage(t("shared.profile.invalidGeneration"));
      return;
    }

    // Đổi email đăng nhập thì máy chủ đòi mật khẩu hiện tại.
    const changingEmail = isEmailChange(profile.email, basicForm.email);
    if (changingEmail && !basicForm.current_password) {
      setMessage(t("shared.profile.emailChange.passwordRequired"));
      return;
    }

    setSavingBasic(true);

    try {
      const data = await apiRequest("/api/member/profile", {
        method: "PUT",
        body: JSON.stringify(profileUpdateBody(basicForm, generation, changingEmail)),
      });

      // Đổi email xong máy chủ thu hồi token cũ và trả token mới: lưu trước khi gọi tiếp.
      if (data?.token) {
        persistAuthSession({ token: data.token });
        await ensureMediaToken();
      }
      syncStoredUser(data.profile, setCurrentUser);
      setProfile((prev) => ({ ...prev, ...(data.profile || {}) }));
      setBasicForm((prev) => ({ ...prev, current_password: "" }));
      setMessage(t(changingEmail ? "shared.profile.emailChange.saved" : "shared.profile.basicSaved"));

      loadProfile();
    } catch (error) {
      setMessage(emailChangeErrorMessage(error, t) || friendlyErrorMessage(error, t));
    } finally {
      setSavingBasic(false);
    }
  }, [profile.person_id, profile.email, basicForm, setBasicForm, setCurrentUser, setProfile, setMessage, loadProfile, t]);

  return { savingBasic, saveBasicInfo };
}

function getUploadedAvatar({ url, mediaId }, t) {
  if (!url) throw new Error(t("shared.profile.uploadMissingUrl"));
  return { nextAvatarUrl: url, nextAvatarMediaId: mediaId };
}

function useSubmitProfileContent({ profile, contentForm, setContentForm, setProfile, avatar, setMessage, loadProfile, t }) {
  const [savingContent, setSavingContent] = useState(false);
  const { avatarPreview, avatarFile, getCroppedFile, resetAvatar } = avatar;

  const submitProfileContent = useCallback(async () => {
    setMessage("");

    if (profile.person_id == null) {
      setMessage(t("shared.profile.notLinkedContent"));
      return;
    }

    setSavingContent(true);

    try {
      let nextAvatarUrl = contentForm.avatar_url || "";
      let nextAvatarMediaId = contentForm.avatar_media_id || null;

      if (avatarPreview && (avatarFile || avatarPreview.startsWith("data:"))) {
        const croppedFile = await getCroppedFile();

        if (!croppedFile) {
          setMessage(t("shared.profile.processAvatarFailed"));
          setSavingContent(false);
          return;
        }

        const uploadResult = await uploadImage(croppedFile, { usageType: "pending_avatar" });
        ({ nextAvatarUrl, nextAvatarMediaId } = getUploadedAvatar(uploadResult, t));
      }

      await apiRequest("/api/member/content/profile", {
        method: "POST",
        body: JSON.stringify({
          avatar_url: nextAvatarUrl,
          avatar_media_id: nextAvatarMediaId,
          bio: contentForm.bio,
        }),
      });

      setContentForm((prev) => ({
        ...prev,
        avatar_url: nextAvatarUrl,
        avatar_media_id: nextAvatarMediaId,
      }));

      setProfile((prev) => ({
        ...prev,
        pending_avatar_url: nextAvatarUrl,
        pending_avatar_media_id: nextAvatarMediaId,
        pending_bio: contentForm.bio,
      }));

      if (avatarPreview && avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }

      resetAvatar();

      setMessage(t("shared.profile.contentSubmitted"));

      loadProfile();
    } catch (error) {
      console.error("Lỗi gửi cập nhật profile:", error);
      setMessage(friendlyErrorMessage(error, t));
    } finally {
      setSavingContent(false);
    }
  }, [
    profile.person_id, contentForm, avatarPreview, avatarFile, getCroppedFile, resetAvatar,
    setContentForm, setProfile, setMessage, loadProfile, t,
  ]);

  return { savingContent, submitProfileContent };
}

export default function useProfileDrawer({ open, onClose, currentUser, setCurrentUser, t }) {
  const [message, setMessage] = useState("");
  const [contentForm, setContentForm] = useState(() => buildDrawerForms().contentForm);
  const avatar = useProfileDrawerAvatar(setContentForm, setMessage, t);
  const { avatarPreview, resetAvatar } = avatar;
  const {
    profile, setProfile, basicForm, setBasicForm, loading, loadError, loadProfile,
  } = useProfileData(open, setCurrentUser, setMessage, resetAvatar, setContentForm);

  const displayName = useMemo(
    () => buildName(profile) || currentUser?.name || currentUser?.display_name || currentUser?.email || t("shared.profile.account"),
    [profile, currentUser, t],
  );

  // Ảnh đã lưu cần token media để hiện; ảnh đang sửa là blob/data URL nên giữ nguyên.
  const savedAvatar = withMediaAccess(contentForm.avatar_url || profile.avatar_url || currentUser?.avatar_url || "");
  const avatarUrl = avatarPreview || savedAvatar;

  const shownMessage = message || (loadError ? friendlyErrorMessage(loadError, t) : "");

  // Ảnh blob không còn hiển thị (đổi ảnh hoặc đóng drawer) thì giải phóng.
  useEffect(
    () => () => {
      if (avatarPreview.startsWith("blob:")) URL.revokeObjectURL(avatarPreview);
    },
    [avatarPreview],
  );

  const updateContentField = useCallback((event) => {
    const { name, value } = event.target;
    setContentForm((prev) => ({ ...prev, [name]: value }));
  }, []);

  const basic = useSaveBasicInfo({ profile, basicForm, setBasicForm, setProfile, setCurrentUser, loadProfile, setMessage, t });
  const content = useSubmitProfileContent({
    profile, contentForm, setContentForm, setProfile, avatar, setMessage, loadProfile, t,
  });
  const { resetPasswordForm, ...password } = useProfilePassword(profile, currentUser, setMessage, t);

  // Đồng ý bỏ thay đổi: trả các ô về giá trị đã lưu để lần mở sau không còn chữ gõ dở.
  const discard = useCallback((savedForms) => {
    setBasicForm(savedForms.basicForm);
    setContentForm(savedForms.contentForm);
    resetPasswordForm();
  }, [setBasicForm, resetPasswordForm]);
  const requestClose = useProfileDrawerClose({
    open, onClose, profile, discard, avatarPending: Boolean(avatarPreview),
    forms: { basicForm, contentForm, passwordForm: password.passwordForm },
  });

  return {
    requestClose, displayName, avatarUrl, savedAvatar, shownMessage, loading, profile, basicForm, setBasicForm,
    contentForm, updateContentField, avatar, ...basic, ...content, ...password,
  };
}
