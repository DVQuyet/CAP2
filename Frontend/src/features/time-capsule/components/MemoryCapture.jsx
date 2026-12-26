import { formatRecordingTime } from "../model/memoryAlbum.js";

function LiveCapture({
  t, captureMode, recorderState, pendingVideo, autoStopped, switchCamera, facingMode, recordingSeconds,
  liveVideoRefCallback, capturePhoto, uploading, submitting, stopRecording, savePendingVideo,
  startVideoRecording, stopCameraStream,
}) {
  return (
    <div className={`memory-live-capture is-${captureMode}`}>
      <div className="memory-live-topbar">
        <span className="memory-live-mode">
          <span className="material-symbols-outlined">{captureMode === "photo" ? "photo_camera" : "videocam"}</span>
          {captureMode === "photo" ? t("timeCapsule.postMemory.takePhoto") : t("timeCapsule.postMemory.recordVideo")}
        </span>
        <div className="memory-live-topbar-actions">
          {/* Nút đổi camera trước/sau — chỉ hiện khi đang xem live (chưa có pendingVideo) */}
          {!pendingVideo && recorderState !== "recording" && (
            <button
              type="button"
              className="memory-switch-camera"
              onClick={switchCamera}
              title={facingMode === "environment" ? t("timeCapsule.postMemory.switchToFront") : t("timeCapsule.postMemory.switchToBack")} aria-label={facingMode === "environment" ? t("timeCapsule.postMemory.switchToFront") : t("timeCapsule.postMemory.switchToBack")}
            >
              <span className="material-symbols-outlined">flip_camera_ios</span>
            </button>
          )}
          {captureMode === "video" && recorderState === "recording" ? (
            <span className="memory-recording-timer">
              <span className="memory-recording-dot" />
              {formatRecordingTime(recordingSeconds)}
            </span>
          ) : null}
        </div>
      </div>

      {pendingVideo ? (
        <video className="memory-live-video" src={pendingVideo.url} controls playsInline />
      ) : (
        <video className="memory-live-video" ref={liveVideoRefCallback} autoPlay muted playsInline />
      )}

      {pendingVideo && autoStopped ? <p className="memory-note" role="status">{t("timeCapsule.postMemory.recordingAutoStopped")}</p> : null}

      <div className="memory-live-actions">
        {captureMode === "photo" ? (
          <button type="button" className="time-capsule-primary memory-shutter-button" onClick={capturePhoto} disabled={uploading || submitting}>
            <span className="material-symbols-outlined">camera</span>
            {t("timeCapsule.postMemory.captureThisPhoto")}
          </button>
        ) : recorderState === "recording" ? (
          <button type="button" className="time-capsule-danger" onClick={stopRecording}>{t("timeCapsule.postMemory.stopVideo")}</button>
        ) : recorderState === "stopping" ? (
          <button type="button" className="time-capsule-secondary" disabled>{t("timeCapsule.postMemory.processingVideo")}</button>
        ) : pendingVideo ? (
          <button type="button" className="time-capsule-primary" onClick={savePendingVideo} disabled={uploading || submitting}>{uploading ? t("common.uploading") : t("timeCapsule.postMemory.saveVideo")}</button>
        ) : (
          <button type="button" className="time-capsule-primary" onClick={startVideoRecording} disabled={uploading || submitting}>{t("timeCapsule.postMemory.startRecording")}</button>
        )}
        <button type="button" className="time-capsule-secondary" onClick={stopCameraStream} disabled={uploading || recorderState === "stopping" || recorderState === "recording"}>{t("common.closeCamera")}</button>
      </div>
    </div>
  );
}

export default function MemoryCapture({
  t, capture, uploading, submitting, handleFileChange, filePreview, removeAttachedMedia,
}) {
  const { openCamera, recorderState, showLiveCapture, cameraError } = capture;
  return (
    <>
      <div className="memory-capture-tools">
        <label className="memory-upload-box">
          <input type="file" accept="image/*,video/*,audio/*" onChange={handleFileChange} disabled={uploading || submitting} />
          <span className="material-symbols-outlined">upload_file</span>
          <strong>{uploading ? t("common.uploading") : t("timeCapsule.postMemory.uploadFile")}</strong>
          <small>{t("timeCapsule.postMemory.uploadHelp")}</small>
        </label>

        <button type="button" className="memory-capture-button" onClick={() => openCamera("photo")} disabled={uploading || submitting || recorderState === "recording"}>
          <span className="material-symbols-outlined">photo_camera</span>
          <strong>{t("timeCapsule.postMemory.takePhoto")}</strong>
          <small>{t("timeCapsule.postMemory.takePhotoHelp")}</small>
        </button>

        <button type="button" className="memory-capture-button" onClick={() => openCamera("video")} disabled={uploading || submitting || recorderState === "recording"}>
          <span className="material-symbols-outlined">videocam</span>
          <strong>{t("timeCapsule.postMemory.recordVideo")}</strong>
          <small>{t("timeCapsule.postMemory.recordVideoHelp")}</small>
        </button>
      </div>

      {showLiveCapture ? (
        <LiveCapture t={t} uploading={uploading} submitting={submitting} {...capture} />
      ) : null}

      {cameraError ? <div className="memory-camera-error">{cameraError}</div> : null}

      {filePreview && (
        <div className="memory-preview">
          {filePreview.kind === "image" && <img src={filePreview.url} alt={t("timeCapsule.postMemory.previewAlt")} />}
          {filePreview.kind === "video" && <video src={filePreview.url} controls />}
          {filePreview.kind === "audio" && <audio src={filePreview.url} controls />}
          <div className="memory-preview-footer">
            <span>{filePreview.name}</span>
            <button type="button" onClick={removeAttachedMedia} disabled={submitting || uploading}>{t("common.deleteFile")}</button>
          </div>
        </div>
      )}
    </>
  );
}
