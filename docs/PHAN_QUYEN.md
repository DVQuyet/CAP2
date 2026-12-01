# Phân quyền Gia Phả Việt

Đã kiểm bằng đọc mã tại `6316542`. Bảng hành động dùng bản nháp Q-5 ở worktree riêng, vì vậy bảng route và các nhận xét mô tả mã hiện tại trước khi gộp Q-5. Chưa chạy trình duyệt, API hoặc DB trong đợt này.

## Vai trò và phạm vi

| Vai trò | Phạm vi |
| --- | --- |
| `member` (3) | Xem và tham gia trong dòng họ có quyền truy cập. Cập nhật việc được giao, quản lý nội dung của mình theo điều kiện từng tính năng. |
| `manager` (2) | Quản lý thành viên, cây, nội dung, sự kiện và quỹ trong dòng họ mình quản lý. |
| `admin` (1) | Quản trị hệ thống và chọn dòng họ khi tính năng hỗ trợ. Quy tắc hỏi với tư cách chính mình vẫn áp dụng. |

Vai trò lấy theo [roles.js](../Backend/src/config/roles.js#L5). Backend xác thực, nạp lại vai trò từ tài khoản và kiểm ở từng API. Các controller/service còn kiểm phạm vi dòng họ, chủ sở hữu hoặc khóa sửa tùy hành động. [authMiddleware.js](../Backend/src/middleware/authMiddleware.js#L82)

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

### Khóa sửa tạm và liên hệ

- Admin/manager cấp khóa cho member. Khóa gắn tài khoản, hồ sơ và dòng họ, có hạn 60 phút từ lúc cấp. Cấp khóa mới thay khóa trước của tài khoản. Backend kiểm khóa còn hạn và kiểm các hồ sơ bị tác động. Phạm vi là cùng đời, đời trên và đời dưới trong cùng họ, hoặc chỉ hồ sơ của member nếu thiếu số đời. [manager.routes.js](../Backend/src/modules/manager/manager.routes.js#L19) · [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js#L58) · [phạm vi và kiểm khóa](../Backend/src/shared/utils/treeEditPermissions.js#L169)
- Member có khóa chỉ sửa thông tin và vị trí trong phạm vi. Backend chặn thêm/xóa người, nối quan hệ, tạo/sửa gia đình và thêm con; cập nhật hồ sơ giới hạn cũng chặn trường quan hệ. Khi lưu bố cục, backend lấy dòng họ từ khóa. Các API bí danh dùng chung chuỗi xác thực và schema ở các route tương ứng. [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js#L245) · [tree.controller.js](../Backend/src/modules/genealogy/tree.controller.js#L798) · [lưu bố cục](../Backend/src/modules/genealogy/tree.controller.js#L1006) · [treeRouteChains.js](../Backend/src/modules/genealogy/treeRouteChains.js#L8)
- Trên cây, admin/manager thấy SĐT, email và địa chỉ trong phạm vi đọc. Member thấy liên hệ của chính mình và hồ sơ nằm trong phạm vi khóa hợp lệ đang dùng. Các trường liên hệ còn lại trả `null`. [contactPrivacy.js](../Backend/src/modules/genealogy/contactPrivacy.js#L1) · [member.controller.js](../Backend/src/modules/member/member.controller.js#L709)

### Trợ lý gia phả

- Căn cứ dữ liệu trong database của đúng dòng họ và quyền người hỏi. Nêu thiếu dữ liệu khi không có căn cứ. Backend kiểm quyền theo dòng họ, và áp dụng quyền xem quan hệ theo người hỏi. Q-1 ghi nhận bộ kiểm về liên hệ trong phản hồi, metadata và prompt. [chatbotController.js](../Backend/src/modules/chatbot/chatbotController.js#L182) · [quyền người xem](../Backend/src/modules/chatbot/chatbotController.js#L2002) · [nhật ký Q-1/Q-2](VIEC_CHUA_LAM.md#đợt-25112026--q-1--q-2-trợ-lý-không-lộ-liên-hệ-chỉ-hỏi-với-tư-cách-chính-tài-khoản-nhánh-gộp-q12)
- Chốt 15/11: cả ba vai trò chỉ hỏi với tư cách chính mình. Backend lấy hồ sơ chính từ DB trong đúng họ, hoặc liên kết `self` hợp lệ của tài khoản, sau đó mới dùng hồ sơ của thành viên đang hoạt động làm phương án dự phòng. `/ask` dùng bộ phân giải này. Endpoint đường quan hệ còn chênh lệch, xem Q8-4. [kế hoạch mục Q](KE_HOACH_TONG_THE.md#L1415) · [viewerPerson.js](../Backend/src/modules/chatbot/viewerPerson.js#L3) · [chatbotController.js](../Backend/src/modules/chatbot/chatbotController.js#L2096)

## Q-8 — Route giao diện × vai trò

65 mẫu đường dẫn của router ứng dụng, gồm 64 đường dẫn cụ thể/tham số và một wildcard. ✓ biểu thị qua cổng vai trò của router hoặc chạy chuyển hướng ghi ở cột cuối. Tính theo tài khoản hoạt động và đã hoàn tất hồ sơ. Trang xác thực/lời mời có điều kiện riêng; cổng chung chuyển khách tới đăng nhập, sai vai trò về `/`, phiên chờ duyệt tới `/waiting` và hồ sơ chưa hoàn tất tới `/complete-profile`. Trang `/` tiếp tục chuyển phiên đăng nhập về khu tương ứng. Menu lấy theo layout và chỉ là điều hướng. Gõ thẳng URL vẫn qua cổng router. [routes.jsx](../Frontend/src/app/routes.jsx#L85) · [ProtectedRoute.jsx](../Frontend/src/shared/components/ProtectedRoute.jsx#L6) · [PublicLayout.jsx](../Frontend/src/layouts/PublicLayout.jsx#L17) · [portalMenus.js](../Frontend/src/layouts/portalMenus.js)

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
| `/user/posts` | — | ✓ | ✓ | ✓ |  |
| `/posts/general` | — | ✓ | ✓ | ✓ |  |
| `/user/tasks` | — | ✓ | — | — | Khớp `route.memberTasks`; manager/admin dùng `/manager/tasks`, `/dashboard/tasks` (Q8-1 đã sửa) |
| `/user/time-capsule` | — | ✓ | ✓ | ✓ |  |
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
| Cây gia phả | Khu user mở chỉ đọc, khóa bật sửa từng nút thuộc phạm vi. Xóa chỉ khi có quyền sửa toàn cây. Nút thêm quan hệ dùng điều kiện riêng chưa khớp, xem Q8-3. Sổ gia phả dùng dữ liệu đọc từ cây hoặc tổng quan. | Chuỗi quyền của route và bộ kiểm khóa/phạm vi. [UserFamilyTree.jsx](../Frontend/src/features/tree/pages/UserFamilyTree.jsx#L332) · [TreeCanvasLayers.jsx](../Frontend/src/features/tree/components/TreeCanvasLayers.jsx#L109) · [GenealogyBookPage.jsx](../Frontend/src/features/genealogy-book/pages/GenealogyBookPage.jsx#L22) · [treeRouteChains.js](../Backend/src/modules/genealogy/treeRouteChains.js#L8) · [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js#L245) |
| Bài viết và kỷ niệm | Feed hiện nút theo vai trò hoặc tác giả. Kỷ niệm hiện cho tác giả hoặc chế độ manager. Xem Q8-2 về chênh lệch khi vào khu user. | Tác giả hoặc vai trò có quyền kiểm duyệt dòng họ của nội dung. [GeneralPosts.jsx](../Frontend/src/features/posts/pages/GeneralPosts.jsx#L690) · [TimeCapsulePage.jsx](../Frontend/src/features/time-capsule/pages/TimeCapsulePage.jsx#L97) · [member.controller.js](../Backend/src/modules/member/member.controller.js#L2256) |
| Việc và sự kiện được giao | Chế độ member chỉ có cập nhật trạng thái. Nút sửa/xóa thuộc màn quản lý. | API member chỉ nhận member và thao tác việc được giao. API quản lý nhận admin/manager. [TaskManagementPage.jsx](../Frontend/src/features/events-tasks/pages/TaskManagementPage.jsx#L1165) · [TaskList](../Frontend/src/features/events-tasks/pages/TaskManagementPage.jsx#L1985) · [member.routes.js](../Backend/src/modules/member/member.routes.js#L22) · [member.controller.js](../Backend/src/modules/member/member.controller.js#L1791) · [manager.routes.js](../Backend/src/modules/manager/manager.routes.js#L55) |
| Lịch Việt | Dùng `can_edit`/`can_delete` từ API và ẩn thao tác với mục hệ thống. | Controller kiểm dòng họ và quyền sửa/xóa lịch. [VietnamCalendarPage.jsx](../Frontend/src/features/calendar/pages/VietnamCalendarPage.jsx#L620) · [calendar.controller.js](../Backend/src/modules/calendar/calendar.controller.js#L1010) · [xóa lịch](../Backend/src/modules/calendar/calendar.controller.js#L1068) |
| Quỹ | Khu member hiển thị quỹ và luồng báo khoản đóng. Sửa chiến dịch và duyệt giao dịch thuộc khu quản lý. | Member chỉ ghi khoản của mình ở trạng thái chờ duyệt. API quản lý quỹ chỉ nhận admin/manager. [MemberFundPage.jsx](../Frontend/src/features/fund/pages/MemberFundPage.jsx) · [ClanFundPage.jsx](../Frontend/src/features/fund/pages/ClanFundPage.jsx#L377) · [fund.controller.js](../Backend/src/modules/fund/fund.controller.js#L242) · [manager.routes.js](../Backend/src/modules/manager/manager.routes.js#L96) |
| Kiểm duyệt, tài khoản, gói cước và trang giới thiệu | Các thao tác quản trị nằm trong màn manager/admin tương ứng, sau cổng route. | API lời mời, kiểm duyệt và thanh toán dòng họ nhận admin/manager. Tài khoản hệ thống, chỉnh gói và trang giới thiệu chỉ admin. [invitation.routes.js](../Backend/src/modules/invitations/invitation.routes.js#L16) · [manager.routes.js](../Backend/src/modules/manager/manager.routes.js#L32) · [payment.routes.js](../Backend/src/modules/payment/payment.routes.js#L8) · [admin.routes.js](../Backend/src/modules/admin/admin.routes.js#L13) · [billing.routes.js](../Backend/src/modules/billing/billing.routes.js#L28) · [siteContent.routes.js](../Backend/src/modules/site-content/siteContent.routes.js#L13) |

### Nghi vấn và đề xuất sửa

Member gõ thẳng các URL `/manager/*` và `/dashboard/*` có khai báo sẽ bị cổng giao diện chặn. Các alias `/admin`, `/account`, `/root/user` đi qua một bước chuyển hướng rồi gặp cổng của `/dashboard`. Chưa thấy trang quản trị hoặc quản lý nào member mở được qua router chính.

| Mã | Mức | Đã kiểm bằng đọc mã | Đề xuất |
| --- | --- | --- | --- |
| Q8-1 | Vừa | Manager/admin vào được `/user/tasks` qua URL trực tiếp, nhưng trang gọi API member vì nhận `role="member"`. Backend chặn theo vai trò. Alias cũ bỏ `:taskId` khi chuyển tới trang việc. [routes.jsx](../Frontend/src/app/routes.jsx#L119) · [TaskManagementPage.jsx](../Frontend/src/features/events-tasks/pages/TaskManagementPage.jsx#L499) · [member.routes.js](../Backend/src/modules/member/member.routes.js#L22) | Khớp cổng UI với `route.memberTasks`; giữ đích việc nếu alias vẫn còn dùng. |
| Q8-2 | Thấp | Kỷ niệm ở khu user ép chế độ member, nên manager/admin thiếu nút quản lý kỷ niệm của người khác tại đó. Feed bài viết lại dùng ID vai trò từ bộ nhớ trình duyệt và giá trị dự phòng 0 có thể làm hiện nút. Backend kiểm quyền và chủ sở hữu theo tài khoản thật; thiếu quyền thì trả 403. [routes.jsx](../Frontend/src/app/routes.jsx#L125) · [TimeCapsulePage.jsx](../Frontend/src/features/time-capsule/pages/TimeCapsulePage.jsx#L97) · [GeneralPosts.jsx](../Frontend/src/features/posts/pages/GeneralPosts.jsx#L398) · [điều kiện nút](../Frontend/src/features/posts/pages/GeneralPosts.jsx#L690) · [member.controller.js](../Backend/src/modules/member/member.controller.js#L2256) | Dùng chung điều kiện sửa/xóa do API trả hoặc tính từ quyền hiệu lực và phạm vi, mặc định ẩn nếu thiếu quyền. |
| Q8-3 | Thấp | Thẻ người hiện nút thêm quan hệ theo `canEdit` của từng nút, nên có thể hiện với khóa giới hạn. Xóa đã dùng quyền sửa toàn cây. Backend từ chối các hành động tạo người/gia đình và nối quan hệ khi dùng khóa giới hạn. [TreeNodeCard.jsx](../Frontend/src/features/tree/components/TreeNodeCard.jsx#L84) · [TreeCanvasLayers.jsx](../Frontend/src/features/tree/components/TreeCanvasLayers.jsx#L109) · [treeEditPermissions.js](../Backend/src/shared/utils/treeEditPermissions.js#L257) | Dùng điều kiện quyền sửa quan hệ riêng cho nút thêm quan hệ. |
| Q8-4 | Vừa | Backend giữ kiểm phạm vi dòng họ và quyền xem nhưng endpoint đường quan hệ lấy góc nhìn từ đầu vào thay vì bộ phân giải hồ sơ chính mình. Quy tắc Q-2 chưa được áp dụng đồng đều. [chatbotRoutes.js](../Backend/src/modules/chatbot/chatbotRoutes.js#L8) · [chatbotController.js](../Backend/src/modules/chatbot/chatbotController.js#L2644) | Áp dụng cùng bộ phân giải góc nhìn với `/ask` và bổ sung hồi quy cho cả ba vai trò. |
| Q8-5 | Cao | Backend chặn member ở API chạy nhắc lịch, nhưng cho manager chạy tác vụ toàn hệ thống. Trình xử lý không lọc dòng họ và trả tổng hợp theo sự kiện. Đây là luồng nhắc lịch, tách với gửi ghi âm đến hạn của Q-4. [calendar.routes.js](../Backend/src/modules/calendar/calendar.routes.js#L11) · [calendar.controller.js](../Backend/src/modules/calendar/calendar.controller.js#L816) · [handler](../Backend/src/modules/calendar/calendar.controller.js#L1091) | Chỉ cho admin gọi luồng toàn hệ thống, hoặc giới hạn truy vấn, thao tác và kết quả theo dòng họ của manager. |

### Cần thử trên trình duyệt

- Với khách và ba vai trò, mở URL trực tiếp của từng khu, các alias, URL chi tiết và URL sai. Kiểm cả phiên chờ duyệt, hồ sơ chưa hoàn tất và phiên đổi vai trò.
- Với member, kiểm nút thêm/sửa/xóa trên cây khi chưa có khóa, có khóa trong/ngoài đời được cấp, rồi khi khóa hết hạn. Kiểm lại sau khi tải trang.
- Với hai tài khoản cùng họ và một tài khoản họ khác, kiểm quyền sửa/xóa bài viết, kỷ niệm, lịch và cập nhật việc được giao. Với manager/admin kiểm riêng khi mở chế độ member bằng URL trực tiếp.
- Dùng môi trường thử nghiệm để xác minh thêm chênh lệch góc nhìn trợ lý và phạm vi nhắc lịch ở Backend.
