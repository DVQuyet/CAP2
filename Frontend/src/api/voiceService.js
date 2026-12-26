import { buildApiUrl } from "../services/api";
import { getMediaToken } from "../shared/utils/auth";
import i18n from "../i18n/i18n";
import { assertUploadSize } from "./mediaUpload";

const BASE_URL = "/api/voice";

const getAuthHeaders = () => {
  const token = localStorage.getItem("auth_token") || localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
};

const parseResponse = async (response, fallbackMessage) => {
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof result.message === "string" && result.message ? result.message : fallbackMessage;
    const error = new Error(message);
    error.status = response.status;
    error.data = result;
    throw error;
  }
  return result;
};

export const uploadVoiceRecording = async (blob, options = {}) => {
  await assertUploadSize(blob, "voice");
  const formData = new FormData();
  formData.append("audio", blob, options.filename || "recording.webm");
  if (options.durationSeconds) {
    formData.append("duration_seconds", String(Math.round(options.durationSeconds)));
  }

  const response = await fetch(buildApiUrl(`${BASE_URL}/recordings`), {
    method: "POST",
    headers: getAuthHeaders(),
    body: formData,
  });

  return parseResponse(response, i18n.t("apiErrors.voice.upload"));
};

export const getVoiceRecording = async (id) => {
  const response = await fetch(buildApiUrl(`${BASE_URL}/recordings/${id}`), {
    headers: getAuthHeaders(),
  });

  return parseResponse(response, i18n.t("apiErrors.voice.loadResult"));
};

export const getVoiceRecordings = async (limit = 50) => {
  const response = await fetch(buildApiUrl(`${BASE_URL}/recordings?limit=${encodeURIComponent(limit)}`), {
    headers: getAuthHeaders(),
  });

  return parseResponse(response, i18n.t("apiErrors.voice.loadList"));
};

export const updateVoiceTranscript = async (id, transcript) => {
  const response = await fetch(buildApiUrl(`${BASE_URL}/recordings/${encodeURIComponent(id)}/transcript`), {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify({ transcript }),
  });

  return parseResponse(response, i18n.t("apiErrors.voice.updateTranscript"));
};

export const retryVoiceRecording = async (id) => {
  const response = await fetch(buildApiUrl(`${BASE_URL}/recordings/${encodeURIComponent(id)}/retry`), {
    method: "POST",
    headers: getAuthHeaders(),
  });

  return parseResponse(response, i18n.t("apiErrors.voice.retry"));
};

export const getVoiceRecipientOptions = async () => {
  const response = await fetch(buildApiUrl(`${BASE_URL}/recordings/recipient-options`), {
    headers: getAuthHeaders(),
  });

  return parseResponse(response, i18n.t("apiErrors.voice.loadRecipients"));
};

export const sendVoiceRecording = async (id, payload) => {
  const response = await fetch(buildApiUrl(`${BASE_URL}/recordings/${encodeURIComponent(id)}/send`), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...getAuthHeaders(),
    },
    body: JSON.stringify(payload),
  });

  return parseResponse(response, i18n.t("apiErrors.voice.send"));
};

export const getVoiceRecordingAudioUrl = (id) => {
  // <audio> không gửi được header: dùng token media (không phải JWT đăng nhập) trên URL.
  const token = getMediaToken();
  const query = token ? `?token=${encodeURIComponent(token)}` : "";
  return buildApiUrl(`${BASE_URL}/recordings/${encodeURIComponent(id)}/audio${query}`);
};
