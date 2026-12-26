# Rà soát ngày Việt Nam ở Backend

Mốc kiểm tra là 01:00 ngày 15/10/2026 tại Việt Nam, tức 18:00 ngày 14/10 UTC.
Ngày đúng là 15/10, ngày mai là 16/10. Đầu tuần, đầu tháng, giao thừa và 23:59 được kiểm tra riêng.
Đường dẫn dưới đây tính từ `Backend/src/modules`, trừ khi ghi rõ. Số dòng tính sau sửa.
Mã VN nằm trong [test chatbot và gia phả](vietnamDate.chatbot.test.js) và [test lịch, quỹ và thông báo](vietnamDate.backend.test.js).

## Những chỗ đã sửa

| File và dòng | Phụ thuộc trước đây và hậu quả | Test |
|---|---|---|
| `src/shared/utils/vietnamDate.js:1–7`, `src/shared/utils/isoCalendar.js:1–18` | Hàm lấy ngày Việt Nam đã đúng. Bổ sung tách năm tháng ngày, mốc giây nửa đêm UTC+7 và phép tính trên ngày ISO đã xác định. | VN01–06, VN18, VN21, VN30, VN36–37 |
| `chatbot/dataIntentHandlers.js:441–466,473,497–525` | Máy UTC lấy 14/10, kéo lùi khoảng hôm nay, ngày mai, 7 và 60 ngày. Sáng thứ hai có thể chọn sai cả tuần sau, mùng một có thể chọn sai tháng. Lịch người và hai truy vấn dùng cùng cặp ngày ISO. | VN02 |
| `chatbot/anniversaryDates.js:22–33`, `firstAnniversaryHandler.js:25` | Giỗ ngày 14 vẫn được xem là sắp tới, giỗ ngày 15 còn một ngày. Giỗ đầu dùng chung hàm đếm. | VN03–04, chatbot.anniversaryCountdown, chatbot.firstAnniversary |
| `chatbot/eventCommandService.js:9–13,36–53,63–119`, `eventEditCommandService.js:33` | Tạo, sửa, lọc theo thứ hoặc ngày không có năm có thể chọn hôm qua hoặc sai năm âm, dương. | VN05 |
| `chatbot/eventPlanTimeline.js:46–62,98–110`, `eventPlanHandler.js:25,105,148` | Mốc 14/10 chưa bị đánh dấu đã qua, thời gian chuẩn bị thừa một ngày, mừng thọ đầu năm dùng năm cũ. | VN06, VN14 |
| `chatbot/chatbotSuggestionService.js:45–63` | Cửa sổ giỗ, sinh nhật 14 ngày và số ngày còn lại lệch một ngày. | VN07 |
| `chatbot/chatbotFormat.js:48–53`, `personExtraHandler.js:15–35` | Người sinh ngày 15 chưa tăng tuổi. Sinh nhật và số năm sau ngày mất chậm một ngày. Tuổi lúc mất vẫn theo ngày mất. | VN08–10 |
| `chatbot/ageListHandler.js:20–24,38`, `memberListHandler.js:110,112`, `scopedStatsHandler.js:102` | Trước 07:00 ngày 01/01 vẫn dùng năm cũ khi lọc người tròn tuổi, đủ 18 tuổi, cao tuổi nhất và tính tuổi trung bình. | VN11–13 |
| `chatbot/lunarDateHandler.js:25–46` | Ngày âm đã theo Việt Nam. Bỏ bước dựng lại 12 giờ trưa theo máy để tránh quy đổi hai lần sau khi sửa hàm đếm. | VN18, VN37 |
| `calendar/calendar.controller.js:130–138,711–738`, `src/shared/utils/eventStatus.js:4–10` | DB UTC coi sự kiện kết thúc hôm qua vẫn đang diễn ra, sự kiện hôm nay chưa bắt đầu. Năm mặc định cũng có thể sai. | VN19 |
| `calendar/calendar.controller.js:614–615,643,653–699` | DB UTC quét trễ ngày, nhầm ngày đã gửi. Tính hôm nay một lần cho cả lượt, giữ một ngày gửi bù. Đọc giây Unix và chặn gửi trùng ngay từ nửa đêm Việt Nam tại UPDATE. | VN20–21, calendar.yearlyReminders, calendar.reminders.clanScope |
| `calendar/calendar.controller.js:825–837` | Tạo lịch ngày 16 nhắc trước một ngày chưa gửi ngay. So sánh ngày ISO và chọn nhánh lặp theo ngày Việt Nam. | VN22 |
| `calendar/calendar.controller.js:180,367–372,452–455`, `calendarRecurrence.js:12–13`, `reminderOccurrence.js:9` | Phép cộng ngày, lấy năm, kiểm 29/02 trên ngày đã biết không cần giờ máy. Giữ quy tắc lặp và gửi bù. | VN19–22, calendar.personEvents, calendar.yearlyReminders |
| `calendar/lunarConversion.js:6–23`, `member/memberAccount.helpers.js:13–23` | Chuỗi thời điểm 18:00 UTC có thể bị lấy ngày 14. Chuỗi có múi giờ được đổi sang ngày Việt Nam. DATE và giờ không ghi múi giờ giữ nguyên ngày. | VN31–32, VN36, shared.sqlDate |
| `member/memberTask.controller.js:65,79`, `manager/event.service.js:48–53` | Trạng thái thành viên và danh sách, số đếm của quản lý phụ thuộc ngày DB. Truy vấn quản lý ghép sẵn đoạn SQL nên dùng mysql2.format với tham số ngày tại mỗi lần ghép. | VN23–24 |
| `manager/task.service.js:158`, `member/memberRealtime.helpers.js:19`, `invitations/invitation.controller.js:96` | Thông báo hiện 18 giờ thay cho 01 giờ, thư mời có thể hiện ngày hết hạn hôm trước. Chỉ đổi phần hiển thị. | VN33–34 |
| `fund/fund.repository.js:53–55` | Người vừa đủ tuổi 18 còn bị bỏ qua khi tính suất. | VN25, fund.campaigns |
| `fund/fundImport.service.js:16`, `fund/fund.controller.js:217,633` | Thiếu ngày đóng quỹ thì cột DATE có thể nhận ngày 14 từ máy UTC khi nhập Excel, thêm khoản thu hoặc báo nộp. | VN26–27 |
| `fund/fund.controller.js:12,755–768,841` | Năm thống kê và nhóm chi, lọc năm xuất Excel có thể bỏ khoản chi bảy giờ đầu năm. Tính năm từ giây Unix theo UTC+7. | VN28, VN35 |
| `ai/fundSummary.service.js:35,58–59,65,73,77,93` | Máy UTC chọn sai tháng, quý, năm ở ranh giới. DATE(created_at) theo DB đẩy chi đầu ngày sang hôm trước. Dùng khoảng từ nửa đêm đầu kỳ đến trước nửa đêm sau ngày cuối. | VN29–30, ai.fundSummary |
| `genealogy/core/dates.js:81,124` | Ngày đối chiếu UTC khiến trẻ sinh ngày 15 bị coi là sinh trong tương lai. Quy tắc quan hệ và tình trạng sống dùng chung ngày này. | VN15, genealogy.core |
| `genealogy/bookPdf.model.js:187`, `gedcom.service.js:132,142` | Sách và dòng DATE đầu tệp GEDCOM ghi ngày 14 thay vì 15. | VN16–17 |

## Vị trí bị loại khỏi phạm vi

| File và dòng | Đánh giá lúc 01:00 Việt Nam |
|---|---|
| `chatbot/chatbotController.js:1023–1029,1258–1271,1378–1404` | Còn dùng ngày máy khi đếm đến sự kiện, tìm lần sinh nhật/giỗ và lọc 30 ngày để sửa lịch. Có thể dùng hôm qua hoặc năm cũ. Dòng 1423 tính thứ của ngày đã biết. |
| `manager/eventTask.controller.js:178–179` | UPDATE vẫn so CURDATE() nên trạng thái lưu có thể trễ. Các dòng 35,91–92 đọc qua service đã sửa. |
| `admin/admin.controller.js:173–175,800–809,857–869` | Lọc ngày, tuần, tháng và chuỗi 12 tháng dùng giờ DB hoặc máy. Nhóm theo tháng của created_at có thể xếp sai bảy giờ đầu tháng. |
| `manager/member.controller.js:309,356,445`, `genealogy/tree.controller.js:1199,1466`, `genealogy/relationCommand.service.js:32,143`, `Backend/server.js` | Chỉ thấy thời điểm ghi, hết hạn, đọc DATE hoặc truyền thời điểm cho core. Không thấy phép xác định hôm nay sai độc lập ở đây. |

## Các kết quả tìm kiếm giữ nguyên

Các dòng cùng mục đích được gộp lại. Máy UTC và máy UTC+7 cùng chỉ một thời điểm ở 01:00 Việt Nam. Chỉ khi cắt lấy ngày hoặc giờ địa phương mới phát sinh lệch.

| File và dòng | Lý do giữ nguyên |
|---|---|
| `ai/ai.controller.js:37,122`, `ai/postDraft.service.js:27–30` | Đã lấy ngày Việt Nam hoặc dùng ngày cung cấp, giữ nguyên cột DATE. |
| `manager/common.service.js:69,89–93,187–189`, `chatbot/dataIntentHandlers.js:27`, `chatbot/chatbotFormat.js:12`, `genealogy/bookPdf.model.js:39`, `genealogy/gedcom.service.js:33`, `genealogy/core/dates.js:24–26` | mysql2 dựng DATE lúc nửa đêm địa phương. Đọc thành phần cùng múi giờ giữ đúng ngày gốc. Hạn việc đã cho sẵn không tính từ hôm nay. |
| `chatbot/visiblePeople.js:53`, `eventPlanFamily.js:11`, `relationshipEngine.js:76`, `fund/fund.controller.js:151` | Sắp xếp hoặc so thời điểm có sẵn, không cắt ngày hiện tại. |
| `src/shared/validation/validate.js:11–12`, `genealogy/core/dates.js:16`, `genealogy/gedcomParser.js:82`, `fund/fundImport.service.js:6–7`, `ai/fundSummary.service.js:15` | Kiểm ngày hợp lệ, ngày cuối tháng hoặc chuyển đổi khứ hồi trên ngày đã cho. |
| `genealogy/core/kinshipNaming.js:333`, `relationRules.js:49,100,256,518` | Truyền thời điểm sang hàm chung đã sửa. |
| `member/memberMemory.controller.js:48`, `invitations/invitation.service.js:78`, `invitation.controller.js:158,262,331`, `auth/socialAuth.service.js:118` | Lịch đăng và hết hạn theo thời điểm cụ thể. Không có so sánh hôm nay. Chưa xác minh múi giờ nhập scheduled_publish_at với DB thật. |
| `auth/auth.controller.js:327,338–339,389`, `src/shared/utils/passwordChange.js:17`, `treeEditPermissions.js:63,110–116,212–222` | TTL, thời điểm đổi mật khẩu và quyền tạm thời. |
| `payment/payment.controller.js:10,24,34,40,317–332,398,628`, `payment.repository.js:105`, `billing/billing.controller.js:170,303–307,351–363`, `billing.service.js:204,226,269` | Mã giao dịch, thời điểm thanh toán, thời hạn gói và cửa sổ 24 giờ. |
| `src/middleware/rateLimitCore.js:36–53`, `src/platform/cache.js:35–73`, `calendar/calendar.controller.js:251,258`, `chatbot/chatbotSecurity.js:47`, `groqClient.js:56`, `ai/ai.controller.js:349,391` | Cache, giới hạn tần suất và đo thời lượng. |
| `chatbot/clarificationRepository.js:25,28,39`, `clarificationService.js:65`, `conversationMemoryService.js:34–53,68,158–159`, `relationshipEngine.js:391`, `chatbotController.js:1917,2075,2177,2390` | Thời hạn, dấu thời gian và đo thời lượng hội thoại. |
| `src/socket/treeRealtime.js:18`, `manager/moderation.controller.js:50,134,143,179,188,285,293,302,368,377,485,573,681,690,753,762`, `eventTask.controller.js:494,508,863,876,1081,1087,1175,1181,1228` | Thời điểm cập nhật và mã thông báo. |
| `member/memberPost.controller.js:43`, `memberPostInteraction.controller.js:140,193`, `memberRealtime.helpers.js:12,17,70,120`, `memberTask.controller.js:155,174,207` | Thời điểm ghi, hoàn thành việc hoặc phát sự kiện. |
| `calendar/calendar.controller.js:64,614,629,833,837,840`, `fund/fund.controller.js:313,360,669`, `fund/fundImport.service.js:16` | Giữ nguyên cách ghi dấu thời gian gửi, tạo khoản chi và thông báo. |

Hai quy ước ngày sinh 29/02 trong năm không nhuận vẫn khác nhau. Lịch dùng 28/02 (`calendar/calendarRecurrence.js:13`, `calendar/calendar.controller.js:455–456`), chatbot dùng 01/03 (`chatbot/personExtraHandler.js:14–21`). Đây là quy tắc chọn ngày, độc lập với múi giờ.

Không dùng CONVERT_TZ. Với reminder_sent_at kiểu DATETIME, việc đọc giây Unix giả định phiên DB đọc và ghi dùng cùng múi giờ. Test DB giả kiểm tra SQL và tham số, không kiểm chứng cấu hình phiên TiDB hay dữ liệu lịch sử.
