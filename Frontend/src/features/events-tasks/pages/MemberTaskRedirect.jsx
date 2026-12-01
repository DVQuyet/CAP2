import { Navigate, useParams } from "react-router-dom";
import { memberTaskLink } from "../utils/taskLinks";

export default function MemberTaskRedirect() {
  const { taskId } = useParams();
  return <Navigate to={memberTaskLink(taskId)} replace />;
}
