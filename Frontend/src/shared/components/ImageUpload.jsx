import { withMediaAccess } from "../utils/media";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { loadUploadLimits, uploadImage } from "../../api/mediaUpload";
import AvatarCropDialog from "./AvatarCropDialog";
import "./ImageUpload.css";
import { friendlyErrorMessage } from "../utils/friendlyError";
import { formatBytes } from "../utils/uploadLimits";

// Giới hạn video để báo trước khi chọn tệp; ảnh không cần vì tự thu nhỏ.
function useVideoLimit(enabled) {
  const [limit, setLimit] = useState(0);
  useEffect(() => {
    let active = true;
    if (enabled) loadUploadLimits().then((limits) => { if (active) setLimit(limits?.video || 0); });
    return () => { active = false; };
  }, [enabled]);
  return limit;
}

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
  const { t, i18n } = useTranslation();
  const videoLimit = useVideoLimit(allowVideo);
  const uploadLabel = label || t("shared.upload.label");
  const avatarMode = useMemo(() => {
    if (typeof crop === "boolean") return crop;
    return String(usageType || "").toLowerCase().includes("avatar");
  }, [crop, usageType]);

  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState(null);
  const [phase, setPhase] = useState(""); // "", "compressing", "uploading"
  const [notice, setNotice] = useState("");
  const loading = Boolean(phase);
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
    if (!normalizedValue) setNotice("");
  }

  const uploadSelectedFile = async (file, localPreviewUrl) => {
    setPhase("uploading");
    setError("");
    setNotice("");
    setPreview(localPreviewUrl);
    setUrlInput("");

    try {
      const result = await uploadImage(file, { usageType, onPhase: setPhase });
      if (result.success) {
        const uploadedUrl = result.url || result.imageUrl || "";
        const previewUrl = file.type?.startsWith("video/") && uploadedUrl && !/[?&]media=video\b/.test(uploadedUrl)
          ? `${uploadedUrl}${uploadedUrl.includes("?") ? "&" : "?"}media=video`
          : uploadedUrl;
        setPreview(previewUrl);
        if (result.uploadedSize < result.originalSize) {
          const [from, to] = [result.originalSize, result.uploadedSize].map((size) => formatBytes(size, { language: i18n.language }));
          setNotice(t("shared.upload.compressed", { from, to }));
        }
        onUploadSuccess?.(previewUrl, { ...result, mimeType: result.mimeType || result.mime_type || file.type });
      } else {
        setError(result.message || t("shared.upload.failed"));
        setPreview(normalizedValue || null);
      }
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
      setPreview(normalizedValue || null); // tải lỗi thì không để ảnh vừa chọn hiện như đã lưu
    } finally {
      setPhase("");
      URL.revokeObjectURL(localPreviewUrl);
    }
  };

  const closeCrop = () => {
    URL.revokeObjectURL(cropping.source);
    setCropping(null);
  };

  const handleFile = async (file) => {
    if (!file || disabled || loading) return;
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
    setNotice("");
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
    setNotice("");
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
            onChange={(event) => {
              handleFile(event.target.files[0]);
              event.target.value = ""; // chọn lại đúng tệp vừa lỗi vẫn nhận
            }}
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
              {videoLimit > 0 && (
                <span className="upload-hint">
                  {t("shared.upload.videoLimit", { limit: formatBytes(videoLimit, { language: i18n.language, limit: true }) })}
                </span>
              )}
            </div>
          )}

          {loading && <div className="upload-loader" role="status">{t(phase === "compressing" ? "shared.upload.compressing" : "common.uploading")}</div>}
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
      {error && <p className="upload-error" role="alert">{error}</p>}
      {notice && <p className="upload-hint" role="status">{notice}</p>}

      {cropping ? (
        <AvatarCropDialog
          file={cropping.file}
          source={cropping.source}
          onCancel={closeCrop}
          onUnreadable={() => { closeCrop(); setError(t("shared.upload.unreadable")); }}
          onConfirm={(croppedFile) => { closeCrop(); return uploadSelectedFile(croppedFile, URL.createObjectURL(croppedFile)); }}
        />
      ) : null}
    </div>
  );
};

export default ImageUpload;
