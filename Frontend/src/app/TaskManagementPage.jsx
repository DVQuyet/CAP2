import VoiceRecorder from "../features/voice/components/VoiceRecorder";
import TaskManagementPage from "../features/events-tasks/pages/TaskManagementPage";

// Ghép hai feature ở tầng ứng dụng, giữ cùng điểm tải lazy cho cả ba vai trò.
export default function TaskManagementRoute({ role }) {
  return <TaskManagementPage role={role} VoiceRecorder={VoiceRecorder} />;
}
