import { getAdminClanTasks, getAdminClans, getAdminMembers } from "../../../api/adminService";
import { getManagerEventsAPI, getMembers, getTasksAPI } from "../../../api/managerService";
import { getMemberEvents, getMemberTasks } from "../../../api/memberService";
import { fillEventWindow, firstPageLimit, toEventPage } from "./eventWindow.js";
import { asArray, isAssignableMember } from "./taskMembers.js";

export const EMPTY_TASK_PAGE = {
  clans: [],
  clan: null,
  members: [],
  tasks: [],
  events: [],
  eventsNextBeforeId: null,
};

// Một trang sự kiện theo vai trò; manager/admin dùng chung endpoint, admin kèm clan đang xem.
export function fetchTaskEvents({ isAdmin, isMember, clanId }, params) {
  if (isMember) return getMemberEvents(params);
  return getManagerEventsAPI({ ...params, clan_id: isAdmin && clanId ? clanId : undefined });
}

// Tải dữ liệu trang nhiệm vụ theo vai trò. clans chỉ có ở trang admin chưa chọn clan.
// getWindow() trả { count, keepId }: số sự kiện đang hiện và sự kiện đang chọn, để tải lại không làm mất.
export async function loadTaskPageData({ isAdmin, isMember, clanId, getWindow }) {
  if (isAdmin && !clanId) {
    const data = await getAdminClans();
    return { ...EMPTY_TASK_PAGE, clans: asArray(data.clans) };
  }

  const fetchEvents = (params) => fetchTaskEvents({ isAdmin, isMember, clanId }, params);
  const firstEvents = () => fetchEvents({ limit: firstPageLimit(getWindow().count) });
  const allEvents = (eventData) => fillEventWindow(toEventPage(eventData), fetchEvents, getWindow);

  if (isMember) {
    const [taskData, eventData] = await Promise.all([getMemberTasks(), firstEvents()]);
    return { ...EMPTY_TASK_PAGE, tasks: asArray(taskData.tasks), ...(await allEvents(eventData)) };
  }

  if (isAdmin && clanId) {
    const [taskData, memberData, eventData] = await Promise.all([
      getAdminClanTasks(clanId),
      getAdminMembers(),
      firstEvents(),
    ]);
    return {
      ...EMPTY_TASK_PAGE,
      clan: taskData.clan || null,
      tasks: asArray(taskData.tasks),
      ...(await allEvents(eventData)),
      members: asArray(memberData.members).filter(
        (member) => Number(member.clan_id) === Number(clanId) && isAssignableMember(member),
      ),
    };
  }

  const [taskRows, memberRows, eventData] = await Promise.all([
    getTasksAPI(),
    getMembers(),
    firstEvents(),
  ]);
  return {
    ...EMPTY_TASK_PAGE,
    tasks: asArray(taskRows),
    ...(await allEvents(eventData)),
    members: asArray(memberRows).filter((member) => isAssignableMember(member)),
  };
}
