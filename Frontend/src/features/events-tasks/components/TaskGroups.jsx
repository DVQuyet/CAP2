import { useTranslation } from "react-i18next";
import Modal from "../../../shared/components/ui/Modal";
import { taskGroups } from "../model/taskGroups.js";
import TaskList from "./TaskList";

export default function TaskGroups({ selection, actions, feedback }) {
  const { t } = useTranslation();
  const { tasks, events, selectedEvent, isMember, linkedTaskId, closeLinkedTask } = selection;
  const { unlinked, assignments } = taskGroups(tasks, linkedTaskId);
  const listProps = {
    isMember,
    canManage: !isMember,
    savingTaskId: actions.savingTaskId,
    onUpdateStatus: actions.updateTaskStatus,
    onUpdateTask: actions.updateAssignedTask,
    onDeleteTask: actions.deleteAssignedTask,
  };
  // Khi không có sự kiện, MemberTasks đã hiện toàn bộ việc của thành viên.
  const showGroup = !selectedEvent && (!isMember || events.length > 0) && unlinked.length > 0;
  return (
    <>
      {showGroup && (
        <section style={{ marginTop: "1.5rem" }}>
          <TaskList {...listProps} title={t("eventsTasks.placeholders.noEventLinked")} tasks={unlinked} />
        </section>
      )}
      <Modal open={assignments.length > 0} onClose={closeLinkedTask} title={t("eventsTasks.stats.totalTasksLabel")} size="lg">
        {feedback.error && <div className="task-alert is-error" role="alert">{feedback.error}</div>}
        {feedback.message && <div className="task-alert is-success">{feedback.message}</div>}
        <TaskList {...listProps} title={assignments[0]?.event_title || t("eventsTasks.placeholders.noEventLinked")} tasks={assignments} />
      </Modal>
    </>
  );
}
