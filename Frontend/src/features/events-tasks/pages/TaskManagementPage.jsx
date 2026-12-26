import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useParams } from "react-router-dom";
import LoadingState from "../../../shared/components/LoadingState";
import ErrorState from "../../../shared/components/ErrorState";
import useTaskFeedback from "../hooks/useTaskFeedback.js";
import useEventSelection from "../hooks/useEventSelection.js";
import useEventForms from "../hooks/useEventForms.js";
import useEventActions from "../hooks/useEventActions.js";
import useTaskActions from "../hooks/useTaskActions.js";
import useAiTasks from "../hooks/useAiTasks.js";
import { ClanFolders, MemberTasks } from "../components/TaskOverview";
import EventList from "../components/EventList";
import EventDetails from "../components/EventDetails";
import TaskGroups from "../components/TaskGroups";
import "./TaskManagementPage.css";

export default function TaskManagementPage({ role = "member", VoiceRecorder }) {
  const { t } = useTranslation();
  const { clanId } = useParams();
  const [aiTaskSuggestions, setAiTaskSuggestions] = useState([]);
  const feedback = useTaskFeedback();
  const { setError, setMessage } = feedback;
  const selection = useEventSelection({ role, clanId, t, setError, setMessage, setAiTaskSuggestions });
  const { isAdmin, isMember, selectedEvent, selectedEventId, setSelectedEventId, selectedTasks } = selection;
  const { loading, loadError, loadData } = selection;
  const forms = useEventForms(selectedEvent);
  const options = {
    t, clanId, isAdmin, setError, setMessage, loadData, selectedEvent, selectedEventId, setSelectedEventId,
    selectedTasks, aiTaskSuggestions, setAiTaskSuggestions, ...forms,
  };
  const eventActions = useEventActions(options);
  const taskActions = useTaskActions(options);
  const ai = useAiTasks(options);

  if (loading || loadError) {
    return (
      <section className="task-page">
        {loading ? <LoadingState variant="rows" /> : <ErrorState error={loadError} onRetry={loadData} />}
      </section>
    );
  }

  let content;
  if (isAdmin && !clanId) {
    content = <ClanFolders t={t} {...selection} {...feedback} />;
  } else if (isMember) {
    content = <MemberTasks t={t} {...selection} {...feedback} {...taskActions} />;
  } else if (selectedEvent) {
    content = (
      <EventDetails
        t={t} selection={selection} feedback={feedback} ai={ai} forms={forms} VoiceRecorder={VoiceRecorder}
        eventActions={eventActions} taskActions={taskActions}
      />
    );
  } else {
    content = (
      <EventList
        t={t} selection={selection} feedback={feedback} ai={ai} forms={forms}
        submitEvent={eventActions.submitEvent} VoiceRecorder={VoiceRecorder}
      />
    );
  }

  return (
    <div className="task-page-admin">
      {content}
      <TaskGroups selection={selection} actions={taskActions} feedback={feedback} />
    </div>
  );
}
