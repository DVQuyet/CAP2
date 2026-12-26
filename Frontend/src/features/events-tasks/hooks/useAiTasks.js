import { useState } from "react";
import { generateEventFormAI } from "../../../api/aiServerService";
import useRequestScope from "../../../shared/hooks/useRequestScope.js";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { todayIsoDate } from "../../../shared/utils/dateFormat.js";
import { getEventStartDate, getEventEndDate, toDateInput } from "../model/taskView.js";
import { aiEventForm, clampAiTaskCount, existingAiTasks, normalizeAiTasks } from "../model/aiTasks.js";
import useAiVoice from "./useAiVoice.js";

const makeSuggestionId = (index) => `ai-${Date.now()}-${index}-${Math.random().toString(16).slice(2)}`;

function aiEventHandler({
  t, isAdmin, clanId, setError, setMessage, setEventForm, setShowCreateForm, setAiTaskSuggestions,
  aiPrompt, aiLoading, startAiRequest, aiTaskCount, setShowAiEventModal,
}) {
  const requestAiEventCreate = async (overridePrompt = "") => {
    const prompt = String(overridePrompt || aiPrompt).trim();

    if (!prompt || aiLoading) return;

    setError("");
    setMessage("");
    const request = startAiRequest();

    try {
      const requestedCount = clampAiTaskCount(aiTaskCount);
      const result = await generateEventFormAI({
        mode: "event_create",
        prompt: `${prompt}. Hãy tạo đúng ${requestedCount} công việc chuẩn bị cho sự kiện.`,
        requested_task_count: requestedCount,
        today: todayIsoDate(),
        clan_id: isAdmin && clanId ? Number(clanId) : undefined,
        current_event: null,
        existing_tasks: [],
      });
      if (!request.isCurrent()) return;

      if (result.status !== "success") {
        setError(t("eventsTasks.errors.aiNotSupported"));
        return;
      }

      const aiEvent = result.event || {};

      setEventForm(aiEventForm(aiEvent));
      setAiTaskSuggestions(normalizeAiTasks(result.manager_tasks, null, requestedCount, makeSuggestionId));
      setShowCreateForm(true);
      setShowAiEventModal(false);
      setMessage(t("eventsTasks.messages.aiFilling"));
    } catch (err) {
      if (request.isCurrent()) setError(friendlyErrorMessage(err, t));
    } finally {
      request.finish();
    }
  };
  return requestAiEventCreate;
}

function aiTaskHandler({
  t, isAdmin, clanId, setError, setMessage, selectedEvent, selectedTasks, aiTaskSuggestions,
  setAiTaskSuggestions, aiPrompt, aiLoading, startAiRequest, aiTaskCount,
}) {
  const requestAiTaskCreate = async () => {
    if (!selectedEvent || aiLoading) return;

    const prompt = aiPrompt.trim() || "Gợi ý thêm các công việc còn thiếu cho sự kiện này";

    setError("");
    setMessage("");
    const request = startAiRequest();

    try {
      const requestedCount = clampAiTaskCount(aiTaskCount);
      const result = await generateEventFormAI({
        mode: "task_create",
        prompt: `${prompt}. Hãy gợi ý đúng ${requestedCount} công việc rõ ràng, có hạn chót phù hợp.`,
        requested_task_count: requestedCount,
        today: todayIsoDate(),
        clan_id: selectedEvent.clan_id || (isAdmin && clanId ? Number(clanId) : undefined),
        current_event: {
          id: selectedEvent.id,
          title: selectedEvent.title,
          start_date: toDateInput(getEventStartDate(selectedEvent)),
          end_date: toDateInput(getEventEndDate(selectedEvent)),
          description: selectedEvent.description || "",
          clan_id: selectedEvent.clan_id || (isAdmin && clanId ? Number(clanId) : undefined),
        },
        existing_tasks: existingAiTasks(selectedTasks, aiTaskSuggestions, selectedEvent),
      });
      if (!request.isCurrent()) return;

      if (result.status !== "success") {
        setError(t("eventsTasks.errors.aiTaskNotSupported"));
        return;
      }

      setAiTaskSuggestions((prev) => [
        ...prev,
        ...normalizeAiTasks(result.manager_tasks, selectedEvent.id, requestedCount, makeSuggestionId),
      ]);
      setMessage(t("eventsTasks.messages.aiSuggestionsReady"));
    } catch (err) {
      if (request.isCurrent()) setError(friendlyErrorMessage(err, t));
    } finally {
      request.finish();
    }
  };
  return requestAiTaskCreate;
}

export default function useAiTasks(options) {
  const { t, setError, aiTaskSuggestions, setAiTaskSuggestions } = options;
  const [aiPrompt, setAiPrompt] = useState("");
  const [loadingScope, setLoadingScope] = useState(null);
  const [showAiEventModal, setShowAiEventModal] = useState(false);
  const [aiTaskCount, setAiTaskCount] = useState(5);
  const voice = useAiVoice({ t, setError, setAiPrompt });

  // Đổi sự kiện, dòng họ hoặc đóng hộp AI là bỏ yêu cầu đang chạy: kết quả về muộn không được đổ vào sự kiện khác hay form đang nhập tay.
  const { scope, isCurrent } = useRequestScope(`${options.clanId || ""}|${options.selectedEvent?.id || ""}|${showAiEventModal}`);
  const aiLoading = loadingScope === scope;
  const startAiRequest = () => {
    setLoadingScope(scope);
    return {
      isCurrent: () => isCurrent(scope),
      finish: () => setLoadingScope((loading) => (loading === scope ? null : loading)),
    };
  };

  const handleAiTaskCountChange = (event) => {
    const value = event.target.value;
    if (value === "") {
      setAiTaskCount("");
      return;
    }

    const parsed = Number(value);
    if (!Number.isFinite(parsed)) return;

    setAiTaskCount(Math.min(Math.max(Math.round(parsed), 1), 20));
  };

  const updateAiTaskSuggestion = (taskId, patch) => {
    setAiTaskSuggestions((prev) =>
      prev.map((task) =>
        task.id === taskId ? { ...task, ...patch } : task
      )
    );
  };

  const removeAiTaskSuggestion = (taskId) => {
    setAiTaskSuggestions((prev) => prev.filter((task) => task.id !== taskId));
  };

  const selectedAiTaskCount = aiTaskSuggestions.filter((task) => task.selected).length;
  const aiTaskTotal = aiTaskSuggestions.length;
  const currentAiTaskTarget = clampAiTaskCount(aiTaskCount);

  const input = { ...options, aiPrompt, aiLoading, startAiRequest, aiTaskCount, setShowAiEventModal };
  return {
    ...voice, aiPrompt, setAiPrompt, aiLoading, showAiEventModal, setShowAiEventModal, aiTaskCount,
    handleAiTaskCountChange, updateAiTaskSuggestion, removeAiTaskSuggestion,
    selectedAiTaskCount, aiTaskTotal, currentAiTaskTarget, aiTaskSuggestions, setAiTaskSuggestions,
    requestAiEventCreate: aiEventHandler(input), requestAiTaskCreate: aiTaskHandler(input),
  };
}
