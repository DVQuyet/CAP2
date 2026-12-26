import { findLinkedTask } from "./taskView.js";

export function taskGroups(tasks, linkedTaskId) {
  const linked = findLinkedTask(tasks, linkedTaskId);
  return {
    unlinked: tasks.filter((task) => !task.event_id),
    // Một việc có thể được giao cho nhiều người. Mỗi dòng có id phân công riêng.
    assignments: linked ? tasks.filter((task) => String(task.task_id || task.id) === String(linkedTaskId)) : [],
  };
}
