# Phân quyền Gia Phả Việt

Đối chiếu với mã ngày 26/12/2026 ở commit `a4d4f82`. Ma trận hành động khớp [permissions.js](../Backend/src/config/permissions.js) (13 hành động), test `permissions.matrix.test.js` đạt. 68 đường dẫn giao diện khớp [routes.jsx](../Frontend/src/app/routes.jsx). Chưa thử bằng trình duyệt hoặc DB.

Cần tra nhanh ai xem được gì thì xem mục [Ai thấy gì](#ai-thấy-gì).

## Vai trò và phạm vi

| Vai trò | Phạm vi |
| --- | --- |
| `member` (3) | Xem và tham gia trong dòng họ có quyền truy cập. Cập nhật việc được giao, quản lý nội dung của mình theo điều kiện từng tính năng. |
| `manager` (2) | Quản lý thành viên, cây, nội dung, sự kiện và quỹ trong dòng họ mình quản lý. |
| `admin` (1) | Quản trị hệ thống và chọn dòng họ khi tính năng hỗ trợ. Quy tắc hỏi với tư cách chính mình vẫn áp dụng. |

Vai trò lấy theo [roles.js](../Backend/src/config/roles.js). Backend xác thực, nạp lại vai trò từ tài khoản và kiểm ở từng API. Các controller/service còn kiểm phạm vi dòng họ, chủ sở hữu hoặc khóa sửa tùy hành động. [authMiddleware.js](../Backend/src/middleware/authMiddleware.js)

## Ma trận hành động Q-5

| Hành động trong `Backend/src/config/permissions.js` | Member | Manager | Admin |
| --- | :-: | :-: | :-: |
| `route.admin` — API quản trị hệ thống, sửa trang giới thiệu và gói cước | — | — | ✓ |
| `route.clanManage` — API quản lý họ, kiểm duyệt, quản lý quỹ | — | ✓ | ✓ |
| `route.clanMember` — API dùng chung như cây, bài viết, trợ lý, ghi âm | ✓ | ✓ | ✓ |
| `route.memberTasks` — đọc việc/sự kiện được giao, cập nhật trạng thái việc của mình | ✓ | — | — |
| `route.reminders` — tự đặt nhắc việc | ✓ | ✓ | — |
| `clan.chooseAny` — chọn dòng họ qua tham số | — | — | ✓ |
| `clan.manage` — quản lý thành viên, sự kiện, quỹ và kiểm duyệt | — | ✓ | ✓ |
| `tree.editAll` — sửa cây toàn quyền trong phạm vi quản lý | — | ✓ | ✓ |
| `tree.viewSensitive` — xem quan hệ nhạy cảm | — | ✓ | ✓ |
| `people.viewContacts` — xem liên hệ người khác theo quyền vai trò | — | ✓ | ✓ |
| `account.assignRole` — gán vai trò manager/member trong phạm vi quản lý | — | ✓ | ✓ |
| `content.autoApprove` — nội dung/hồ sơ được duyệt tự động | — | ✓ | ✓ |
| `system.admin` — tài khoản admin, gói cước, thanh toán và ghi âm toàn hệ thống | — | — | ✓ |

Việc được giao: quản lý xem, sửa, xóa và xác nhận hoàn thành mọi việc trong dòng họ mình, kể cả việc do quản lý khác giao
(trước 26/12/2026 chỉ người giao mới xác nhận hoàn thành được). Admin không giới hạn dòng họ. Quản lý không thao tác được việc đã giao ở dòng họ cũ.
[assignedTask.repository.js](../Backend/src/modules/manager/assignedTask.repository.js)

### Khóa sửa tạm và liên hệ

- Admin/manager cấp khóa cho member. Khóa gắn tài khoản, hồ sơ và dòng họ, có hạn 60 phút từ lúc cấp. Cấp khóa mới thay khóa trước của tài khoản. Backend kiểm khóa còn hạn và kiểm các hồ sơ bị tác động. Phạm vi là cùng đời, đời trên và đời dưới trong cùng họ, hoặc chỉ hồ sơ của member nếu thiếu số đời. [manager.routes.js](../Backend/src/modules/manager/manager.routes.js) · [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js) · [phạm vi và kiểm khóa](../Backend/src/shared/utils/treeEditPermissions.js)
- Member có khóa chỉ sửa thông tin và vị trí trong phạm vi. Backend chặn thêm/xóa người, nối quan hệ, tạo/sửa gia đình và thêm con; cập nhật hồ sơ giới hạn cũng chặn trường quan hệ. Khi lưu bố cục, backend lấy dòng họ từ khóa. Các API bí danh dùng chung chuỗi xác thực và schema ở các route tương ứng. [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js) · [tree.controller.js](../Backend/src/modules/genealogy/tree.controller.js) · [lưu bố cục](../Backend/src/modules/genealogy/treeLayout.controller.js) · [treeRouteChains.js](../Backend/src/modules/genealogy/treeRouteChains.js)
- Trên cây, admin/manager thấy SĐT, email và địa chỉ trong phạm vi đọc. Member thấy liên hệ của chính mình và hồ sơ nằm trong phạm vi khóa hợp lệ đang dùng. Các trường liên hệ còn lại trả `null`. [contactPrivacy.js](../Backend/src/modules/genealogy/contactPrivacy.js) · [memberDashboard.controller.js](../Backend/src/modules/member/memberDashboard.controller.js)

- Hiện trạng chưa chốt: member có khóa còn hạn vẫn lưu được thiết lập bố cục và kiểu cây dùng chung cho cả họ (test `genealogy.editKeyScope.test.js` khóa hành vi này). Chờ người quyết, xem `VIEC_CON_MO.md`.
- Phản hồi sửa người trả cho member dùng khóa không có email đăng nhập, trạng thái tài khoản, tiểu sử chờ duyệt và lý do từ chối.

### Người và gia đình bị ẩn

- Gia đình `visibility = managers`: member chỉ nhận khung gia đình với giá trị trung tính ở loại quan hệ, thứ bậc vợ chồng, tình trạng, độ chính xác ngày và nguồn (`genealogy/treeVisibility.js`).
- Ai bị ẩn: người vợ của gia đình đó (hoặc người chồng, nếu người vợ có nhiều cuộc hôn nhân hơn). Người ấy chỉ biến mất khỏi cây khi không còn cuộc hôn nhân công khai nào và **không có cha mẹ trên cây**. Con vẫn hiện, là con của người còn lại.
- Hệ quả chưa chốt: quan hệ của con gái trong họ thì người vợ bị tách khỏi gia đình, còn người chồng vẫn hiện. Xem `VIEC_CON_MO.md`, mục A3.
- Áp dụng cho member ở: cây, tổng quan, hồ sơ, thống kê, sổ gia phả PDF, trợ lý (cả lịch sử cũ), lịch, nhắc lịch, AI soạn bài, AI viết tiểu sử, danh sách người đọc kỷ niệm và chọn hồ sơ (`genealogy/hiddenPeople.service.js`).
- Danh sách người đọc kỷ niệm và chọn hồ sơ (`/api/me/context/people`) còn bỏ người đã lưu trữ với mọi vai trò.
- **Chưa áp dụng** ở: tên người nộp, người nhận trong sổ quỹ; danh sách người nhận ghi âm; ảnh đại diện khi biết đúng đường dẫn.

### Duyệt, lời mời và giới hạn gói

- Duyệt tài khoản chỉ mở khóa, giữ vai trò đang có. Người gửi nhận thông báo lưu lại khi tài khoản, bài viết, kỷ niệm hoặc hồ sơ được duyệt hay bị từ chối.
- Lời mời của một họ không mở khóa được tài khoản đang chờ duyệt hoặc bị từ chối ở họ khác.
- Member đã hoàn thiện hồ sơ đổi tiểu sử, ảnh đại diện phải qua duyệt, kể cả khi gọi `/api/me/profile`.
- Thêm người, duyệt, nhận lời mời, chuyển họ và nhập GEDCOM đều đếm giới hạn gói của họ nhận sau khi khóa dòng họ (`manager/clanCapacity.service.js`), kể cả với admin.

### Nội dung và việc được giao của thành viên

- Quyền tính theo **dòng họ hiện tại** của tài khoản. Tác giả đã chuyển họ không sửa, xóa được bài viết và kỷ niệm ở họ cũ; quản lý cũng chỉ thao tác trong họ mình đang quản lý. Admin không giới hạn dòng họ (`member/memberAccount.helpers.js`).
- Việc được giao chỉ hiện và cập nhật được khi việc thuộc họ hiện tại. Tên người giao không lùi về email (`member/memberTask.repository.js`).
- Tin "chờ duyệt" chỉ gửi cho quản lý đang ở họ đó (`member/memberRealtime.helpers.js`).
- Góc nhìn đã chọn (`account_people`) chỉ dùng khi người đó còn trong họ hiện tại, trừ admin. Member không chọn được người bị ẩn hoặc đã lưu trữ, kể cả khi gửi thẳng id; người đang chọn mà sau đó bị ẩn hoặc lưu trữ thì quay về hồ sơ của mình (`me/me.service.js`).
- Hồ sơ và trang tổng quan của member không trả vợ/chồng, con của gia đình bị ẩn.
- Kỷ niệm đã duyệt: tác giả luôn xem được. Người trong danh sách đọc chỉ xem được khi phạm vi là `selected`; rời phạm vi này thì danh sách bị xóa. Kỷ niệm hẹn giờ mở theo giờ Việt Nam (`shared/utils/vietnamDateTime.js`), trước giờ đó chỉ tác giả thấy.
- Kỷ niệm **riêng tư** (quyết định của chủ dự án 26/12): chỉ tác giả đọc được nội dung và tải được tệp. Quản lý và admin không thấy trong danh sách, không thấy ở trang duyệt, không sửa, đổi chế độ hay xóa được (trả 404), không tải được tệp đính kèm. Trợ lý và AI viết tiểu sử chỉ đọc kỷ niệm `clan` đã duyệt.
- Riêng tư không qua duyệt: tạo là lưu ngay. Thành viên đổi kỷ niệm riêng tư sang `clan`/`selected` thì kỷ niệm vào hàng chờ duyệt; đổi về riêng tư thì rời hàng chờ.
- Hạn mức riêng tư theo tài khoản: 10 tệp đính kèm và 20 MB (`PRIVATE_MEMORY_MAX_FILES`, `PRIVATE_MEMORY_MAX_MB`); vượt thì 409 `PRIVATE_MEMORY_QUOTA`. Quản lý chỉ xem được số tệp và dung lượng từng thành viên đã dùng (`GET /api/manager/memories/private-usage`), admin phải gửi `clan_id` (`member/privateMemoryQuota.service.js`, `manager/memoryUsage.service.js`).

### Trợ lý gia phả

- Căn cứ dữ liệu trong database của đúng dòng họ và quyền người hỏi. Nêu thiếu dữ liệu khi không có căn cứ. Backend kiểm quyền theo dòng họ, và áp dụng quyền xem quan hệ theo người hỏi. Q-1 ghi nhận bộ kiểm về liên hệ trong phản hồi, metadata và prompt. [chatbotAsk.js](../Backend/src/modules/chatbot/chatbotAsk.js) · [quyền người xem](../Backend/src/modules/chatbot/chatbotContext.js) · [nhật ký Q-1/Q-2](VIEC_CHUA_LAM.md#đợt-25112026--q-1--q-2-trợ-lý-không-lộ-liên-hệ-chỉ-hỏi-với-tư-cách-chính-tài-khoản-nhánh-gộp-q12)
- Chốt 15/11: cả ba vai trò chỉ hỏi với tư cách chính mình. Backend lấy hồ sơ chính từ DB trong đúng họ, hoặc liên kết `self` hợp lệ của tài khoản, sau đó mới dùng hồ sơ của thành viên đang hoạt động làm phương án dự phòng. `/ask` dùng bộ phân giải này. Khi tra đường quan hệ qua `/path`, member bắt đầu từ hồ sơ của mình. Manager/admin có thể tra quan hệ giữa hai người trong dòng họ được phép truy cập. Xem Q8-4. [kế hoạch mục Q](KE_HOACH_TONG_THE.md#L1415) · [viewerPerson.js](../Backend/src/modules/chatbot/viewerPerson.js) · [chatbotLookupEndpoints.js](../Backend/src/modules/chatbot/chatbotLookupEndpoints.js)

## Ai thấy gì

"Quản lý" là quản lý của đúng dòng họ đó. Admin thấy mọi dòng họ. Người họ khác và khách không thấy gì trong bảng này, trừ ảnh đang hiện trên trang chủ công khai.

| Dữ liệu | Chính chủ | Thành viên cùng họ | Quản lý, admin | Mã |
| --- | --- | --- | --- | --- |
| SĐT, email, địa chỉ của người trên cây | ✓ | — ; có khóa sửa thì thấy của người trong phạm vi | ✓ | `genealogy/contactPrivacy.js` |
| Quan hệ "chỉ quản lý thấy" và người bị ẩn | — | — | ✓ | `genealogy/treeVisibility.js` |
| Người đã lưu trữ | Không đăng nhập được | — | ✓, trong kho lưu trữ | `manager/memberArchive.service.js` |
| Bài viết chờ duyệt hoặc bị từ chối, kèm ảnh | ✓ | — | ✓ | `shared/utils/mediaReferences.js` |
| Kỷ niệm chung, đã duyệt | ✓ | ✓ | ✓ | `member/memberMemory.controller.js` |
| Kỷ niệm chọn người đọc | ✓ | Chỉ người được chọn | ✓ | như trên |
| Kỷ niệm riêng tư | ✓ | — | — (admin cũng không; chỉ thấy số tệp và MB đã dùng) | như trên, `shared/utils/mediaReferences.js` |
| Kỷ niệm hẹn giờ, chưa tới giờ | ✓ | — | Chỉ lúc duyệt | như trên |
| Ảnh đại diện, giới thiệu đang chờ duyệt | ✓ | — | ✓ | `member/memberDashboard.controller.js`, `member/memberTree.service.js` |
| Khoản đóng quỹ đã duyệt (tên, số tiền) | ✓ | ✓ | ✓ | `fund/fundTransactions.repository.js` |
| Khoản đóng quỹ chờ duyệt, bị từ chối | ✓ | — | ✓ | như trên |
| Minh chứng đóng quỹ | ✓ | — | ✓ | `shared/utils/mediaReferences.js` |
| Minh chứng chi quỹ, khoản chi chưa duyệt | — | — | ✓ | như trên |
| Lịch cá nhân | ✓ | — | — | `calendar/calendar.repository.js` |
| Lịch chung, giỗ, sinh nhật | ✓ | ✓, trừ của người bị ẩn | ✓ | `calendar/visibleEvents.js` |
| Sự kiện chung do thành viên gửi, đang chờ duyệt hoặc bị từ chối | ✓ | — | ✓ (danh sách chờ duyệt) | `calendar/calendarApproval.js` |
| Email và thông báo nhắc lịch | Người tạo (lịch cá nhân, sự kiện chung chưa duyệt) | Như lịch chung | ✓ | `calendar/reminderRecipients.js` |
| Việc được giao | Người nhận việc | — | ✓ | `member/memberTask.repository.js` |
| Lịch sử hỏi trợ lý | ✓, lọc lại theo quyền hiện tại | — | — | `chatbot/chatbotHistoryScope.js` |
| Gói cước, thanh toán của họ | — | — | ✓ | `payment/payment.routes.js` |
| Địa chỉ máy người gọi | — | — | Chỉ admin, chỉ của chính mình | `/api/admin/diagnostics/client-address` |

Hai trường hợp dễ nhầm:

- **Kỷ niệm đã duyệt nhưng tác giả đã chuyển họ:** vẫn hiện ở họ cũ. Tác giả không sửa, xóa được nữa; quản lý họ cũ làm được.
- **Người đã chuyển họ:** quyền tính theo họ mới. Riêng ảnh của họ cũ có thể vẫn mở được, vì liên kết tài khoản với họ cũ chưa được cập nhật (lỗi còn mở, `VIEC_CON_MO.md` mục B1).

### Kết nối trực tiếp (Socket.IO)

- Chỉ nhận token đăng nhập, kiểm giống API. Token ảnh, tài khoản chờ duyệt, bị khóa, token cấp trước lần đổi mật khẩu đều bị từ chối (`socket/socketAuth.js`).
- Mỗi kết nối chỉ vào kênh của tài khoản mình và kênh của họ mình (`socket/realtimeServer.js`).
- Token hết hạn thì ngắt. Máy chủ kiểm lại tài khoản mỗi 5 phút (`socket/sessionWatch.js`). Khóa tài khoản, đổi vai trò, đổi mật khẩu, lưu trữ thì ngắt ngay; **đổi họ** có thể chậm tới 5 phút.

## Q-8 — Route giao diện × vai trò

68 mẫu đường dẫn của router ứng dụng, gồm 67 đường dẫn cụ thể/tham số và một wildcard. ✓ biểu thị qua cổng vai trò của router hoặc chạy chuyển hướng ghi ở cột cuối. Tính theo tài khoản hoạt động và đã hoàn tất hồ sơ. Trang xác thực/lời mời có điều kiện riêng; cổng chung chuyển khách tới đăng nhập, sai vai trò về `/`, phiên chờ duyệt tới `/waiting` và hồ sơ chưa hoàn tất tới `/complete-profile`. Trang `/` tiếp tục chuyển phiên đăng nhập về khu tương ứng. Menu lấy theo layout và chỉ là điều hướng. Gõ thẳng URL vẫn qua cổng router. [routes.jsx](../Frontend/src/app/routes.jsx) · [ProtectedRoute.jsx](../Frontend/src/shared/components/ProtectedRoute.jsx) · [PublicLayout.jsx](../Frontend/src/layouts/PublicLayout.jsx) · [portalMenus.js](../Frontend/src/layouts/portalMenus.js)

| Đường dẫn | Chưa đăng nhập | Member | Manager | Admin | Ghi chú |
| --- | :-: | :-: | :-: | :-: | --- |
| `/login` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/register` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/clan-register` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/forgot` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/auth/callback` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/forgot-password` | ✓ | ✓ | ✓ | ✓ | Chuyển tới `/forgot` |
| `/waiting` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/account-disabled` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/invite/accept` | ✓ | ✓ | ✓ | ✓ | Điều kiện riêng của trang |
| `/complete-profile` | — | ✓ | ✓ | ✓ |  |
| `/` | ✓ | ✓ | ✓ | ✓ | Phiên đã đăng nhập được chuyển theo vai trò |
| `/tinh-nang` | ✓ | ✓ | ✓ | ✓ |  |
| `/loi-ich` | ✓ | ✓ | ✓ | ✓ |  |
| `/tin-tuc` | ✓ | ✓ | ✓ | ✓ |  |
| `/tin-tuc/:id` | ✓ | ✓ | ✓ | ✓ |  |
| `/huong-dan` | ✓ | ✓ | ✓ | ✓ |  |
| `/privacy-policy` | ✓ | ✓ | ✓ | ✓ |  |
| `/terms` | ✓ | ✓ | ✓ | ✓ |  |
| `/delete-data` | ✓ | ✓ | ✓ | ✓ |  |
| `/user/dashboard` | — | ✓ | ✓ | ✓ |  |
| `/user/family-tree` | — | ✓ | ✓ | ✓ |  |
| `/user/genealogy-book` | — | ✓ | ✓ | ✓ |  |
| `/user/stats` | — | ✓ | ✓ | ✓ | Thống kê dòng họ; member không được tính người bị ẩn qua quan hệ nhạy cảm |
| `/user/posts` | — | ✓ | ✓ | ✓ |  |
| `/posts/general` | — | ✓ | ✓ | ✓ |  |
| `/user/time-capsule` | — | ✓ | ✓ | ✓ |  |
| `/user/tasks` | — | ✓ | — | — | Khớp `route.memberTasks`; manager/admin dùng `/manager/tasks`, `/dashboard/tasks` (Q8-1 đã sửa) |
| `/member/tasks/:taskId` | — | ✓ | — | — | Chuyển tới `/user/tasks?taskId=:taskId` (giữ id) |
| `/user/submissions` | — | ✓ | ✓ | ✓ |  |
| `/user/profile` | — | ✓ | ✓ | ✓ |  |
| `/user/fund` | — | ✓ | ✓ | ✓ |  |
| `/user/calendar` | — | ✓ | ✓ | ✓ |  |
| `/manager` | — | — | ✓ | ✓ | Chuyển tới `/manager/dashboard` |
| `/manager/dashboard` | — | — | ✓ | ✓ |  |
| `/manager/account` | — | — | ✓ | ✓ |  |
| `/manager/invitations` | — | — | ✓ | ✓ |  |
| `/manager/genealogy` | — | — | ✓ | ✓ |  |
| `/manager/genealogy-book` | — | — | ✓ | ✓ |  |
| `/manager/stats` | — | — | ✓ | ✓ |  |
| `/manager/duplicates` | — | — | ✓ | ✓ |  |
| `/manager/tasks` | — | — | ✓ | ✓ |  |
| `/manager/tasks/:taskId` | — | — | ✓ | ✓ |  |
| `/manager/time-capsule` | — | — | ✓ | ✓ |  |
| `/manager/posts` | — | — | ✓ | ✓ |  |
| `/manager/pending` | — | — | ✓ | ✓ |  |
| `/manager/media` | — | — | ✓ | ✓ | Chuyển tới `/manager/posts` |
| `/manager/billing` | — | — | ✓ | ✓ |  |
| `/manager/fund` | — | — | ✓ | ✓ |  |
| `/manager/calendar` | — | — | ✓ | ✓ |  |
| `/dashboard` | — | — | — | ✓ |  |
| `/dashboard/genealogy` | — | — | — | ✓ |  |
| `/dashboard/stats` | — | — | — | ✓ | Chọn dòng họ ở đầu trang (`clan_id`) |
| `/dashboard/posts` | — | — | — | ✓ |  |
| `/dashboard/posts/clan/:clanId` | — | — | — | ✓ |  |
| `/dashboard/tasks` | — | — | — | ✓ |  |
| `/dashboard/tasks/clan/:clanId` | — | — | — | ✓ |  |
| `/dashboard/members` | — | — | — | ✓ |  |
| `/dashboard/landing` | — | — | — | ✓ |  |
| `/dashboard/invitations` | — | — | — | ✓ |  |
| `/dashboard/events` | — | — | — | ✓ | Chuyển tới `/dashboard` |
| `/dashboard/gallery` | — | — | — | ✓ | Chuyển tới `/dashboard` |
| `/dashboard/billing` | — | — | — | ✓ |  |
| `/dashboard/calendar` | — | — | — | ✓ |  |
| `/account` | ✓ | ✓ | ✓ | ✓ | Chuyển tới `/dashboard` |
| `/admin` | ✓ | ✓ | ✓ | ✓ | Chuyển tới `/dashboard` |
| `/member` | ✓ | ✓ | ✓ | ✓ | Chuyển tới `/user/dashboard` |
| `/root/user` | ✓ | ✓ | ✓ | ✓ | Chuyển tới `/dashboard` |
| `*` | ✓ | ✓ | ✓ | ✓ | 404 |

### Nút sửa, xóa và duyệt

| Màn hình | Điều kiện trên giao diện | Kiểm ở backend |
| --- | --- | --- |
| Cây gia phả | Khu user mở chỉ đọc, khóa bật sửa từng nút thuộc phạm vi. Xóa và nút thêm quan hệ chỉ khi có quyền sửa toàn cây (`canAddTreeRelation`, Q8-3). Sổ gia phả dùng dữ liệu đọc từ cây hoặc tổng quan. | Chuỗi quyền của route và bộ kiểm khóa/phạm vi. [UserFamilyTree.jsx](../Frontend/src/features/tree/pages/UserFamilyTree.jsx) · [relationPermissions.js](../Frontend/src/features/tree/model/relationPermissions.js) · [GenealogyBookPage.jsx](../Frontend/src/features/genealogy-book/pages/GenealogyBookPage.jsx) · [treeRouteChains.js](../Backend/src/modules/genealogy/treeRouteChains.js) · [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js) |
| Bài viết và kỷ niệm | Feed và kỷ niệm (cả khu user lẫn manager) hiện nút theo `can_modify` do API trả; thiếu cờ thì tính từ hồ sơ tải từ API, chưa biết thì ẩn (Q8-2, Q8-6). | Tác giả còn ở họ của nội dung, quản lý họ đó, hoặc admin. [postPermissions.js](../Frontend/src/features/posts/model/postPermissions.js) · [memoryPermissions.js](../Frontend/src/features/time-capsule/model/memoryPermissions.js) · [canModifyClanContent](../Backend/src/modules/member/memberAccount.helpers.js) |
| Việc và sự kiện được giao | Chế độ member chỉ có cập nhật trạng thái. Nút sửa/xóa thuộc màn quản lý. | API member chỉ nhận member và thao tác việc được giao. API quản lý nhận admin/manager. [TaskManagementPage.jsx](../Frontend/src/features/events-tasks/pages/TaskManagementPage.jsx) · [TaskList.jsx](../Frontend/src/features/events-tasks/components/TaskList.jsx) · [member.routes.js](../Backend/src/modules/member/member.routes.js) · [memberTask.controller.js](../Backend/src/modules/member/memberTask.controller.js) · [manager.routes.js](../Backend/src/modules/manager/manager.routes.js) |
| Lịch Việt | Dùng `can_edit`/`can_delete` từ API và ẩn thao tác với mục hệ thống. | Service kiểm dòng họ và quyền: người tạo sửa/xóa lịch của mình; quản lý/quản trị chỉ sửa/xóa lịch chung (`global`), không đụng lịch cá nhân của người khác. Thành viên thường tạo hoặc sửa lịch chung thì lịch về trạng thái chờ duyệt (lưu như lịch riêng, chỉ người tạo thấy); quản lý/quản trị của dòng họ duyệt hoặc từ chối kèm lý do ở khung "Sự kiện chung chờ duyệt" trên trang lịch, duyệt xong mới hiện và mới nhắc cả họ (quyết định 26/12, `calendarApproval.service.js`). [VietnamCalendarPage.jsx](../Frontend/src/features/calendar/pages/VietnamCalendarPage.jsx) · [calendar.service.js](../Backend/src/modules/calendar/calendar.service.js) · [canManageCalendarEvent](../Backend/src/modules/calendar/calendarEvent.mapper.js) |
| Quỹ | Khu member hiển thị quỹ và luồng báo khoản đóng. Sửa chiến dịch và duyệt giao dịch thuộc khu quản lý. | Member chỉ ghi khoản của mình ở trạng thái chờ duyệt. API quản lý quỹ chỉ nhận admin/manager. [MemberFundPage.jsx](../Frontend/src/features/fund/pages/MemberFundPage.jsx) · [ClanFundPage.jsx](../Frontend/src/features/fund/pages/ClanFundPage.jsx) · [fundTransactions.service.js](../Backend/src/modules/fund/fundTransactions.service.js) · [manager.routes.js](../Backend/src/modules/manager/manager.routes.js) |
| Kiểm duyệt, tài khoản, gói cước và trang giới thiệu | Các thao tác quản trị nằm trong màn manager/admin tương ứng, sau cổng route. | API lời mời, kiểm duyệt và thanh toán dòng họ nhận admin/manager. Tài khoản hệ thống, chỉnh gói và trang giới thiệu chỉ admin. [invitation.routes.js](../Backend/src/modules/invitations/invitation.routes.js) · [manager.routes.js](../Backend/src/modules/manager/manager.routes.js) · [payment.routes.js](../Backend/src/modules/payment/payment.routes.js) · [admin.routes.js](../Backend/src/modules/admin/admin.routes.js) · [billing.routes.js](../Backend/src/modules/billing/billing.routes.js) · [siteContent.routes.js](../Backend/src/modules/site-content/siteContent.routes.js) |

### Nghi vấn và đề xuất sửa

Member gõ thẳng các URL `/manager/*` và `/dashboard/*` có khai báo sẽ bị cổng giao diện chặn. Các alias `/admin`, `/account`, `/root/user` đi qua một bước chuyển hướng rồi gặp cổng của `/dashboard`. Chưa thấy trang quản trị hoặc quản lý nào member mở được qua router chính.

| Mã | Mức ban đầu | Hiện tượng lúc phát hiện | Trạng thái |
| --- | --- | --- | --- |
| Q8-1 | Vừa | Cổng `/user/tasks` và alias cũ chỉ nhận member. Alias giữ mã việc trong `taskId`. [routes.jsx](../Frontend/src/app/routes.jsx) · [MemberTaskRedirect.jsx](../Frontend/src/features/events-tasks/pages/MemberTaskRedirect.jsx) | **Đã sửa** ở `b566f74`. |
| Q8-2 | Thấp | Kỷ niệm ở khu user ép chế độ member, nên manager/admin thiếu nút quản lý kỷ niệm của người khác tại đó. Feed bài viết lại dùng ID vai trò từ bộ nhớ trình duyệt và giá trị dự phòng 0 có thể làm hiện nút. Backend kiểm quyền và chủ sở hữu theo tài khoản thật; thiếu quyền thì trả 403. [routes.jsx](../Frontend/src/app/routes.jsx) · [memoryPermissions.js](../Frontend/src/features/time-capsule/model/memoryPermissions.js) · [postPermissions.js](../Frontend/src/features/posts/model/postPermissions.js) · [canModifyClanContent](../Backend/src/modules/member/memberAccount.helpers.js) | **Đã sửa** ở `a97273a` + `4f42b76`, gộp main qua `0089420` (QA PASS). Route không còn truyền `role` thừa cho trang kỷ niệm. |
| Q8-3 | Thấp | Thẻ người hiện nút thêm quan hệ theo `canEdit` của từng nút, nên có thể hiện với khóa giới hạn. Xóa đã dùng quyền sửa toàn cây. Backend từ chối các hành động tạo người/gia đình và nối quan hệ khi dùng khóa giới hạn. [TreeNodeCard.jsx](../Frontend/src/features/tree/components/TreeNodeCard.jsx) · [relationPermissions.js](../Frontend/src/features/tree/model/relationPermissions.js) · [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js) | **Đã sửa** ở `3bbeb5b`, gộp main qua `0089420`: ẩn nút nếu thiếu quyền sửa toàn cây. |
| Q8-4 | Vừa | `/path` dùng hồ sơ chính mình với member và cho manager/admin chọn điểm đầu khi tra A–B. Backend tiếp tục kiểm quyền đọc dòng họ. Quy tắc hỏi với tư cách chính mình của `/ask` áp dụng cho cả ba vai trò. [chatbotLookupEndpoints.js](../Backend/src/modules/chatbot/chatbotLookupEndpoints.js) | **Đã sửa** ở `2b3f967` đối với member. |
| Q8-5 | Cao | Member bị chặn tại API. Manager chỉ chạy nhắc lịch trong họ quản lý và nhận tổng hợp của họ đó. Admin có thể chạy toàn hệ thống. [calendar.routes.js](../Backend/src/modules/calendar/calendar.routes.js) · [truy vấn](../Backend/src/modules/calendar/calendarReminder.repository.js) · [handler](../Backend/src/modules/calendar/calendar.controller.js) | **Đã sửa** ở `9e4832b`. |
| Q8-6 | Thấp | API bảng tin chưa trả `author_id` hoặc `can_modify`, trong khi giao diện dùng `author_id` để hiện nút cho tác giả. Backend vẫn kiểm chủ sở hữu ở API ghi. [memberPostInteraction.controller.js](../Backend/src/modules/member/memberPostInteraction.controller.js) · [postPermissions.js](../Frontend/src/features/posts/model/postPermissions.js) | **Đã sửa** ở `4f42b76`: danh sách bài viết và kỷ niệm trả `can_modify` theo quyền hiệu lực. |

### Cần thử trên trình duyệt

- Với khách và ba vai trò, mở URL trực tiếp của từng khu, các alias, URL chi tiết và URL sai. Kiểm cả phiên chờ duyệt, hồ sơ chưa hoàn tất và phiên đổi vai trò.
- Với member, kiểm nút thêm/sửa/xóa trên cây khi chưa có khóa, có khóa trong/ngoài đời được cấp, rồi khi khóa hết hạn. Kiểm lại sau khi tải trang.
- Với hai tài khoản cùng họ và một tài khoản họ khác, kiểm quyền sửa/xóa bài viết, kỷ niệm, lịch và cập nhật việc được giao. Với manager/admin kiểm riêng khi mở chế độ member bằng URL trực tiếp.
- Dùng môi trường thử nghiệm để xác minh hồi quy điểm bắt đầu tra quan hệ và phạm vi nhắc lịch ở Backend.

## Quyền xem ảnh và tệp

Áp dụng cho `/api/media/:id` và `/uploads/*` (mã: `Backend/src/shared/utils/mediaAccess.js`, `mediaReferences.js`). Xét lần lượt:

0. Tệp đang nằm trong kỷ niệm **riêng tư** của người khác (và do chính người đó tải lên, hoặc không rõ người tải): chỉ chủ kỷ niệm xem được. Admin và quản lý bị xét như thành viên thường, tức chỉ còn bước 3 (`isLockedByPrivateMemory`).
1. Admin và người tải tệp lên: xem được.
2. Người đang ở dòng họ ghi trên tệp (dòng họ hiện tại của hồ sơ, không tính liên kết họ cũ còn sót): xem được ảnh đại diện, kể cả của người bị ẩn nếu biết đường dẫn. Ảnh bài viết và tệp loại `other` (kỷ niệm, minh chứng quỹ, mã QR) thì quản lý xem được ngay, thành viên xét tiếp bước 3.
3. Người thấy được một dòng dữ liệu trong họ mình đang dùng tệp (theo id hoặc theo URL đã lưu):
   - hồ sơ trên cây, bài viết đã duyệt, mã QR đợt quỹ: cả họ; bài chờ duyệt hoặc bị từ chối: tác giả và quản lý;
   - kỷ niệm: đúng người đọc được kỷ niệm đó (riêng tư, người được chọn, chờ duyệt, hẹn giờ); danh sách người được chọn chỉ có tác dụng khi kỷ niệm đang ở chế độ chọn người đọc, riêng tư thì chỉ tác giả;
   - minh chứng đóng quỹ: người nộp và quản lý; minh chứng chi: quản lý.
4. Còn lại, kể cả chưa đăng nhập hoặc chỉ có khóa `?k=`: trả 404, trừ ảnh đang hiện trên trang chủ công khai.

Tải theo đoạn (`Range`, 206/416) đi qua đúng các bước trên trước khi đọc nội dung hay cho biết dung lượng. `/api/media/limits` công khai, chỉ có số giới hạn.

Bước 3 thay cho cột chủ sở hữu ở tệp cũ. Vì quyền suy từ dữ liệu nên `middleware/mediaReferenceGuard.js` chặn việc lưu id/URL của tệp
mà người gửi không xem được (403 `MEDIA_FORBIDDEN`). Bảng mới có cột trỏ tới tệp phải thêm vào `SOURCES` trong `mediaReferences.js`.
