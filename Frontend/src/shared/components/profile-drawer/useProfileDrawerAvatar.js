import { useCallback, useMemo, useRef, useState } from "react";
import { prepareImage } from "../../../api/mediaUpload";
import { notify } from "../../utils/toast";
import { friendlyErrorMessage } from "../../utils/friendlyError";

function drawCroppedAvatarToCanvas({ avatarPreview, avatarZoom, avatarPosition, t }) {
  return new Promise((resolve, reject) => {
    if (!avatarPreview) {
      resolve(null);
      return;
    }

    const image = new Image();
    image.crossOrigin = "anonymous";

    image.onload = () => {
      const size = 420;
      const canvas = document.createElement("canvas");

      canvas.width = size;
      canvas.height = size;

      const ctx = canvas.getContext("2d");

      if (!ctx) {
        reject(new Error(t("shared.profile.canvasFailed")));
        return;
      }

      ctx.fillStyle = "rgb(255, 248, 236)";
      ctx.fillRect(0, 0, size, size);

      /*
        Dùng contain thay vì cover để ảnh không bị mất khung.
        Math.min giúp ảnh nằm trọn trong khung tròn.
        Khi kéo thanh thu phóng, avatarZoom mới phóng to ảnh.
      */
      const baseScale = Math.min(size / image.width, size / image.height);
      const scale = baseScale * avatarZoom;

      const drawWidth = image.width * scale;
      const drawHeight = image.height * scale;

      const focusX = avatarPosition.x / 100;
      const focusY = avatarPosition.y / 100;

      /*
        Chỉ cho kéo khi ảnh lớn hơn khung.
        Nếu ảnh nhỏ hơn khung thì tự căn giữa, không bị lệch.
      */
      const maxMoveX = Math.max(0, drawWidth - size);
      const maxMoveY = Math.max(0, drawHeight - size);

      const drawX = (size - drawWidth) / 2 - (focusX - 0.5) * maxMoveX;
      const drawY = (size - drawHeight) / 2 - (focusY - 0.5) * maxMoveY;

      ctx.drawImage(image, drawX, drawY, drawWidth, drawHeight);

      resolve(canvas);
    };

    image.onerror = () => {
      reject(new Error(t("shared.profile.processAvatarFailed")));
    };

    image.src = avatarPreview;
  });
}

async function createCroppedAvatarDataUrl(crop) {
  const canvas = await drawCroppedAvatarToCanvas(crop);

  if (!canvas) {
    return "";
  }

  return canvas.toDataURL("image/jpeg", 0.9);
}

async function createCroppedAvatarFile(crop, avatarFile) {
  const { avatarPreview, t } = crop;
  if (!avatarPreview) {
    return null;
  }

  const canvas = await drawCroppedAvatarToCanvas(crop);

  if (!canvas) {
    return null;
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(t("shared.profile.processAvatarFailed")));
          return;
        }

        const baseName = avatarFile?.name?.replace(/\.[^.]+$/, "") || "avatar";

        const croppedFile = new File([blob], `${baseName}-avatar.jpg`, {
          type: "image/jpeg",
        });

        resolve(croppedFile);
      },
      "image/jpeg",
      0.9,
    );
  });
}

function useAvatarSelection(t) {
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState("");
  const [avatarZoom, setAvatarZoom] = useState(1);
  const [avatarPosition, setAvatarPosition] = useState({ x: 50, y: 50 });
  const [avatarEditorOpen, setAvatarEditorOpen] = useState(false);

  const [avatarPreparing, setAvatarPreparing] = useState(false);
  const selectionRef = useRef(0);

  const resetAvatar = useCallback(() => {
    selectionRef.current += 1; // đóng ngăn hoặc bỏ ảnh khi đang xử lý: không để ảnh cũ hiện lại
    setAvatarPreparing(false);
    setAvatarFile(null);
    setAvatarPreview("");
    setAvatarZoom(1);
    setAvatarPosition({ x: 50, y: 50 });
    setAvatarEditorOpen(false);
  }, []);

  const handleAvatarFileChange = useCallback(async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";

    if (!file) return;

    if (!file.type.startsWith("image/")) {
      notify(t("shared.upload.invalidImage"));
      return;
    }

    // Thu nhỏ ngay khi chọn: ảnh chụp 10–20 MB vẫn dùng được và kéo chỉnh khung không giật.
    selectionRef.current += 1;
    const selection = selectionRef.current;
    setAvatarPreparing(true);
    let prepared;
    try {
      prepared = await prepareImage(file, { purpose: "photo" });
    } catch (error) {
      if (selection === selectionRef.current) {
        setAvatarPreparing(false);
        notify(friendlyErrorMessage(error, t));
      }
      return;
    }
    if (selection !== selectionRef.current) return;
    setAvatarPreparing(false);

    if (avatarPreview && avatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreview);
    }

    const previewUrl = URL.createObjectURL(prepared);

    setAvatarFile(prepared);
    setAvatarPreview(previewUrl);
    setAvatarZoom(1);
    setAvatarPosition({ x: 50, y: 50 });
    setAvatarEditorOpen(true);
  }, [avatarPreview, t]);

  const handleAvatarDrag = useCallback((event) => {
    const frame = event.currentTarget.getBoundingClientRect();

    const x = ((event.clientX - frame.left) / frame.width) * 100;
    const y = ((event.clientY - frame.top) / frame.height) * 100;

    setAvatarPosition({
      x: Math.max(0, Math.min(100, x)),
      y: Math.max(0, Math.min(100, y)),
    });
  }, []);

  return {
    avatarFile, avatarPreview, avatarZoom, avatarPosition, avatarEditorOpen, avatarPreparing,
    setAvatarFile, setAvatarPreview, setAvatarZoom, setAvatarPosition, setAvatarEditorOpen,
    handleAvatarFileChange, handleAvatarDrag, resetAvatar,
  };
}

export default function useProfileDrawerAvatar(setContentForm, setMessage, t) {
  const {
    avatarFile, avatarPreview, avatarZoom, avatarPosition, avatarEditorOpen, avatarPreparing,
    setAvatarFile, setAvatarPreview, setAvatarZoom, setAvatarPosition, setAvatarEditorOpen,
    handleAvatarFileChange, handleAvatarDrag, resetAvatar,
  } = useAvatarSelection(t);
  const crop = useMemo(() => ({
    avatarPreview, avatarZoom, avatarPosition, t,
  }), [avatarPreview, avatarZoom, avatarPosition, t]);
  const getCroppedFile = useCallback(() => createCroppedAvatarFile(crop, avatarFile), [crop, avatarFile]);

  const handleApplyAvatarEdit = useCallback(async () => {
    setMessage("");

    try {
      const croppedDataUrl = await createCroppedAvatarDataUrl(crop);

      if (!croppedDataUrl) {
        setMessage(t("shared.profile.noAvatarToApply"));
        return;
      }

      if (avatarPreview && avatarPreview.startsWith("blob:")) {
        URL.revokeObjectURL(avatarPreview);
      }

      setAvatarPreview(croppedDataUrl);
      setAvatarFile(null);

      setContentForm((prev) => ({
        ...prev,
        avatar_url: croppedDataUrl,
        avatar_media_id: null,
      }));

      setAvatarZoom(1);
      setAvatarPosition({ x: 50, y: 50 });
      setAvatarEditorOpen(false);
      setMessage(t("shared.profile.avatarApplied"));
    } catch (error) {
      setMessage(friendlyErrorMessage(error, t));
    }
  }, [crop, avatarPreview, t, setMessage, setAvatarPreview, setAvatarFile, setContentForm,
    setAvatarZoom, setAvatarPosition, setAvatarEditorOpen]);

  const removeAvatar = useCallback(() => {
    if (avatarPreview && avatarPreview.startsWith("blob:")) {
      URL.revokeObjectURL(avatarPreview);
    }

    resetAvatar();
    setContentForm((prev) => ({
      ...prev,
      avatar_url: "",
      avatar_media_id: null,
    }));
  }, [avatarPreview, resetAvatar, setContentForm]);

  return useMemo(() => ({
    avatarFile, avatarPreview, avatarZoom, avatarPosition, avatarEditorOpen, avatarPreparing,
    setAvatarPreview, setAvatarZoom, setAvatarEditorOpen,
    handleAvatarFileChange, handleAvatarDrag, handleApplyAvatarEdit, removeAvatar, resetAvatar, getCroppedFile,
  }), [
    avatarFile, avatarPreview, avatarZoom, avatarPosition, avatarEditorOpen, avatarPreparing,
    handleAvatarFileChange, handleAvatarDrag, handleApplyAvatarEdit, removeAvatar, resetAvatar, getCroppedFile,
    setAvatarPreview, setAvatarZoom, setAvatarEditorOpen,
  ]);
}
