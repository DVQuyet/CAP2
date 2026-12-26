import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLanguage } from "../../../i18n/LanguageContext";
import { appendTranscript } from "../model/aiTasks.js";

function useRecognition({ t, setError, appendAiPromptText }) {
  const { language } = useLanguage();
  const recognitionRef = useRef(null);
  const [voiceListening, setVoiceListening] = useState(false);

  const toggleAiPromptVoiceInput = useCallback(() => {
    if (voiceListening) {
      recognitionRef.current?.stop?.();
      setVoiceListening(false);
      return;
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setError(t("eventsTasks.errors.speechUnsupported"));
      return;
    }

    recognitionRef.current?.abort?.();

    const recognition = new SpeechRecognition();
    recognition.lang = language === "en" ? "en-US" : "vi-VN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = Array.from(event.results || [])
        .map((result) => result?.[0]?.transcript || "")
        .join(" ");
      appendAiPromptText(transcript);
    };

    recognition.onerror = (event) => {
      const errorName = event?.error || "";

      console.error("Speech recognition error:", errorName, event);

      if (errorName === "not-allowed" || errorName === "service-not-allowed") {
        setError(t("eventsTasks.errors.micBlocked"));
      } else if (errorName === "no-speech") {
        setError(t("eventsTasks.errors.noSpeechDetected"));
      } else if (errorName === "audio-capture") {
        setError(t("eventsTasks.errors.audioCapture"));
      } else if (errorName === "network") {
        setError(t("eventsTasks.errors.speechNetwork"));
      } else if (errorName === "aborted") {
        setError(t("eventsTasks.errors.speechAborted"));
      } else {
        setError(t("eventsTasks.errors.speechFailed", { error: errorName || "unknown" }));
      }

      setVoiceListening(false);
    };

    recognition.onend = () => {
      setVoiceListening(false);
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    setError("");
    setVoiceListening(true);
    try {
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setVoiceListening(false);
      setError(t("eventsTasks.errors.speechConversionFailed"));
    }
  }, [appendAiPromptText, language, voiceListening, setError, t]);

  return { voiceListening, toggleAiPromptVoiceInput, recognitionRef };
}

export default function useAiVoice({ t, setError, setAiPrompt }) {
  const appendAiPromptText = useCallback((text) => {
    const transcript = String(text || "").trim();
    if (!transcript) return;

    setAiPrompt((current) => appendTranscript(current, transcript));
  }, [setAiPrompt]);

  const { voiceListening, toggleAiPromptVoiceInput, recognitionRef } = useRecognition({ t, setError, appendAiPromptText });
  const speechSupported = useMemo(
    () => typeof window !== "undefined" && Boolean(window.SpeechRecognition || window.webkitSpeechRecognition),
    []
  );

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.();
      recognitionRef.current = null;
    };
  }, [recognitionRef]);

  return { speechSupported, voiceListening, toggleAiPromptVoiceInput, appendAiPromptText };
}
