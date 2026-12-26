import { withMediaAccess } from "../utils/media";
import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { uploadImage } from "../../api/memberService";
import AvatarCropDialog from "./AvatarCropDialog";
import "./ImageUpload.css";
import { friendlyErrorMessage } from "../utils/friendlyError";

const ImageUpload = ({
  onUploadSuccess,
  label,
  value = "",
  disabled = false,
  usageType = "other",
  crop = undefined,
  accept = "image/*",
  allowVideo = false,
}) => {
  const { t } = useTranslation();
  const uploadLabel = label || t("shared.upload.label");
  const avatarMode = useMemo(() => {
    if (typeof crop === "boolean") return crop;
    return String(usageType || "").toLowerCase().includes("avatar");
  }, [crop, usageType]);

  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [urlInput, setUrlInput] = useState("");
  const [cropping, setCropping] = useState(null); // { file, source }
  const fileInputRef = useRef(null);

  const isVideoPreview = useMemo(() => {
    const value = String(preview || "").toLowerCase();
    return /[?&]media=video\b/.test(value) || /\.(mp4|webm|mov|m4v)(\?|#|$)/.test(value);
  }, [preview]);

  // Đồng bộ ô nhập và ảnh xem trước khi prop value đổi (điều chỉnh state lúc render).
  const normalizedValue = String(value || "").trim();
  const [syncedValue, setSyncedValue] = useState(null);
  if (syncedValue !== normalizedValue) {
    setSyncedValue(normalizedValue);
    setUrlInput(normalizedValue);
    setPreview(normalizedValue || null);
  }

  const uploadSelectedFile = async (file, localPreviewUrl) => {
    setLoading(true);
    setError("");
    setPreview(localPreviewUrl);
    setUrlInput("");

    try {
      const result = await uploadImage(file, { usageType });
      if (result.success) {
        const uploadedUrl = result.url || result.imageUrl || "";
        const previewUrl = file.type?.startsWith("video/") && uploadedUrl && !/[?&]media=video\b/.test(uploadedUrl)
          ? `${uploadedUrl}${uploadedUrl.includes("?") ? "&" : "?"}media=video`
          : uploadedUrl;
        onUploadSuccess?.(previewUrl, { ...result, mimeType: result.mimeType || result.mime_type || file.type });
      } else {
        setError(result.message || t("shared.upload.failed"));
        setPreview(normalizedValue || null);
      }
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
      setPreview(normalizedValue || null); // tải lỗi thì không để ảnh vừa chọn hiện như đã lưu
    } finally {
      setLoading(false);
    }
  };

  const closeCrop = () => {
    URL.revokeObjectURL(cropping.source);
    setCropping(null);
  };

  const handleFile = async (file) => {
    if (!file || disabled) return;
    const isImage = file.type.startsWith("image/");
    const isVideo = file.type.startsWith("video/");
    if (!isImage && !(allowVideo && isVideo)) {
      setError(allowVideo ? t("shared.upload.invalidImageVideo") : t("shared.upload.invalidImage"));
      return;
    }

    if (avatarMode && !isImage) {
      setError(t("shared.upload.avatarOnlyImage"));
      return;
    }

    setError("");
    if (avatarMode) {
      setCropping({ file, source: URL.createObjectURL(file) });
      return;
    }

    const localUrl = URL.createObjectURL(file);
    await uploadSelectedFile(file, localUrl);
  };

  const handleUrlChange = (event) => {
    const nextValue = event.target.value;
    setUrlInput(nextValue);
    if (nextValue.trim()) {
      setPreview(nextValue.trim());
      onUploadSuccess?.(nextValue.trim(), { imageUrl: nextValue.trim(), url: nextValue.trim(), mediaId: null, media_id: null });
    } else {
      setPreview(null);
      onUploadSuccess?.("", { imageUrl: "", url: "", mediaId: null, media_id: null });
    }
  };

  const clearImage = (event) => {
    event.stopPropagation();
    setPreview(null);
    setUrlInput("");
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    onUploadSuccess?.("", { imageUrl: "", url: "", mediaId: null, media_id: null });
  };

  return (
    <div className={`image-upload-container ${avatarMode ? "is-avatar-upload" : ""}`} data-no-translate="true">
      <div className="upload-options">
        <div
          className={`upload-dropzone ${isDragging ? "dragging" : ""} ${preview ? "has-preview" : ""}`}
          onDragOver={(event) => {
            event.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setIsDragging(false);
            handleFile(event.dataTransfer.files[0]);
          }}
          onClick={() => !disabled && fileInputRef.current?.click()}
        >
          <input
            type="file"
            hidden
            ref={fileInputRef}
            onChange={(event) => handleFile(event.target.files[0])}
            accept={accept}
            disabled={disabled || loading}
          />

          {preview ? (
            <div className="preview-container">
              {isVideoPreview ? (
                <video src={withMediaAccess(preview)} className="image-preview" controls muted playsInline preload="metadata" />
              ) : (
                <img src={withMediaAccess(preview)} alt="" className="image-preview" onError={() => setError(t("shared.upload.invalidUrl"))} />
              )}
              <div className="preview-overlay">
                <span>{avatarMode ? t("shared.upload.changeAvatar") : allowVideo ? t("shared.upload.changeImageVideo") : t("shared.upload.changeImage")}</span>
              </div>
              <button className="preview-clear" type="button" onClick={clearImage} disabled={disabled || loading}>
                {t("common.deleteFile")}
              </button>
            </div>
          ) : (
            <div className="upload-placeholder">
              <div className="upload-icon">
                <svg viewBox="0 0 24 24" width="32" height="32" fill="currentColor" aria-hidden="true">
                  <path d="M19.35 10.04C18.67 6.59 15.64 4 12 4 9.11 4 6.6 5.64 5.35 8.04 2.34 8.36 0 10.91 0 14c0 3.31 2.69 6 6 6h13c2.76 0 5-2.24 5-5 0-2.64-2.05-4.78-4.65-4.96zM14 13v4h-4v-4H7l5-5 5 5h-3z" />
                </svg>
              </div>
              <p>{uploadLabel}</p>
              <span className="upload-hint">{t("shared.upload.dragHint")}</span>
            </div>
          )}

          {loading && <div className="upload-loader">{t("common.loading")}</div>}
        </div>

        <div className="url-input-wrapper">
          <span className="url-sep">{t("shared.upload.orPasteUrl")}</span>
          <input
            type="text"
            className="url-field"
            placeholder="https://example.com/image.jpg"
            value={urlInput}
            onChange={handleUrlChange}
            disabled={disabled || loading}
          />
        </div>
      </div>
      {error && <p className="upload-error">{error}</p>}

      {cropping ? (
        <AvatarCropDialog
          file={cropping.file}
          source={cropping.source}
          onCancel={closeCrop}
          onUnreadable={() => { closeCrop(); setError(t("shared.upload.invalidImage")); }}
          onConfirm={(croppedFile) => { closeCrop(); return uploadSelectedFile(croppedFile, URL.createObjectURL(croppedFile)); }}
        />
      ) : null}
    </div>
  );
};

export default ImageUpload;
