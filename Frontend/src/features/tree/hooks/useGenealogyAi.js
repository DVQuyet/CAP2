import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { extractGenealogyAI } from "../../../api/aiServerService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { buildExistingPeopleByName, normalizeAiDraftMembers, normalizeAiDraftRelationships } from "../utils/tree-editor/genealogyAiDraft.js";
import { saveGenealogyAiDraft } from "../utils/tree-editor/genealogyAiSave.js";

function useAiVoiceToggle({ t, language }, { setGenealogyAiError }, genealogyRecognitionRef, genealogyVoiceListening, setGenealogyVoiceListening, appendGenealogyAiTranscript) {
  return useCallback(() => {
    if (genealogyVoiceListening) {
      genealogyRecognitionRef.current?.stop?.();
      setGenealogyVoiceListening(false);
      return;
    }

    const SpeechRecognition =
      typeof window !== "undefined" && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRecognition) {
      setGenealogyAiError(t("common.speechUnsupported"));
      return;
    }

    const hostname = window.location.hostname;
    const isLocalhost = hostname === "localhost" || hostname === "127.0.0.1" || hostname === "::1";
    if (!window.isSecureContext && !isLocalhost) {
      setGenealogyAiError(t("eventsTasks.errors.speechSecureContextRequired"));
      return;
    }

    genealogyRecognitionRef.current?.abort?.();

    const recognition = new SpeechRecognition();
    recognition.lang = language === "en" ? "en-US" : "vi-VN";
    recognition.interimResults = false;
    recognition.continuous = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      if (genealogyRecognitionRef.current !== recognition) return;
      const transcript = Array.from(event.results || [])
        .map((result) => result?.[0]?.transcript || "")
        .join(" ");
      appendGenealogyAiTranscript(transcript);
    };

    recognition.onerror = (event) => {
      if (genealogyRecognitionRef.current !== recognition) return;
      const errorName = event?.error || "";
      if (errorName === "not-allowed") {
        setGenealogyAiError(t("eventsTasks.errors.micBlocked"));
      } else if (errorName === "service-not-allowed") {
        setGenealogyAiError(t("eventsTasks.errors.speechSecureContextRequired"));
      } else if (errorName === "network") {
        setGenealogyAiError(t("eventsTasks.errors.speechNetworkFailed"));
      } else if (errorName === "no-speech") {
        setGenealogyAiError(t("eventsTasks.errors.noSpeechDetected"));
      } else {
        setGenealogyAiError(t("eventsTasks.errors.speechConversionFailed"));
      }
    };

    recognition.onend = () => {
      if (genealogyRecognitionRef.current !== recognition) return;
      setGenealogyVoiceListening(false);
      genealogyRecognitionRef.current = null;
    };

    genealogyRecognitionRef.current = recognition;
    setGenealogyAiError("");
    setGenealogyVoiceListening(true);
    try {
      recognition.start();
    } catch {
      genealogyRecognitionRef.current = null;
      setGenealogyVoiceListening(false);
      setGenealogyAiError(t("eventsTasks.errors.speechConversionFailed"));
    }
  }, [
    appendGenealogyAiTranscript, genealogyRecognitionRef, genealogyVoiceListening, language,
    setGenealogyAiError, setGenealogyVoiceListening, t,
  ]);
}

function useAiVoice(editor, draft) {
  const { t } = editor;
  const { setGenealogyAiPrompt, setGenealogyAiError } = draft;
  const genealogyRecognitionRef = useRef(null);
  const [genealogyVoiceListening, setGenealogyVoiceListening] = useState(false);

  const appendGenealogyAiTranscript = useCallback((text) => {
    const transcript = String(text || "").trim();
    if (!transcript) {
      setGenealogyAiError(t("tree.genealogyAi.errors.emptyTranscript"));
      return;
    }

    setGenealogyAiError("");
    setGenealogyAiPrompt((current) => {
      const prompt = String(current || "").trim();
      if (!prompt) return transcript;
      const separator = /[.!?…]$/.test(prompt) ? " " : ". ";
      return `${prompt}${separator}${transcript}`;
    });
  }, [setGenealogyAiError, setGenealogyAiPrompt, t]);

  useEffect(() => () => {
    const recognition = genealogyRecognitionRef.current;
    genealogyRecognitionRef.current = null;
    recognition?.abort?.();
  }, []);

  const toggleGenealogyAiVoiceInput = useAiVoiceToggle(
    editor, draft, genealogyRecognitionRef, genealogyVoiceListening, setGenealogyVoiceListening, appendGenealogyAiTranscript,
  );

  return { genealogyVoiceListening, appendGenealogyAiTranscript, toggleGenealogyAiVoiceInput };
}

function useAiExtract(editor, draft) {
  const { t } = editor;
  const clanId = editor.clan?.id;
  const {
    genealogyAiPrompt, setGenealogyAiResult, setGenealogyAiDraftMembers, setGenealogyAiDraftRelationships,
    setGenealogyAiError, setGenealogyAiLoading,
  } = draft;
  return useCallback(async () => {
    const prompt = genealogyAiPrompt.trim();
    if (!prompt) {
      setGenealogyAiError(t("tree.genealogyAi.errors.emptyPrompt"));
      return;
    }

    setGenealogyAiLoading(true);
    setGenealogyAiError("");
    setGenealogyAiResult(null);
    try {
      const result = await extractGenealogyAI({
        input_source: "text",
        prompt,
        clan_id: clanId || null,
        context: { screen: "family_tree_editor" },
      });
      setGenealogyAiResult({
        members: Array.isArray(result?.members) ? result.members : [],
        relationships: Array.isArray(result?.relationships) ? result.relationships : [],
        uncertain_items: Array.isArray(result?.uncertain_items) ? result.uncertain_items : [],
        warnings: Array.isArray(result?.warnings) ? result.warnings : [],
        summary: result?.summary || {
          total_members_detected: 0,
          total_relationships_detected: 0,
          needs_human_review: true,
        },
      });
      const draftMembers = normalizeAiDraftMembers(result?.members || []);
      setGenealogyAiDraftMembers(draftMembers);
      setGenealogyAiDraftRelationships(normalizeAiDraftRelationships(result?.relationships || [], draftMembers));
    } catch (error) {
      setGenealogyAiError(friendlyErrorMessage(error, t));
    } finally {
      setGenealogyAiLoading(false);
    }
  }, [
    clanId, genealogyAiPrompt, setGenealogyAiDraftMembers, setGenealogyAiDraftRelationships,
    setGenealogyAiError, setGenealogyAiLoading, setGenealogyAiResult, t,
  ]);
}

function useAiDraft(editor) {
  const { t, people } = editor;
  const [genealogyAiOpen, setGenealogyAiOpen] = useState(false);
  const [genealogyAiPrompt, setGenealogyAiPrompt] = useState("");
  const [genealogyAiResult, setGenealogyAiResult] = useState(null);
  const [genealogyAiDraftMembers, setGenealogyAiDraftMembers] = useState([]);
  const [genealogyAiDraftRelationships, setGenealogyAiDraftRelationships] = useState([]);
  const [genealogyAiError, setGenealogyAiError] = useState("");
  const [genealogyAiLoading, setGenealogyAiLoading] = useState(false);
  const [genealogyAiSaving, setGenealogyAiSaving] = useState(false);

  // Chỉ dựng bảng tên khi hộp thoại mở: cây vài nghìn người mà dựng lại sau mỗi lần kéo thẻ thì chậm.
  const existingPeopleByAiName = useMemo(() => buildExistingPeopleByName(genealogyAiOpen ? people : [], t), [genealogyAiOpen, people, t]);
  const genealogyAiExistingMatches = useMemo(() => {
    const matches = new Map();
    genealogyAiDraftMembers.forEach((member) => {
      const selectedExistingId = Number(member.existing_person_id);
      if (Number.isFinite(selectedExistingId) && selectedExistingId > 0) {
        const selected = people.find((person) => Number(person.id) === selectedExistingId);
        if (selected) matches.set(member.temporary_id, selected);
      }
    });
    return matches;
  }, [genealogyAiDraftMembers, people]);

  return {
    genealogyAiOpen, setGenealogyAiOpen, genealogyAiPrompt, setGenealogyAiPrompt, genealogyAiResult,
    setGenealogyAiResult, genealogyAiDraftMembers, setGenealogyAiDraftMembers,
    genealogyAiDraftRelationships, setGenealogyAiDraftRelationships, genealogyAiError, setGenealogyAiError,
    genealogyAiLoading, setGenealogyAiLoading, genealogyAiSaving, setGenealogyAiSaving,
    existingPeopleByAiName, genealogyAiExistingMatches,
  };
}

export function useGenealogyAi(editor, view) {
  const { canEditAll } = editor;
  const { setMobileTreePanel } = view;
  const draft = useAiDraft(editor);
  const { setGenealogyAiOpen, setGenealogyAiError, setGenealogyAiDraftMembers, setGenealogyAiDraftRelationships } = draft;
  const voice = useAiVoice(editor, draft);
  const submitGenealogyAiExtract = useAiExtract(editor, draft);
  const saveGenealogyAiDraftToTree = () => saveGenealogyAiDraft(editor, draft);

  const openGenealogyAiDialog = useCallback(() => {
    if (!canEditAll) return;
    setMobileTreePanel(null);
    setGenealogyAiOpen(true);
    setGenealogyAiError("");
  }, [canEditAll, setGenealogyAiError, setGenealogyAiOpen, setMobileTreePanel]);

  const updateGenealogyAiDraftMember = useCallback((temporaryId, patch) => {
    setGenealogyAiDraftMembers((current) =>
      current.map((member) => (member.temporary_id === temporaryId ? { ...member, ...patch } : member)),
    );
  }, [setGenealogyAiDraftMembers]);

  const updateGenealogyAiDraftRelationship = useCallback((draftId, patch) => {
    setGenealogyAiDraftRelationships((current) =>
      current.map((relation) => (relation.draft_id === draftId ? { ...relation, ...patch } : relation)),
    );
  }, [setGenealogyAiDraftRelationships]);

  const removeGenealogyAiDraftRelationship = useCallback((draftId) => {
    setGenealogyAiDraftRelationships((current) => current.filter((relation) => relation.draft_id !== draftId));
  }, [setGenealogyAiDraftRelationships]);

  return {
    ...draft, ...voice, submitGenealogyAiExtract, saveGenealogyAiDraftToTree, openGenealogyAiDialog,
    updateGenealogyAiDraftMember, updateGenealogyAiDraftRelationship, removeGenealogyAiDraftRelationship,
  };
}
