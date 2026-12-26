import { useCallback, useEffect, useRef, useState } from "react";
import { loadUploadLimits } from "../../../api/mediaUpload";
import { acquireMediaStream, stopMediaStream } from "../../../shared/utils/mediaStream.js";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { limitFor } from "../../../shared/utils/uploadLimits";
import { fitsNextChunk, RECORDING_OPTIONS } from "../model/recordingLimit.js";

function releaseCapture(cameraRequestRef, streamRef, recorderRef, recordingTimerRef) {
  cameraRequestRef.current += 1;
  stopMediaStream(streamRef.current);
  if (recorderRef.current && recorderRef.current.state !== "inactive") {
    recorderRef.current.stop();
  }
  if (recordingTimerRef.current) window.clearInterval(recordingTimerRef.current);
}

function useCaptureLifecycle(captureMode, cameraStream, filePreview, pendingVideo, recorderState) {
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const liveVideoRef = useRef(null);
  const recorderRef = useRef(null);
  const recordedChunksRef = useRef([]);
  const streamRef = useRef(null);
  const cameraRequestRef = useRef(0); // tăng khi mở lại, hủy hoặc rời trang: yêu cầu cũ bị bỏ
  const recordingTimerRef = useRef(null);

  // Ref callback: lưu ref khi element mount
  const liveVideoRefCallback = useCallback((videoEl) => {
    liveVideoRef.current = videoEl;
    if (videoEl && streamRef.current) {
      videoEl.srcObject = streamRef.current;
      videoEl.play().catch(() => {});
    }
  }, []);

  // useEffect backup: gán srcObject sau khi captureMode thay đổi và element đã mount
  useEffect(() => {
    if (!streamRef.current) return;
    if (captureMode !== "photo" && captureMode !== "video") return;
    // Dùng requestAnimationFrame để chờ DOM render xong
    const raf = requestAnimationFrame(() => {
      if (liveVideoRef.current && streamRef.current && !liveVideoRef.current.srcObject) {
        liveVideoRef.current.srcObject = streamRef.current;
        liveVideoRef.current.play().catch(() => {});
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [captureMode, cameraStream]);

  useEffect(() => {
    return () => {
      if (filePreview?.url) URL.revokeObjectURL(filePreview.url);
    };
  }, [filePreview?.url]);

  useEffect(() => {
    return () => {
      if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
    };
  }, [pendingVideo?.url]);

  useEffect(() => {
    return () => {
      releaseCapture(cameraRequestRef, streamRef, recorderRef, recordingTimerRef);
    };
  }, []);

  useEffect(() => {
    if (recorderState !== "recording") {
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
      return;
    }

    const startedAt = Date.now();
    recordingTimerRef.current = window.setInterval(() => {
      setRecordingSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);

    return () => {
      if (recordingTimerRef.current) {
        window.clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }
    };
  }, [recorderState]);

  return {
    liveVideoRefCallback, liveVideoRef, recorderRef, recordedChunksRef, streamRef, cameraRequestRef,
    recordingSeconds, setRecordingSeconds,
  };
}

function getCameraActions(t, refs, state, setters) {
  const { cameraRequestRef, streamRef, liveVideoRef } = refs;
  const { cameraStream, pendingVideo, recorderState, facingMode, captureMode } = state;
  const {
    setPendingVideo, setCameraStream, setCaptureMode, setRecorderState, setRecordingSeconds, setCameraError, setFacingMode,
  } = setters;

  const stopCameraStream = () => {
    cameraRequestRef.current += 1;
    stopMediaStream(cameraStream);
    stopMediaStream(streamRef.current);
    streamRef.current = null;
    if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
    setPendingVideo(null);
    setCameraStream(null);
    setCaptureMode("none");
    setRecorderState("idle");
    setRecordingSeconds(0);
    setCameraError("");
  };

  const openCamera = async (mode, facing = "environment") => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError(t("timeCapsule.errors.cameraUnsupported"));
      return;
    }
    cameraRequestRef.current += 1;
    const requestId = cameraRequestRef.current;
    try {
      stopMediaStream(cameraStream);
      if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
      setPendingVideo(null);
      setCameraError("");

      // Thử facingMode được chọn, fallback về video: true nếu không hỗ trợ
      const audio = mode !== "photo";
      const stream = await acquireMediaStream(
        [{ video: { facingMode: facing }, audio }, { video: true, audio }],
        () => cameraRequestRef.current === requestId,
      );
      if (!stream) return;

      streamRef.current = stream;
      // Gán srcObject trực tiếp nếu video element đã mount
      if (liveVideoRef.current) {
        liveVideoRef.current.srcObject = stream;
        liveVideoRef.current.play().catch(() => {});
      }
      setCameraStream(stream);
      setFacingMode(facing);
      setCaptureMode(mode);
      setRecorderState("idle");
      setRecordingSeconds(0);
    } catch (err) {
      setCameraError(t("timeCapsule.errors.cameraOpen"));
    }
  };

  const switchCamera = async () => {
    if (recorderState === "recording") return; // Không đổi khi đang quay
    const nextFacing = facingMode === "environment" ? "user" : "environment";
    await openCamera(captureMode, nextFacing);
  };

  return { stopCameraStream, openCamera, switchCamera };
}

const pickRecorderMimeType = (mode) => {
  const candidates = mode === "audio"
    ? ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"]
    : ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"];
  return candidates.find((type) => window.MediaRecorder?.isTypeSupported?.(type)) || "";
};

// Gom dữ liệu quay; sắp chạm giới hạn tải lên thì tự dừng để đoạn đã quay vẫn dùng được.
function collectChunks(recorder, mode, chunks, onAutoStop) {
  let limit = Infinity;
  loadUploadLimits().then((limits) => { limit = limitFor(limits, `${mode}/webm`); });
  const recorded = { total: 0, largest: 0 };
  recorder.ondataavailable = (event) => {
    const size = event.data?.size || 0;
    if (!size) return;
    chunks.push(event.data);
    recorded.total += size;
    recorded.largest = Math.max(recorded.largest, size);
    if (recorder.state === "recording" && !fitsNextChunk(recorded, limit)) {
      recorder.stop();
      onAutoStop();
    }
  };
}

function getRecorder(t, setError, uploadMemoryBlob, pendingVideo, refs, setters) {
  const { recordedChunksRef, recorderRef, streamRef } = refs;
  const {
    setCameraError, setCameraStream, setCaptureMode, setRecorderState, setPendingVideo, setRecordingSeconds, setAutoStopped,
  } = setters;

  const startRecordingWithStream = (stream, mode) => {
    if (!window.MediaRecorder) {
      setCameraError(t("timeCapsule.errors.mediaRecorderUnsupported"));
      return;
    }
    recordedChunksRef.current = [];
    const mimeType = pickRecorderMimeType(mode);
    const recorder = new MediaRecorder(stream, { ...RECORDING_OPTIONS, ...(mimeType ? { mimeType } : {}) });
    recorderRef.current = recorder;
    setAutoStopped(false);
    collectChunks(recorder, mode, recordedChunksRef.current, () => {
      setRecorderState("stopping");
      setAutoStopped(true);
    });
    recorder.onerror = () => {
      setCameraError(t("timeCapsule.errors.recordingData"));
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setCameraStream(null);
      setCaptureMode("none");
      setRecorderState("idle");
    };
    recorder.onstop = async () => {
      try {
        const blobType = recorder.mimeType || (mode === "audio" ? "audio/webm" : "video/webm");
        const blob = new Blob(recordedChunksRef.current, { type: blobType });
        if (!blob.size) {
          setCameraError(t("timeCapsule.errors.emptyRecording"));
          if (mode === "video") {
            setCaptureMode("none");
            setRecorderState("idle");
          }
          return;
        }
        const extension = blobType.includes("mp4") ? (mode === "audio" ? "m4a" : "mp4") : "webm";
        if (mode === "video") {
          const filename = `ky-niem-video-${Date.now()}.${extension}`;
          if (pendingVideo?.url) URL.revokeObjectURL(pendingVideo.url);
          setPendingVideo({ blob, url: URL.createObjectURL(blob), filename });
          setRecorderState("recorded");
          return;
        }
        await uploadMemoryBlob(blob, `ky-niem-${mode === "audio" ? "ghi-am" : "video"}-${Date.now()}.${extension}`);
      } catch (err) {
        setError(friendlyErrorMessage(err, t));
      } finally {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        if (mode !== "video") {
          // Video mode: giữ captureMode để hiển thị preview, chỉ clear stream thật
          setCameraStream(null);
          setCaptureMode("none");
          setRecorderState("idle");
        } else {
          // Video mode: stream đã stop nhưng giữ captureMode + pendingVideo để user xem preview
          setCameraStream(null);
        }
      }
    };
    recorder.start(1000); // fire ondataavailable mỗi 1 giây, tránh mất data
    setRecordingSeconds(0);
    setRecorderState("recording");
  };

  return startRecordingWithStream;
}

export default function useMemoryCapture(t, setError, filePreview, uploadMemoryBlob) {
  const [captureMode, setCaptureMode] = useState("none");
  const [cameraStream, setCameraStream] = useState(null);
  const [facingMode, setFacingMode] = useState("environment"); // "environment" = camera sau, "user" = camera trước
  const [recorderState, setRecorderState] = useState("idle");
  const [cameraError, setCameraError] = useState("");
  const [pendingVideo, setPendingVideo] = useState(null);
  const [autoStopped, setAutoStopped] = useState(false); // dừng vì sắp đạt giới hạn dung lượng
  const refs = useCaptureLifecycle(captureMode, cameraStream, filePreview, pendingVideo, recorderState);
  const { liveVideoRefCallback, liveVideoRef, recorderRef, recordingSeconds, setRecordingSeconds } = refs;
  const state = { cameraStream, pendingVideo, recorderState, facingMode, captureMode };
  const setters = {
    setPendingVideo, setCameraStream, setCaptureMode, setRecorderState, setRecordingSeconds, setCameraError, setFacingMode,
    setAutoStopped,
  };
  const { stopCameraStream, openCamera, switchCamera } = getCameraActions(t, refs, state, setters);
  const startRecordingWithStream = getRecorder(t, setError, uploadMemoryBlob, pendingVideo, refs, setters);
  const showLiveCapture = (captureMode === "photo" || captureMode === "video") && (cameraStream || pendingVideo);

  const capturePhoto = async () => {
    const video = liveVideoRef.current;
    if (!video) return;
    const width = video.videoWidth || 1280;
    const height = video.videoHeight || 720;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.drawImage(video, 0, 0, width, height);
    canvas.toBlob(async (blob) => {
      if (!blob) {
        setError(t("timeCapsule.errors.capturePhoto"));
        return;
      }
      const saved = await uploadMemoryBlob(blob, `ky-niem-${Date.now()}.jpg`);
      if (saved) stopCameraStream();
    }, "image/jpeg", 0.92);
  };

  const startVideoRecording = () => {
    if (!cameraStream) return;
    startRecordingWithStream(cameraStream, "video");
  };

  const stopRecording = () => {
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
      setRecorderState("stopping");
    }
  };

  const savePendingVideo = async () => {
    if (!pendingVideo?.blob) return;
    const saved = await uploadMemoryBlob(pendingVideo.blob, pendingVideo.filename);
    if (saved) stopCameraStream();
  };

  return {
    captureMode, recorderState, facingMode, cameraError, pendingVideo, autoStopped, recordingSeconds, liveVideoRefCallback,
    showLiveCapture, stopCameraStream, openCamera, switchCamera, capturePhoto, startVideoRecording,
    stopRecording, savePendingVideo,
  };
}
