# Kế hoạch sửa giao diện sau đợt quét 23/12/2026

Nhánh quét: `d2312-quet` (từ `9cc3fa8`). Đợt này chỉ quét và lập kế hoạch, chưa sửa mã.

## 1. Đã quét những gì

- Quét máy: 48 trang × 6 cỡ màn hình (360x640, 390x844, 768x1024, 1024x768, 1280x800, 1920x1080) × 4 vai (khách, thành viên,
  quản trị họ, admin) = 288 lượt, chụp ảnh cả trang, chạy bộ dò bố cục `e2e/scan/detect.js`, ghi lỗi console và API.
- Soi tay + tương tác: 5 lượt soi (trang công khai, cổng thành viên, cổng quản trị họ, cổng admin, cây và sổ gia phả) xem ảnh và mở
  menu, ngăn kéo, hộp thoại, khung chat AI, cây 48 và 120 người (dữ liệu giả ở trình duyệt, không ghi DB).
- Kết quả máy: không trang nào vỡ (error boundary), không lỗi JavaScript, 1 API lỗi 500.
- Kết quả soi: 23 lỗi nặng (đã gộp trùng giữa các vai); lỗi vừa và nhẹ theo báo cáo từng lượt soi là 50 và 49 mục, chưa gộp trùng
  (lịch, sidebar, quỹ, kỷ niệm, chữ tối trên nền đỏ lặp lại ở nhiều vai).
- Dấu ✔ = người điều phối đã mở ảnh hoặc mã đối chiếu lại. Mục không có dấu là theo báo cáo của lượt soi, cần xác nhận khi bắt tay sửa.

Giới hạn: chỉ chạy Chromium (chưa thử Safari iOS, bàn phím ảo thật); DB thử có 5 người nên phần "nhiều dữ liệu" dùng dữ liệu giả;
chưa thử lưu/xóa thật, xuất PNG/PDF thật, billing có giao dịch, form `/invite/accept` có token thật, đăng nhập Google/Facebook.

Ảnh bằng chứng: `e2e/scan/out/<cỡ>/<vai>/` và `e2e/scan/out-tuong-tac/<phạm vi>/` (không đưa vào git, ~500MB).

## 2. Gốc rễ chung (sửa một chỗ, hết nhiều lỗi)

| # | Gốc rễ | Lỗi sinh ra |
|---|---|---|
| R1 | Thứ tự lớp không theo thang chung: `styles/tokens.css:78-81` có 4 mức nhưng 20 chỗ tự đặt số từ 2000 tới 2147483600 | Nút AI (7000) nổi trên ngăn kéo menu (80) và thanh trên (5000/60); khung chat che chuông và bảng thông báo; hộp thoại admin (10001) nằm trên toast |
| R2 | CSS của trang này lọt sang trang khác (selector toàn cục, `!important`, import theo trang) | Dashboard quản trị họ mất kiểu cho tới khi mở trang Tài khoản; `.close-btn` của `App.css` làm nút × quỹ văng ra ngoài; màu tiêu đề đổi sau khi đi qua trang Sự kiện |
| R3 | Chiều cao header công khai viết cứng (96–120px) trong khi header thật cao 151px (desktop) và 169px (mobile) | Tiêu đề trang và link "Về trang chủ" bị header che |
| R4 | Sidebar 3 cổng thiếu `flex-shrink: 0` và vùng menu cuộn không có dấu hiệu | Bề rộng sidebar nhảy theo trang (180–264px); 2–4 mục menu bị giấu ở 1280x800 và 1024x768 |
| R5 | Nội dung đặt thẳng lên nền đỏ sẫm với màu chữ tối | Tiêu đề, trạng thái rỗng, icon ở ~10 trang gần như không đọc được |
| R6 | Hộp thoại tự viết từng trang, không dùng `shared/components/ui/Modal` | Hộp cao hơn màn hình không cuộn được, nút đóng ngoài màn hình, thiếu `role="dialog"` |
| R7 | `backdrop-filter` trên khung chứa làm `position: fixed` bám theo khung thay vì màn hình | Hộp thoại/bảng của cây ở vai thành viên bị nút Menu và AI đè |

## 3. Thứ tự sửa

Mỗi đợt một worktree, một nhánh; Codex/agy sửa, Claude kiểm. Xong mỗi đợt chạy lại bộ quét (`e2e/scan`) và bộ kiểm tra trong CLAUDE.md.
Ràng buộc: không làm file cũ dài thêm (nhiều file dính lỗi đã quá 400 dòng, sửa bằng cách tách hoặc thay thế), không thêm mã hex,
chuỗi mới qua i18n hai ngôn ngữ, kiểu thẻ cây chỉ sửa ở `TreeCard.css`/`TreeCardExtras.css`/`TreeLines.css`.

### Đợt 1 — Lỗi làm hỏng chức năng (nhỏ, ít rủi ro, làm trước)

Trạng thái: ĐÃ SỬA 23/12/2026 trên nhánh `d2312-quet` (Codex Astra 6.3 sửa, Claude kiểm). Kiểm lại trên trình duyệt bằng
`e2e/scan/kiem-dot1.mjs` (14/14 đạt) và `e2e/scan/kiem-dot1-quy.mjs` (20/20 đạt). Chưa kiểm câu SQL 1.1 trên DB thật.

| # | Lỗi | Chỗ sửa | Cách sửa | Cỡ |
|---|---|---|---|---|
| 1.1 ✔ | Kỷ niệm: `GET /api/member/memories/reader-options` trả 500, không chọn được "Người được chọn" | `Backend/src/modules/member/memberMemory.controller.js:102-121` | `GROUP BY` dùng bí danh `account_id`, `email` bị TiDB (`only_full_group_by`) từ chối; viết lại bằng biểu thức đầy đủ hoặc bỏ `GROUP BY` và lọc trùng. Thêm test. | S |
| 1.2 | Kỷ niệm: API lỗi mà giao diện báo "chưa có danh sách" | `Frontend/src/features/time-capsule/pages/TimeCapsulePage.jsx:170, 711-729` | Dùng `error` + `reload` của `useAsyncData`, hiện `ErrorState` có nút thử lại | S |
| 1.3 ✔ | Bấm "Xóa sự kiện" không thấy gì, hộp xác nhận bật muộn ở trang danh sách (admin; quản trị họ dùng chung trang) | `features/events-tasks/pages/TaskManagementPage.jsx:657, 1120, 1545` | Thay hộp tự vẽ bằng `useConfirm` chung (file ngắn đi) | S |
| 1.4 ✔ | Biểu đồ dashboard trống ở màn ≤760px | `Frontend/src/index.css:98-101` | Bỏ `.recharts-wrapper` khỏi luật `max-width: 100%`; kiểm lại biểu đồ admin và quỹ | S |
| 1.5 ✔ | Lớp toast vô hình chặn nút đổi ngôn ngữ ở `/dashboard/members` | `features/admin/pages/MembersPage.jsx:505`, `MembersPage.css:365` | Chuyển sang `ToastProvider`/`notify` chung (bỏ toast riêng của Members và Posts) | S |
| 1.6 ✔ | Dashboard quản trị họ mất kiểu (thẻ "Theo dõi giới hạn gói" chữ trần, thẻ dính nhau) | `features/manager/pages/ManagerDashboard.jsx` không import `manager.css` | Tách phần `.manager-dashboard` ra file CSS riêng rồi import; không import nguyên `manager.css` vì kéo theo margin âm (`manager.css:2910, 3081, 3088`) và luật 48px (`:3123`) | M |
| 1.7 ✔ | Form "Thêm dòng họ" cao hơn màn hình, không cuộn, mất nút Lưu | `features/admin/pages/GenealogyManagement.css:394-416` | Chuyển sang `shared/components/ui/Modal` hoặc thêm `max-height` + `overflow-y: auto` | S |
| 1.8 ✔ | Chi tiết sự kiện tràn ngang ở 390 và 768 (trang rộng 870px), hộp thoại lệch | `features/events-tasks/pages/TaskManagementPage.css:1515` đè luật 1 cột ở `:1435` | Bọc luật 2 cột trong `@media (min-width: 1181px)` | S |
| 1.9 ✔ | Quỹ: nút × văng ngoài hộp thoại; "Duyệt giao dịch" không có nút Hủy | `app/App.css:3483-3491` (`.close-btn` toàn cục), `features/fund/pages/ClanFundPage.jsx` | Đổi tên class riêng cho quỹ, đặt nút trong hộp; thêm nút Đóng | S |
| 1.10 ✔ | Quỹ thành viên vỡ trên điện thoại (trang rộng 745px trên màn 390px) | `features/fund/pages/MemberFundPage.jsx:165, 171` (lưới viết cứng inline) | Chuyển sang class `.member-fund-grid` đã có media query | S |
| 1.11 | Quỹ quản trị họ tràn ngang ở 390 (431px) | `features/fund/pages/ClanFundPage.jsx:1596-1600` | `flex-wrap` cho `.fund-filters` | S |
| 1.12 ✔ | Hộp thoại quỹ không cuộn được trên màn thấp (1366x620) | `features/fund/pages/FundDesign.css:430-447` | `overflow-y: auto` ở mọi cỡ | S |
| 1.13 | Form "Đợt thu mới": thanh nút dính đáy đè ô nhập; trường "Mục tiêu cần thu" lặp 2 lần cùng ghi `target_goal` | `ClanFundPage.jsx:546-551, 635-639, 2026-2036` | Footer cố định ngoài vùng cuộn; bỏ một trường | S |

### Đợt 2 — Cây và sổ gia phả (trọng tâm sản phẩm)

Trạng thái: ĐÃ SỬA 24/12/2026 trên nhánh `d2312-quet`. Codex sửa lượt đầu; subagent Claude kiểm trên trình duyệt với cây 48 và 120
người (dữ liệu giả ở trình duyệt), thấy 2.7, 2.10 chưa đạt và 2.9 đạt một phần, đã sửa nốt cùng các mục 2.13. Ảnh mẫu `docs/anh/cay-0112`
lệch 1,4–4,0% ở 11/15 ảnh (cây thấp hơn vài px, thanh công cụ bỏ nút trùng): chưa chụp lại bộ mẫu, chờ duyệt giao diện mới.

Đổi cách vẽ phải chạy lại `tests/fixtures/treeSceneUpdate.js`, chụp `Frontend/dev/tree-shots.sh` ở 390x844 và 1280x800, so `docs/anh/`.

| # | Lỗi | Chỗ sửa | Cách sửa | Cỡ |
|---|---|---|---|---|
| 2.1 ✔ | Admin trên điện thoại: danh sách dòng họ chiếm 280/390px, cây còn 110px, chữ 3,9px | `features/admin/pages/GenealogyManagement.css:1-15, 116+` | Dưới 760px xếp dọc, danh sách thành ô chọn hoặc khối thu gọn, cuộn riêng | M |
| 2.2 ✔ | Admin 768–1280: khung cây bị cắt đáy, mất nút tìm tôi/thủy tổ/vừa màn hình/toàn màn hình | `GenealogyManagement.css:3` mâu thuẫn `FamilyTreeEditor.v2.css:77` | Cho cây cao 100% khung chứa | S |
| 2.3 ✔ | Thành viên: bảng người, hộp xuất ảnh, bảng công cụ bị nút Menu/AI đè | `features/member/pages/MemberDashboard.css:30-31, 905, 919-931` | Bỏ `backdrop-filter` trên khung cây hoặc portal hộp thoại ra `body`; bỏ chiều cao cố định 760px | M |
| 2.4 ✔ | Kết quả tìm người xếp ngang, tên cắt còn "Nguyễn Phú…", 30 kết quả thành dải 6060px | `FamilyTreeEditor.css:1026-1050`, `FamilyTreeEditor.v2.css:364-377` | Danh sách dọc có cuộn, hiện đủ tên + đời + năm sinh | S |
| 2.5 | Cây lớn mở ra ở 20–22%: mọi thẻ mất tên riêng ("Nguyễn Văn…"); thẻ vợ chồng vỡ khi zoom xa | `features/tree/styles/TreeCard.css` (`.is-zoomFar`), `features/tree/hooks/useTreeViewport.js:22` | Áp chế độ "chỉ tên riêng" khi zoom xa cho cả máy tính; khóa chiều cao hàng `.fte-coupleCard` | M |
| 2.6 | "Vừa màn hình" không thu hết cây 120 người | `features/tree/model/viewportFit.js` (sàn 0,2), `FamilyTreeEditor.jsx:2765` | Hạ sàn riêng cho nút này | S |
| 2.7 | Người có 3 vợ: đường tới con của vợ ba chạy sát đường hôn nhân, vào cạnh bên thẻ con | `features/tree/model/scene/routes.js` (`resolveRouteAxis`) | Con nằm dưới cha mẹ thì luôn vào từ cạnh trên; cập nhật fixture, ghi lý do | M |
| 2.8 | Sổ gia phả tràn ngang khi tên chi dài (507px trên màn 390px); ô chọn chi đè ô "Chỉ người còn sống" | `features/genealogy-book/pages/GenealogyBookPage.css:1-41` | Cột `minmax(0, 1fr)`, select `min-width: 0` | S |
| 2.9 | Hộp "Kiểm tra gia phả" không có CSS; trang báo "2 node có lỗi" còn hộp báo không có vấn đề | `features/tree/components/FamilyTreeEditorParts/GenealogyAuditDialog.jsx` (class `fte-audit*` không có luật) | Thêm CSS; dùng chung một nguồn kết quả (cần tra nguyên nhân mâu thuẫn) | M |
| 2.10 | Hàng ngày sinh bị bóp ("Đủ n", "Dươ", "02/11/") trong bảng người và hộp thêm người | `FamilyTreeEditor.v2.css:1081-1088` | Cho xuống dòng | S |
| 2.11 | Menu "Bố cục" và "⋯" tràn mép trái ở 768 (thành viên) | `FamilyTreeEditor.v2.css:388-393` | Giới hạn trong màn hình | S |
| 2.12 | Tiêu đề "Trình chỉnh sửa cây gia phả" chữ sẫm trên nền đỏ (quản trị họ, mobile) | `features/manager/pages/manager.css:792-802`, `app/App.css:2781` | Đổi màu chữ sáng | S |
| 2.13 | Nhẹ: nút trên thẻ co theo zoom (21–35px); "Cả dòng họ" cắt đuôi chữ (`v2.css:209, 975`); ô tìm hẹp; tiêu đề cây đè thẻ khi phóng to trên mobile; núm chỉnh đường nối hiện hàng loạt (`FamilyTreeEditor.css:907`); thành viên vẫn thấy vùng "Tải ảnh lên"; hộp xuất ảnh phải cuộn mới thấy nút Xuất; mục dòng họ là `div` bấm được chứa nút Sửa/Xóa rộng 28px, nút nhận focus khi đang ẩn; chữ kỹ thuật lộ ra (`vi.json:2451, 2463, 2485, 2814, 2816`) | — | Sửa từng mục | M |

### Đợt 3 — Khung sườn và các lớp đè nhau

Trạng thái: ĐÃ SỬA 24/12/2026. Thang lớp `--z-*` trong `tokens.css` + `npm run check:z` (đã thêm vào `ci.yml`); màu khung dùng
`--chrome-*` cho cả ba cổng và header công khai. Đo lại chat và chuông ở 390x844, 360x640, 844x390, 1280x800, 1366x620
(`e2e/scan/kiem-lop.mjs`), khung sườn bằng `e2e/scan/kiem-khung.mjs`.

| # | Lỗi | Chỗ sửa | Cách sửa | Cỡ |
|---|---|---|---|---|
| 3.1 | Thang lớp chung (R1) | `styles/tokens.css:78-81` + 20 chỗ đặt số ≥1000 (`AIChatShell.css:12`, `ManagerLayout.css:210`, `MemberLayout.css:228`, `NotificationBell.css:35`, `FundDesign.css:433,446`, `ProfileDrawer.css:4,457`, `HelpDialog.css:4`, `BiographyDraftDialog.css:4`, `MembersPage.css:410`, `PostsPage.css:622`, `FamilyTreeEditor.css:366,1246,1275,1477`, `FamilyTreeEditor.v2.css:759,770`, `App.css:3464`, `StateComponents.css:117`) | Thêm mức còn thiếu vào tokens (thanh trên, ngăn kéo, nút nổi, toàn màn hình cây), thay số bằng biến; thêm script CI đếm z-index viết cứng "chỉ được giảm" | M |
| 3.2 | Nút AI nổi trên ngăn kéo menu và lớp phủ; khung chat che cụm nút thanh trên và bảng thông báo (1280) | `features/ai-chat/components/AIChatShell.css:12, 59` | Ẩn nút AI khi ngăn kéo mở; khung chat chừa thanh trên; đóng chat khi mở chuông | S |
| 3.3 ✔ | Chat AI: bấm "Xóa lịch sử" thì khung xác nhận hiện ở đầu danh sách tin, ngoài tầm nhìn | `features/ai-chat/components/ChatWindow.jsx:65` | Đưa `ChatStatusBanners` ra ngoài vùng cuộn | S |
| 3.4 | Chat AI xoay ngang (844x390): vùng tin còn 63px | `AIChatShell.css:223` | Thêm điều kiện `max-height: 500px` cho chế độ toàn màn hình | S |
| 3.5 | Chat AI: câu trả lời quan hệ kèm thẻ trống chỉ có chữ "Bạn" | `Backend/src/modules/chatbot/relationshipExplanationService.js` (`buildBreadcrumb`); cần xem JSON để xác nhận | Không vẽ thẻ khi đường quan hệ dưới 2 nút | S |
| 3.6 ✔ | Sidebar 3 cổng: bề rộng nhảy theo trang; 2–4 mục menu bị giấu ở 1280x800 và 1024x768, kể cả mục đang chọn | `layouts/ManagerLayout.css:10-25`, `MemberLayout.css:18`, `AdminLayout.css`, `layouts/PortalNav.css:4-15`, `manager.css:3123-3128` | `flex: 0 0 auto`; bóng mờ báo còn mục bên dưới; tự cuộn tới mục đang chọn; bỏ luật 48px; thu gọn đầu và chân sidebar | M |
| 3.7 | Nút nổi "Menu" và AI che nội dung khi vừa vào trang (tab "Ngày" của lịch, nút "Thêm lịch", nút "Sửa" trong bảng) | `layouts/PortalNav.css:165-185` | Thu nút Menu còn icon hoặc đưa vào thanh trên ở mobile | S |
| 3.8 | Chuông trên mobile: bảng thông báo phủ lên chính nút chuông; Esc không đóng | `layouts/NotificationBell.css:204-211`, `NotificationBell.jsx` | Hạ vị trí bảng, thêm xử lý Esc | S |
| 3.9 ✔ | Header công khai che tiêu đề trang và link "Về trang chủ" (R3); mobile giấu mục "Hướng dẫn"; vùng logo trong suốt đè chữ khi cuộn | `app/App.css:29, 1929, 1949, 2004, 2032, 2069, 2105, 4039`, `layouts/Header.css`, `features/public/pages/LegalPage.css:3` | Một biến `--header-h`; header mobile 1 hàng có nút menu; nền đặc khi đã cuộn | M |
| 3.10 ✔ | Menu "Về chúng tôi" không cuộn tới mục; đổi trang giữ nguyên vị trí cuộn cũ | `layouts/Header.jsx:7`, `app/main.jsx:39` | Thêm một component xử lý hash và cuộn về đầu khi đổi route; `scroll-margin-top` theo `--header-h` | S |

### Đợt 4 — Từng trang

Trạng thái: ĐÃ SỬA 24/12/2026. Kiểm bằng `e2e/scan/kiem-lich.mjs`, `kiem-trang.mjs` và ảnh của từng nhánh. Bảng trên điện thoại
thành thẻ có nhãn (`styles/table-cards.css`); nút công khai không có đích đã gắn link hoặc ẩn theo mục 5.

| # | Lỗi | Chỗ sửa | Cỡ |
|---|---|---|---|
| 4.1 ✔ | Lịch (3 vai dùng chung): nhãn "Hôm nay" đè số ngày; thanh công cụ tràn thẻ ở 1280 (tiếng Anh tràn sang cột bên); mobile xếp dọc ‹ tiêu đề ›, chữ sự kiện còn "Q…" | `features/calendar/pages/VietnamCalendarPage.css:3, 87-103, 220-232, 444-464` | M |
| 4.2 | Chữ tối trên nền đỏ sẫm (R5): tiêu đề Lời mời, Trùng lặp, Thành viên, Bài viết, Gói; trạng thái rỗng ở Bảng tin và Quỹ; nhãn form "Thêm sự kiện mới" trắng trên kem; icon chìm màu trong 4 nút | `features/auth/pages/invite.css:48-59, 150-155`, `DuplicatesPage.css`, `shared/components/StateComponents.css`, `MembersPage.css:56`, `PostsPage.css:55`, `BillingPage.css:47`, `FundAnalytics.jsx:39`, `TaskManagementPage.css:326, 1833, 1911-1928`, `ImageUpload.css:64` | M |
| 4.3 | Trang công khai: nhiều nút bấm không có tác dụng ("Khám phá ngay", "Bắt đầu ngay", phân trang và "ĐĂNG KÝ NGAY" ở Tin tức, ô video, "Chat trực tiếp") | `features/public/pages/HeroBanner.jsx:16`, `FeatureDetailPage.jsx:120, 249-250`, `NewsDetailPage.jsx:77-107`, `GuideDetailPage.jsx:82, 124` | M |
| 4.4 | Đăng ký: thông báo lỗi nằm ngoài tầm nhìn sau khi bấm gửi | `features/auth/pages/Register.jsx:222`, `features/clan/pages/ClanRegister.jsx:175` | S |
| 4.5 ✔ | Chữ tiếng Việt không dấu, không qua i18n: trang tài khoản bị khóa; "Loi moi khong hop le." | `features/auth/pages/AccountDisabled.jsx:8-15`, `Backend/src/modules/invitations/invitation.controller.js:259, 321`, `Register.jsx:91, 217` | S |
| 4.6 ✔ | Font tiêu đề (Cinzel) thiếu chữ tiếng Việt nên tiêu đề lẫn hai kiểu chữ; Playfair Display được gọi nhưng không nạp | `app/App.css:1, 235, 2186`, `login.css`, `register.css:72`, `clanRegister.css:68`, `LegalPage.css:33`, `TaskManagementPage.css:1834, 2027` | S |
| 4.7 | Bảng trên điện thoại giấu cột thao tác (bài viết 946px, tài khoản 661px, sự kiện 1415px); bảng Lời mời ≤820px thành danh sách không nhãn | `PostsPage`, `MembersPage`, `TaskManagementPage`, `invite.css:202-206` | M |
| 4.8 | Form thêm/sửa thành viên không có nhãn, lẫn chữ tiếng Anh viết cứng; form tài khoản admin bị cắt mép phải ở 390 | `features/manager/pages/AccountPage.jsx:1058-1113`, `app/App.css:4228` | M |
| 4.9 | Kỷ niệm: nút "Tải lại" phình to ở ≤768; thẻ kỷ niệm của mình tiêu đề còn một chữ mỗi dòng | `features/time-capsule/pages/TimeCapsulePage.css:467-487, 1372` | S |
| 4.10 | Hộp thoại công việc (thành viên): chữ bị ép cột hẹp | `TaskManagementPage.css:2362` | S |
| 4.11 | Trang giới thiệu (admin): bấm "Lưu mục" thông báo hiện ở đầu trang, ngoài tầm nhìn | `LandingManagement.jsx` (`.landing-status`) | S |
| 4.12 | Dashboard: chú thích biểu đồ "Tỷ lệ gói" bị cắt (admin 1280); ô "3 Nam / 2 Nữ" bị cắt ở 768 và 1024; khoảng trống lớn trong thẻ biểu đồ rỗng | `features/admin/pages/DashboardHome.css:244`, `app/App.css:4445, 4496, 4727` | S |
| 4.13 | Lộ chữ kỹ thuật: "/forgot" ghi "Cần SMTP trong Backend/.env"; tiêu đề "Frame tính năng chi tiết"; "temporary edit key" ở Hồ sơ | `i18n/locales/vi.json:658, 3286` và `en.json` tương ứng | S |
| 4.14 | Nhẹ còn lại: ảnh Unsplash hỏng ở Tin tức (`landingContent.js:107`); 3 thẻ quá hẹp ở 1024 (`App.css:984`); nút 404 màu tím (`App.css:3327` đè `:2830`); nút × đè tiêu đề hộp đăng ký (`register.css:298`); thiếu khoảng trắng "Điều khoản sử dụngvà" (`ClanRegister.jsx:271`); không có nút hiện/ẩn mật khẩu; vùng chạm nhỏ (link menu 31px, chân trang 17px, phân trang 24px); ngăn hồ sơ lộ chữ phía trên phần ghim (`ProfileDrawer.css:14-60`); hộp "AI soạn tiểu sử" hai nút giống nhau; nút Đăng xuất khi thu gọn sidebar thiếu `aria-label`; hộp tự viết thiếu `role="dialog"`; avatar bảng bị bóp; nhãn "Open/Done" viết cứng (`TaskManagementPage.jsx:1502`) | — | M |

### Đợt 5 — Chống tái phát

Trạng thái: MỚI XONG MỘT PHẦN. Đã có: bộ quét giữ trong `e2e/scan`, `check:z` trong CI. Chưa làm: sửa bộ dò (còn báo nhầm trên icon
và nhãn ẩn 1x1), dữ liệu thử lớn cho `cap2_test`, đếm `.close-btn`/`.btn-primary` khai báo trùng.

- Đưa bộ quét `e2e/scan` thành bước kiểm tra chạy tay trước mỗi lần gộp (đăng nhập một lần rồi dùng lại phiên: backend giới hạn 20 lần đăng nhập/15 phút).
- Sửa bộ dò: so bề rộng trang với cỡ khung nhìn đã đặt (đang bỏ sót tràn ngang ở Quỹ và Sổ gia phả); bỏ báo nhầm trên icon.
- Thêm dữ liệu thử lớn (cây 48 người, tên dài, có bài viết/sự kiện/giao dịch) cho `cap2_test` để lần sau khỏi dựng dữ liệu giả.
- Script CI đếm z-index viết cứng và `.close-btn`/`.btn-primary` khai báo trùng, theo kiểu "chỗ cũ chỉ được giảm".

## 4. Báo động giả đã loại

- Nền kem ở nửa dưới ảnh chụp cả trang (do nền ghim), biểu đồ tròn khuyết (chụp giữa hiệu ứng).
- Sidebar "ngoài màn hình" trên mobile (ngăn kéo đang đóng); logo rộng 2px và nút đăng xuất không tên (đo lúc ngăn kéo đóng).
- Chữ bị cắt trên icon Material Symbols; icon "REFRESH"/"PERSON_ADD" vẫn hiện đúng hình.
- Ô email và nút "ĐĂNG KÝ NGAY" ở Tin tức bị header che (chỉ ở vị trí cuộn đáy).
- Ba nút chỉnh tiêu đề cây 23x23px trên mobile: đang ẩn, không nhận chạm.
- Toast ngoài màn hình ở Bài viết: toast rỗng nằm sẵn trong DOM, không báo sai lúc.

## 5. Đã chốt (23/12/2026)

Anh Quyết trả lời: mục 1, 2, 4 để người làm tự quyết; mục 3 là chủ ý.

1. Header công khai trên mobile: đổi sang nút menu (hamburger), header 1 hàng. Lý do: gỡ luôn lỗi header cao 169px che tiêu đề và mục
   "Hướng dẫn" bị giấu.
2. Nút công khai chưa có đích: nút có đích hiển nhiên thì gắn link ("Khám phá ngay", "Bắt đầu ngay" → `/register`; "Tìm hiểu thêm" →
   `/huong-dan`); phần chưa có tính năng thì ẩn (phân trang tĩnh, ô nhận tin, ô video chưa có link, "Chat trực tiếp").
3. Vợ của thủy tổ mang huy hiệu "Thủy tổ": CHỦ Ý, không sửa.
4. Bảng trên điện thoại: dưới 768px đổi sang dạng thẻ, mỗi giá trị có nhãn, nút thao tác luôn thấy.

## 6. Kết quả sau khi sửa (24/12/2026, nhánh `d2312-quet`, chưa push)

Sáu nhánh con (3 Codex Astra 6.3, 3 subagent Claude) đã gộp vào `d2312-quet`. Số đo trên bản gộp, DB `cap2_test`:

- Backend: test 742/742; chatbot 200 câu + hội thoại và bộ có dấu 515 câu đạt; kiểm bỏ dấu và cỡ file xanh.
- Frontend: lint 0 lỗi (14 cảnh báo cũ), test 315/315, build được, `check:css` và `check:z` xanh.
- Gốc repo: `npm test`, `npm run lint` xanh. Playwright `test:ui`: 12 đạt, 8 bỏ qua (bằng mốc trước khi sửa).
- Quét lại 96 lượt trang (390x844 và 1280x800, 4 vai; `e2e/scan/out` so với `out3`): phần tử ra ngoài màn hình 42 → 0, bị che 48 → 2
  (nút AI nổi trên một ô lịch khi cuộn), vùng chạm nhỏ 123 → 17, nút không tên 96 → 32, ảnh hỏng 2 → 0, lỗi console và mạng 16 → 0.
  "Chữ bị cắt" 124 → 139 là báo nhầm của bộ dò (icon dạng chữ, nhãn ẩn 1x1 của lịch).

Còn mở:

- Chưa thử trên điện thoại thật, Safari, Firefox; chưa quét lại ở 360, 768, 1024, 1920 trên bản gộp (từng nhánh đã chụp riêng).
- Cây trên điện thoại: `FamilyTreeEditor.v2.css:132` cắt cứng vùng cây (chủ ý từ `0a393d5`), ở 360px với nhiều dòng họ vùng cây còn khoảng 230px.
- Ảnh xuất của người nhiều vợ dùng đường tính riêng (`model/scene/displayTree.js`), chưa kiểm.
- Ngăn kéo menu trên điện thoại dồn menu xuống nửa dưới (chủ ý từ `3587b25`); cổng admin ít mục nên trông như có khoảng trống.
- Cổng thành viên: chưa có nút Trợ giúp; menu không có mục "Tổng quan"; nút xanh lá và thẻ tím lạnh ở `MemberDashboard.css` còn lệch tông.
- `invitation.controller.js` còn chuỗi không dấu (dòng 97, 252, 267, 270, 273, 325, 329, 334); lỗi trong `tree/utils/treeValidation.js` viết cứng
  tiếng Việt; nhóm `tree.audit` ở `en.json` còn câu tiếng Việt.
- Ô nhận tin đã gỡ khỏi `/tin-tuc` nên mục `news_subscribe` ở trang admin hết tác dụng; `/huong-dan` dùng email khác chân trang, cần xác nhận.
- Nút Sửa/Xóa dòng họ ở admin từ 768 trở lên rộng 28px; bút chì sửa ảnh trong ngăn hồ sơ chạm chữ "Chưa chọn ảnh".
- Commit `f001fbe` vừa tách `MemberAccountDialog.jsx` vừa thêm nhãn (không tách được thành hai commit).

