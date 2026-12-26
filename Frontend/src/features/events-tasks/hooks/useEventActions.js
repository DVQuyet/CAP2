import { createManagerEventAPI, deleteManagerEventAPI, updateManagerEventAPI } from "../../../api/managerService";
import { friendlyErrorMessage } from "../../../shared/utils/friendlyError";
import { useToast } from "../../../shared/components/ui/toastContext.js";
import { useConfirm } from "../../../shared/components/confirmContext.js";
import { eventFormError, eventPayload } from "../model/taskForms.js";

function createEventHandler({
  t, setError, setMessage, isAdmin, clanId, setSaving, eventForm, setEventForm, aiTaskSuggestions,
  setAiTaskSuggestions, setShowCreateForm, loadData, setSelectedEventId,
}) {
  const submitEvent = async (event) => {
    event.preventDefault();
    setError("");
    setMessage("");
    const validationError = eventFormError(eventForm);
    if (validationError) {
      setError(t(validationError));
      return;
    }
    setSaving(true);
    try {
      const result = await createManagerEventAPI(eventPayload(eventForm, isAdmin, clanId));
      const createdEventId = result?.event_id ? String(result.event_id) : "";
      setMessage(aiTaskSuggestions.length
        ? t("eventsTasks.messages.aiFilling")
        : t("eventsTasks.messages.eventCreated"));
      if (createdEventId) {
        setAiTaskSuggestions((prev) => prev.map((task) => ({ ...task, event_id: createdEventId })));
      }
      setEventForm({ title: "", start_date: "", end_date: "", description: "" });
      setShowCreateForm(false);
      loadData();
      if (createdEventId) {
        setSelectedEventId(createdEventId);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };
  return submitEvent;
}

export default function useEventActions(options) {
  const confirm = useConfirm();
  const feedback = useToast();
  const {
    t, selectedEvent, setError, setMessage, editEventForm, setSaving, isAdmin, clanId,
    setShowEditEventModal, loadData, setSelectedEventId,
  } = options;

  const saveEvent = async (event) => {
    event.preventDefault();
    if (!selectedEvent) return;
    setError("");
    setMessage("");
    const validationError = eventFormError(editEventForm);
    if (validationError) {
      setError(t(validationError));
      return;
    }
    setSaving(true);
    try {
      await updateManagerEventAPI(selectedEvent.id, eventPayload(editEventForm, isAdmin, clanId));
      setMessage(t("eventsTasks.messages.eventUpdated"));
      setShowEditEventModal(false);
      loadData();
    } catch (err) {
      setError(friendlyErrorMessage(err, t));
    } finally {
      setSaving(false);
    }
  };

  const deleteEvent = async () => {
    if (!selectedEvent) return;
    const ok = await confirm({
      title: t("eventsTasks.messages.confirmDeleteEventTitle"),
      message: t("eventsTasks.messages.confirmDeleteEventSubtitle"),
      confirmText: t("common.delete"),
      cancelText: t("common.cancel"),
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteManagerEventAPI(selectedEvent.id, isAdmin && clanId ? { clan_id: Number(clanId) } : {});
      feedback.success(t("eventsTasks.messages.eventDeleted"), { duration: 3500 });
      setShowEditEventModal(false);
      setSelectedEventId("");
      loadData();
    } catch (err) {
      feedback.error(friendlyErrorMessage(err, t), { duration: 3500 });
    }
  };

  return { submitEvent: createEventHandler(options), saveEvent, deleteEvent };
}
