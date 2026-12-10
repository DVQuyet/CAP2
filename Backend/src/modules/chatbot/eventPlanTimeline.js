// Lên kế hoạch sự kiện (mục C, nhóm 2): danh sách việc theo mốc lùi từ ngày tổ chức, giỗ đầu/giỗ hết, ước lượng mâm,
// gợi ý ngày họp họ cuối năm. Hàm thuần: "hôm nay" (now) và hàm đổi âm/dương lịch do nơi gọi truyền vào.
// Nội dung việc là gợi ý chung theo phong tục phổ biến; tên, ngày, số người luôn do handler lấy từ gia phả.

const MILESTONES = [30, 14, 7, 1, 0];
const PEOPLE_PER_TRAY = 6;

const TASKS = {
    death_anniversary: {
        30: 'Thống nhất với gia đình người chủ trì, ngày giờ cúng (ngày chính giỗ, hoặc ngày nghỉ gần nhất trước đó) và dự trù kinh phí.',
        14: 'Báo tin, mời con cháu và họ hàng; chốt số người để tính mâm.',
        7: 'Lau dọn bàn thờ; thăm, sửa sang phần mộ nếu gia đình có lệ; lên thực đơn mâm cỗ.',
        1: 'Đi chợ, sắm lễ vật (hương, hoa, quả, trầu cau, rượu); cúng tiên thường chiều hôm trước nếu theo lệ.',
        0: 'Cúng chính kỵ, con cháu thắp hương; dùng cơm và ghi lại người đến dự.',
    },
    clan_meeting: {
        30: 'Ban liên lạc chốt ngày, nơi họp (nhà thờ họ hoặc nhà trưởng họ), nội dung họp và dự trù kinh phí.',
        14: 'Gửi thông báo, giấy mời tới các chi, nhánh; nhắc đóng góp quỹ họ nếu có.',
        7: 'Chuẩn bị báo cáo: thay đổi gia phả trong năm (sinh, mất, cưới hỏi), thu chi quỹ, việc năm tới.',
        1: 'Dọn dẹp nơi họp; chuẩn bị lễ dâng hương, bàn ghế, âm thanh, nước uống.',
        0: 'Dâng hương tổ tiên, họp theo chương trình, ghi biên bản và cập nhật gia phả.',
    },
    clan_anniversary: {
        30: 'Hội đồng gia tộc chốt ngày giỗ tổ, người chủ tế, phần lễ và phần hội, dự trù kinh phí.',
        14: 'Gửi thông báo tới các chi, nhánh và con cháu ở xa; phân công việc theo chi.',
        7: 'Tu sửa, dọn dẹp nhà thờ họ; viết văn tế hoặc bài khấn; lên thực đơn cỗ.',
        1: 'Sắm lễ vật, bày biện ban thờ; tập dượt nghi lễ nếu có tế.',
        0: 'Làm lễ giỗ tổ, đọc văn tế, con cháu dâng hương; ghi lại người dự và đóng góp.',
    },
    grave_visit: {
        30: 'Chọn ngày (thường quanh tiết Thanh minh hoặc tháng Chạp), thống nhất các phần mộ cần thăm.',
        14: 'Báo con cháu, chia người theo khu mộ; chuẩn bị dụng cụ (cuốc, xẻng, dao phát, chổi).',
        7: 'Liên hệ ban quản lý nghĩa trang nếu cần; mua vôi, sơn, hoa.',
        1: 'Chuẩn bị hương, hoa, quả, nước uống và đồ lễ.',
        0: 'Dọn cỏ, sửa sang và thắp hương các phần mộ; ghi lại vị trí mộ chưa có trong gia phả.',
    },
    longevity: {
        30: 'Thống nhất với con cháu ngày tổ chức, nơi tổ chức, quy mô và kinh phí.',
        14: 'Mời họ hàng, bạn bè của cụ; đặt cỗ hoặc lên thực đơn.',
        7: 'Chuẩn bị lời chúc, quà mừng (áo thọ, khăn, tranh chữ Thọ) và trang trí.',
        1: 'Sắp lễ dâng hương báo tổ tiên; kiểm tra lại số khách.',
        0: 'Dâng hương, con cháu chúc thọ, dùng cỗ; chụp ảnh lưu vào gia phả.',
    },
};

const pad2 = (value) => String(value).padStart(2, '0');
const isoOf = (date) => `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
const dateOfIso = (iso) => {
    const [year, month, day] = String(iso).slice(0, 10).split('-').map(Number);
    return new Date(year, month - 1, day);
};
const addDaysIso = (iso, days) => {
    const date = dateOfIso(iso);
    return isoOf(new Date(date.getFullYear(), date.getMonth(), date.getDate() + days));
};
// Số ngày từ fromIso tới toIso (âm nếu toIso đã qua).
const daysBetween = (fromIso, toIso) => Math.round((dateOfIso(toIso) - dateOfIso(fromIso)) / 86400000);

const WEEKDAYS = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const weekdayOf = (iso) => WEEKDAYS[dateOfIso(iso).getDay()];
const formatIso = (iso) => {
    const [year, month, day] = String(iso).slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
};

// Danh sách việc theo mốc. eventIso null (chưa chọn ngày): mốc chỉ ghi "trước N ngày", không có ngày.
// Mốc đã qua (ngày tổ chức gần hơn 30 ngày): passed = true để nơi trình bày gộp vào "làm ngay".
function buildTimeline({ kind, eventIso = null, now = new Date() }) {
    const tasks = TASKS[kind] || TASKS.clan_meeting;
    const today = isoOf(now);
    return MILESTONES.map((daysBefore) => {
        const dateIso = eventIso ? addDaysIso(eventIso, -daysBefore) : null;
        return { daysBefore, dateIso, passed: Boolean(dateIso && dateIso < today), task: tasks[daysBefore] };
    });
}

const milestoneLabel = (item) => (item.daysBefore === 0 ? 'Đúng ngày' : `Trước ${item.daysBefore} ngày`);

// Dòng chữ của danh sách việc; các mốc đã qua gộp thành một dòng "Làm ngay".
function timelineLines(timeline) {
    const passed = timeline.filter((item) => item.passed);
    const lines = [];
    if (passed.length) lines.push(`- Làm ngay (các mốc trước ${passed[passed.length - 1].daysBefore} ngày đã qua): ${passed.map((item) => item.task).join(' ')}`);
    timeline.filter((item) => !item.passed).forEach((item) => {
        const when = item.dateIso ? `${milestoneLabel(item)} (${formatIso(item.dateIso)})` : milestoneLabel(item);
        lines.push(`- ${when}: ${item.task}`);
    });
    return lines;
}

// Lần giỗ thứ mấy: lấy năm âm lịch của lần giỗ trừ năm âm lịch của ngày mất.
//   1 -> giỗ đầu, 2 -> giỗ hết (đại tường), từ 3 -> giỗ thường. Chỉ biết năm mất (không rõ ngày): chỉ kết luận khi
//   cách từ 4 năm trở lên (chắc chắn đã qua giỗ hết). Thiếu dữ liệu: null.
function anniversaryStage({ deathLunarYear = null, eventLunarYear = null, deathYear = null, eventYear = null }) {
    if (deathLunarYear && eventLunarYear) {
        const count = eventLunarYear - deathLunarYear;
        if (count < 1) return null;
        return { count, stage: count === 1 ? 'first' : count === 2 ? 'second' : 'regular' };
    }
    if (deathYear && eventYear && eventYear - deathYear >= 4) return { count: null, stage: 'regular' };
    return null;
}

const estimateTrays = (people, perTray = PEOPLE_PER_TRAY) => (people > 0 ? Math.ceil(people / perTray) : 0);

// "Họp họ cuối năm" chưa có ngày: gợi ý hai ngày chủ nhật gần nhất trước 23 tháng Chạp (năm âm lịch hiện tại),
// còn ít nhất 14 ngày để kịp báo tin. lunarToSolar(day, month, year) -> iso; solarToLunar(iso) -> { year }.
function suggestYearEndDates({ now = new Date(), lunarToSolar, solarToLunar }) {
    const today = isoOf(now);
    const lunarYear = solarToLunar(today)?.year;
    if (!lunarYear) return null;
    for (const year of [lunarYear, lunarYear + 1]) {
        const limit = lunarToSolar(23, 12, year);
        if (!limit) continue;
        const sundays = [];
        let day = addDaysIso(limit, -1);
        while (sundays.length < 2 && daysBetween(today, day) >= 14) {
            if (dateOfIso(day).getDay() === 0) sundays.push(day);
            day = addDaysIso(day, -1);
        }
        if (sundays.length) return { lunarYear: year, limitIso: limit, dates: sundays.reverse() };
    }
    return null;
}

module.exports = {
    MILESTONES,
    TASKS,
    PEOPLE_PER_TRAY,
    buildTimeline,
    timelineLines,
    anniversaryStage,
    estimateTrays,
    suggestYearEndDates,
    daysBetween,
    weekdayOf,
    formatIso,
    isoOf,
};
