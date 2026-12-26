import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import useDialogFocus from "../hooks/useDialogFocus";
import { friendlyErrorMessage } from "../utils/friendlyError";
import "./ImageUpload.css";

const AVATAR_OUTPUT_SIZE = 512;
const CROP_VIEWPORT_SIZE = 280;
const CROP_CIRCLE_INSET = 18;
const CROP_AREA_SIZE = CROP_VIEWPORT_SIZE - CROP_CIRCLE_INSET * 2;

const baseScaleOf = (size) => Math.min(CROP_VIEWPORT_SIZE / size.width, CROP_VIEWPORT_SIZE / size.height);

// Vẽ đúng phần nằm trong vòng tròn, để ảnh lưu giống hệt ảnh người dùng đang nhìn.
async function drawAvatarFile(image, file, size, scale, offset) {
  const canvas = document.createElement("canvas");
  canvas.width = AVATAR_OUTPUT_SIZE;
  canvas.height = AVATAR_OUTPUT_SIZE;
  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const outputScale = AVATAR_OUTPUT_SIZE / CROP_AREA_SIZE;
  const drawWidth = size.width * baseScaleOf(size) * scale;
  const drawHeight = size.height * baseScaleOf(size) * scale;
  const drawX = (CROP_VIEWPORT_SIZE - drawWidth) / 2 + offset.x - CROP_CIRCLE_INSET;
  const drawY = (CROP_VIEWPORT_SIZE - drawHeight) / 2 + offset.y - CROP_CIRCLE_INSET;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, AVATAR_OUTPUT_SIZE, AVATAR_OUTPUT_SIZE);
  ctx.drawImage(image, drawX * outputScale, drawY * outputScale, drawWidth * outputScale, drawHeight * outputScale);

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) return null;
  const baseName = file.name?.replace(/\.[^.]+$/, "") || "avatar";
  return new File([blob], `${baseName}-avatar.jpg`, { type: "image/jpeg" });
}

function useCropDrag() {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragRef = useRef(null);
  const end = (event) => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null;
  };
  return [offset, {
    onPointerDown: (event) => {
      event.preventDefault();
      dragRef.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, offsetX: offset.x, offsetY: offset.y };
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    onPointerMove: (event) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      setOffset({ x: drag.offsetX + event.clientX - drag.startX, y: drag.offsetY + event.clientY - drag.startY });
    },
    onPointerUp: end,
    onPointerCancel: end,
  }];
}

function CropStage({ imageRef, source, size, scale, offset, handlers, onLoad, onError }) {
  const baseScale = size.width && size.height ? baseScaleOf(size) : 0;
  return (
    <div className="avatar-crop-stage" {...handlers}>
      <img
        ref={imageRef}
        src={source}
        alt=""
        draggable="false"
        className="avatar-crop-image"
        style={{
          width: `${baseScale ? size.width * baseScale * scale : CROP_VIEWPORT_SIZE}px`,
          height: `${baseScale ? size.height * baseScale * scale : CROP_VIEWPORT_SIZE}px`,
          transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px))`,
        }}
        onLoad={onLoad}
        onError={onError}
      />
      <div className="avatar-crop-mask" aria-hidden="true" />
      <div className="avatar-crop-circle" aria-hidden="true" />
    </div>
  );
}

// Hộp cắt ảnh đại diện. source là object URL của file, nơi gọi tạo và giải phóng. onConfirm nhận file JPEG vuông 512px đã cắt.
export default function AvatarCropDialog({ file, source, onCancel, onUnreadable, onConfirm }) {
  const { t } = useTranslation();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [scale, setScale] = useState(1);
  const [offset, dragHandlers] = useCropDrag();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const imageRef = useRef(null);
  const dialogRef = useRef(null);
  const handleKeyDown = useDialogFocus(dialogRef, { open: true, initialSelector: "input" });

  const confirm = async () => {
    if (busy || !size.width) return;
    setBusy(true);
    setError("");
    try {
      const croppedFile = await drawAvatarFile(imageRef.current, file, size, scale, offset);
      if (croppedFile) onConfirm(croppedFile);
      else setError(t("shared.upload.cropFailed"));
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    }
    setBusy(false);
  };

  return createPortal(
    <div ref={dialogRef} onKeyDown={handleKeyDown} className="avatar-crop-backdrop" data-modal-overlay role="dialog" aria-modal="true" aria-label={t("shared.upload.cropAvatar")}>
      <div className="avatar-crop-modal">
        <div className="avatar-crop-header">
          <div>
            <strong>{t("shared.upload.cropAvatar")}</strong>
            <span>{t("shared.upload.cropHelp")}</span>
          </div>
          <button type="button" className="avatar-crop-close" aria-label={t("common.close")} onClick={onCancel} disabled={busy}>
            ×
          </button>
        </div>

        <CropStage
          imageRef={imageRef} source={source} size={size} scale={scale} offset={offset} handlers={dragHandlers}
          onLoad={(event) => setSize({ width: event.currentTarget.naturalWidth, height: event.currentTarget.naturalHeight })}
          onError={onUnreadable}
        />

        <label className="avatar-crop-zoom">
          <span>{t("shared.upload.zoom")}</span>
          <input type="range" min="1" max="6" step="0.01" value={scale} onChange={(event) => setScale(Number(event.target.value))} />
        </label>
        {error && <p className="upload-error">{error}</p>}

        <div className="avatar-crop-actions">
          <button type="button" className="avatar-crop-cancel" onClick={onCancel} disabled={busy}>
            {t("common.cancel")}
          </button>
          <button type="button" className="avatar-crop-confirm" onClick={confirm} disabled={busy || !size.width}>
            {busy ? t("shared.upload.saving") : t("shared.upload.cropAndUpload")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
