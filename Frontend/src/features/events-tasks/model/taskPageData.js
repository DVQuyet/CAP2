import { getAdminClanTasks, getAdminClans, getAdminMembers } from "../../../api/adminService";
import { getManagerEventsAPI, getMembers, getTasksAPI } from "../../../api/managerService";
import { getMemberEvents, getMemberTasks } from "../../../api/memberService";
import { nextCursorOf } from "../../../shared/utils/pagination";
import { asArray, isAssignableMember } from "./taskMembers.js";

export const EVENTS_PAGE_SIZE = 30;

export const EMPTY_TASK_PAGE = {
  clans: [],
  clan: null,
  members: [],
  tasks: [],
  events: [],
  eventsNextBeforeId: null,
};

function withEvents(eventData) {
  return { events: asArray(eventData.events), eventsNextBeforeId: nextCursorOf(eventData) };
}

// Tải dữ liệu trang nhiệm vụ theo vai trò. clans chỉ có ở trang admin chưa chọn clan.
export async function loadTaskPageData({ isAdmin, isMember, clanId }) {
  if (isAdmin && !clanId) {
    const data = await getAdminClans();
    return { ...EMPTY_TASK_PAGE, clans: asArray(data.clans) };
  }

  if (isMember) {
    const [taskData, eventData] = await Promise.all([getMemberTasks(), getMemberEvents({ limit: EVENTS_PAGE_SIZE })]);
    return { ...EMPTY_TASK_PAGE, tasks: asArray(taskData.tasks), ...withEvents(eventData) };
  }

  if (isAdmin && clanId) {
    const [taskData, memberData, eventData] = await Promise.all([
      getAdminClanTasks(clanId),
      getAdminMembers(),
      getManagerEventsAPI({ clan_id: clanId, limit: EVENTS_PAGE_SIZE }),
    ]);
    return {
      ...EMPTY_TASK_PAGE,
      clan: taskData.clan || null,
      tasks: asArray(taskData.tasks),
      ...withEvents(eventData),
      members: asArray(memberData.members).filter(
        (member) => Number(member.clan_id) === Number(clanId) && isAssignableMember(member),
      ),
    };
  }

  const [taskRows, memberRows, eventData] = await Promise.all([
    getTasksAPI(),
    getMembers(),
    getManagerEventsAPI({ limit: EVENTS_PAGE_SIZE }),
  ]);
  return {
    ...EMPTY_TASK_PAGE,
    tasks: asArray(taskRows),
    ...withEvents(eventData),
    members: asArray(memberRows).filter((member) => isAssignableMember(member)),
  };
}
