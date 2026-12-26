# Việc còn mở – bản lọc

Kiểm lúc 17:25–19:00 ngày 26/12/2026, trên mã ở commit `a4d4f82` (nhánh tích hợp `d2612-gop`). Các nhánh đang làm dở sau mốc này chưa được tính.

- Nguồn: `VIEC_CHUA_LAM.md` (1.270 dòng). Từng việc được đối chiếu lại với mã, test hoặc bộ đo, không chép lại lời báo cáo cũ.
- Số trong ngoặc như (dòng 64) là số dòng của `VIEC_CHUA_LAM.md` **ở commit `a4d4f82`**. Xem bằng `git show a4d4f82:docs/VIEC_CHUA_LAM.md`.
- **[BM]** = liên quan quyền xem hoặc bảo mật. **(mới)** = thấy trong lần kiểm này, danh sách cũ chưa ghi.
- Ưu tiên: **1** nên làm trước khi mời thêm người dùng · **2** làm khi rảnh tay · **3** có thì tốt.
- Công sức: **S** dưới 2 giờ · **M** nửa ngày đến một ngày · **L** nhiều ngày.

**Đã xong sau mốc này**, ở nhánh `d2612c-be-g` (chi tiết: mục "backend đợt 2" trong `VIEC_CHUA_LAM.md`):

- B1: chuyển họ và liên kết tài khoản, ảnh đại diện chưa duyệt, lời mời gửi thư lỗi (phần trả link khi chưa cấu hình gửi thư còn chờ quyết), hai người cùng sửa hồ sơ, duyệt đúng lúc đang sửa
  (Frontend còn phải gửi `review_version`), thứ tự vợ, hạn khóa sửa cây và lời mời, mốc đổi mật khẩu, chọn hồ sơ, email chữ thường, ngày sinh sai, gửi riêng ảnh, báo tác giả, lý do từ chối, thông báo họ cũ.
- B5: giờ hẹn ở màn duyệt kỷ niệm và ghi âm. B7: ba việc của SePay và đơn hàng.

Việc phải làm khi đưa lên bản thật nằm ở `TRIEN_KHAI_2026_12.md`, không lặp lại ở đây.

## A. Cần chủ dự án quyết

### A1. Quan trọng nhất

| # | Vấn đề | Lựa chọn | Đề xuất | Nếu để nguyên |
| --- | --- | --- | --- | --- |
| 1 | **[BM]** Lịch sử git có email và mật khẩu băm của tài khoản thật (22 email); repo đang **công khai** (dòng 985) | Chuyển repo sang riêng tư; đổi mật khẩu; viết lại lịch sử git | Chuyển riêng tư và đổi mật khẩu ngay; viết lại lịch sử sau | Ai cũng tải về được và thử dò mật khẩu |
| 2 | **Đã xử lý 26/12** (nhánh `d2612c-qd-taikhoan`: đổi email hỏi mật khẩu hiện tại; lần đầu gắn Google thì vô hiệu mật khẩu cũ, Facebook không tự gắn; còn lại xem `VIEC_CHUA_LAM.md`). ~~**[BM]** Đổi email không cần xác minh, trong khi đăng nhập Google/Facebook tìm tài khoản theo email (dòng 55)~~ | Bắt xác minh email mới; chỉ ghép khi email đã xác minh; giữ nguyên | Gửi mã tới email mới trước khi đổi | Người này có thể đặt trước email của người khác |
| 3 | **Đã quyết 26/12: chặn** (đã sửa ở nhánh `d2612c-qd-kyniem`, kèm hạn mức 10 tệp / 20 MB). ~~**[BM]** Quản lý và quản trị đọc được kỷ niệm "riêng tư" (dòng 86)~~ | Chặn; hoặc giữ và ghi rõ trên màn hình | Giữ, vì quản lý phải duyệt, nhưng ghi rõ "quản lý vẫn xem được" | Người dùng tưởng chỉ mình họ đọc được |
| 4 | Nút duyệt **khoản chi** gửi nhầm sang nơi duyệt khoản thu (dòng 151) | Ẩn nút; làm luồng duyệt chi | Ẩn nút ngay, làm luồng riêng khi cần | Có thể duyệt nhầm một khoản thu trùng số |
| 5 | Khách chuyển tiền hai lần cho một đơn (dòng 149) | Lưu lại lần hai để hoàn tiền; giữ nguyên | Lưu lại và báo quản trị | Chỉ biết khi tự đối chiếu trên trang SePay |
| 6 | Gói trọn đời có trong DB nhưng màn hình coi là chưa kích hoạt (dòng 152) | Hỗ trợ đủ; bỏ hẳn | Bỏ hẳn nếu không bán | Khách có gói trọn đời vẫn bị mời mua |
| 7 | Thành viên có khóa sửa tạm lưu được bố cục và kiểu cây của **cả họ** (dòng 26, 52, 329) | Cho phép; chỉ cho lưu thẻ trong phạm vi được cấp | Chỉ cho lưu trong phạm vi | Một người có khóa làm xáo trộn cây chung |
| 8 | Thành viên nào tự đặt nhắc việc cũng tạo một sự kiện cho cả họ (dòng 54) | Chuyển thành lịch cá nhân; giữ | Lịch cá nhân | Danh sách sự kiện của họ lẫn việc riêng |
| 9 | Người đã bị gỡ khỏi họ có thể vào lại bằng lời mời đã dùng (dòng 87; suy từ mã, chưa thử) | Lời mời dùng một lần; giữ | Chỉ dùng một lần | Gỡ người ra khỏi họ không chắc chắn |
| 10 | **[BM]** Đường dẫn ảnh kèm mã xem sống 24 giờ, chép cho ai thì người đó xem được (dòng 261) | Rút xuống 1–2 giờ và tự cấp lại; giữ | Rút ngắn | Gửi nhầm đường dẫn là gửi cả quyền xem trong một ngày |

### A2. Tài khoản, gói cước, lịch

| # | Vấn đề | Lựa chọn | Đề xuất | Nếu để nguyên |
| --- | --- | --- | --- | --- |
| 11 | **[BM]** Đăng ký báo "Email đã tồn tại!" (dòng 27) | Câu trả lời chung và gửi thư; giữ | Giữ, đã có giới hạn lượt gọi | Người lạ dò được email nào có tài khoản |
| 12 | **[BM]** Sai mật khẩu 10 lần thì khóa email đó 15 phút (dòng 28) | Giữ; đổi thành chờ lâu dần | Giữ | Người khác cố ý làm bạn không đăng nhập được trong 15 phút |
| 13 | Đăng ký công khai và quản trị tạo tài khoản không kiểm giới hạn gói (dòng 53) | Kiểm cả hai; giữ | Giữ cho quản trị, kiểm khi duyệt (đã có) | Hàng chờ có thể dài hơn số chỗ |
| 14 | Quyết định duyệt khoản quỹ không sửa lại được (dòng 150) | Làm chức năng sửa có ghi lịch sử; giữ | Làm sau, quản lý ghi khoản bù | Duyệt nhầm thì phải ghi thêm khoản |
| 15 | Quản trị nâng cấp cùng gói thì tính lại từ hôm nay (dòng 153) | Cộng dồn; giữ và hỏi lại trước khi ghi | Cộng dồn | Khách mất số ngày còn lại |
| 16 | SePay không gửi `transferType` thì coi là tiền vào (dòng 148) | Từ chối; giữ | Từ chối sau khi đã kiểm mẫu webhook | Mẫu tự soạn có thể tính nhầm tiền ra |
| 17 | Đổi người, loại hoặc lặp của lịch đã nhắc thì không nhắc lại (dòng 316) | Nhắc lại; giữ | Nhắc lại khi đổi người | Đổi giỗ sang người khác mà không ai được nhắc |
| 18 | Rời trang khi đang đăng nhập, phản hồi về muộn vẫn đăng nhập (dòng 204) | Bỏ phản hồi muộn; giữ | Bỏ | Máy dùng chung có thể vào nhầm phiên |
| 19 | Gói miễn phí mẫu cho 20 tài khoản, là số tạm (dòng 741) | Chốt con số | Chủ dự án chốt | DB mới dựng dùng số tạm này |

### A3. Cây gia phả và tệp

| # | Vấn đề | Lựa chọn | Đề xuất | Nếu để nguyên |
| --- | --- | --- | --- | --- |
| 20 | Anh chị em thiếu ngày sinh đổi chỗ theo thứ tự dữ liệu (dòng 392) | Xếp theo thứ tự nhập; giữ | Xếp cố định, chụp lại ảnh mẫu | Cùng một nhà nhưng mỗi lần tải có thể xếp khác |
| 21 | **[BM]** Quan hệ "chỉ quản lý thấy" của **con gái trong họ**: người vợ bị tách khỏi gia đình, còn người chồng vẫn hiện cùng con (mới; `treeVisibility.js`) | Ẩn người không thuộc họ; giữ | Ẩn người không có cha mẹ trên cây | Thành viên vẫn thấy đúng người mà quản lý muốn giấu |
| 22 | Mở cây chỉ hiện 3 đời quanh mình, nên không thấy Đời 1 (dòng 933) | Luôn giữ thủy tổ; giữ | Giữ | Người mới có thể tưởng thiếu dữ liệu |
| 23 | Công cụ sửa tiêu đề cây quá nhỏ trên điện thoại (dòng 360) | Ẩn trên điện thoại; làm to | Ẩn | Khó bấm trúng |
| 24 | Mặc định nhập GEDCOM: chỉ UTF-8, 5 MiB, 5.000 người, gộp chỉ điền chỗ trống (dòng 1188–1189) | Xác nhận; đổi | Xác nhận | Tài liệu và bản chạy có thể hiểu khác nhau |
| 25 | Tệp MP4 không đọc được phần đầu vẫn được nhận ở ô ghi âm (dòng 242) | Từ chối; giữ | Giữ | Có thể lọt một tệp hỏng |
| 26 | Ảnh `sodogiapha.png` nặng 4 MB không thấy mã nào dùng (dòng 932, 986) | Xóa; giữ | Kiểm nội dung trang chủ trong DB rồi xóa | Bản triển khai nặng thêm 4 MB |
| 27 | **[BM]** Chú thích có tên người thật còn trong nhánh `main` và lịch sử git (dòng 393) | Làm cùng việc 1; xem có cần nhập các tên đó vào gia phả | Làm cùng việc 1 | Tên người thật nằm trong repo công khai |
| 28 | "Giao dịch lớn" trong tóm tắt quỹ là từ 10% tổng kỳ và từ 1 triệu đồng (dòng 1012) | Xác nhận; đổi | Xác nhận | Con số do người viết mã chọn |

### A4. Trợ lý gia phả (cần người hiểu phong tục)

| # | Vấn đề | Đề xuất | Nếu để nguyên |
| --- | --- | --- | --- |
| 29 | Đọc soát 32 mục phong tục, nhất là để tang, cải táng, đích tôn (dòng 496, 502) | Nhờ một người am hiểu đọc | Có thể trả lời sai lệ của vùng |
| 30 | "Cháu đích tôn": con trưởng của con trưởng, hay cháu nội trai đầu tiên? (dòng 117) | Giữ cách đang làm, nêu rõ trong câu trả lời | Có nhà thấy sai |
| 31 | "Ai vai trên": theo đời rồi thứ bậc cha mẹ, không theo tuổi (dòng 118) | Giữ | – |
| 32 | Có thêm mục trưởng họ, trưởng chi không? (dòng 119, 1099) | Thêm nếu dòng họ cần | Trợ lý nói "chưa ghi" |
| 33 | "Cha của X" có tính cha nuôi không? (dòng 396, 451) | Có, và nói rõ là cha nuôi | Trợ lý báo chưa có thông tin dù gia phả có ghi |
| 34 | "Chắt nội", "chắt ngoại" phân biệt thế nào? (dòng 396, 447, 519) | Theo con trai hay con gái ở đời đầu | Trợ lý chưa tách |
| 35 | "Ai mất sớm nhất": mất lâu nhất, hay mất khi trẻ nhất? (dòng 396) | Hỏi lại người dùng | Trả một nghĩa mà không nói |
| 36 | "Gia đình X" gồm những ai? (dòng 410) | Giữ: vợ chồng và con | – |
| 37 | "Em dâu của bố" có gồm vợ của em vợ không? (dòng 517) | Không | Danh sách thừa người |
| 38 | Giỗ hết là sau hai hay ba năm? (dòng 503) | Theo vùng của dòng họ | Chưa trả lời được |
| 39 | Câu đổi ngày âm dương trả lời bằng phép tính, không đọc dữ liệu dòng họ (dòng 397) | Giữ | – |
| 40 | Nhãn dâu rể dài khi đi hai bước (dòng 454); "ông ấy", "bà ấy" không xét đời (dòng 587) | Giữ | Câu dài, đôi khi hiểu nhầm người |
| 41 | Có cấp khóa Groq riêng để thử không? (dòng 1101) | Có, bản miễn phí | Phần dùng AI thật không được đo |
| 42 | Chọn "bạn là ai" trong khung trò chuyện có gắn vĩnh viễn không? (dòng 1102) | Không, như hiện nay | – |

## B. Còn mở thật

### B1. Tài khoản, phân quyền, duyệt

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| **[BM]** Chuyển người sang họ khác mà không cập nhật liên kết tài khoản với họ cũ: người đó vẫn mở được ảnh của họ cũ. `treePerson.service.js:251-290`, `mediaAccess.js:34-42` (dòng 64) | 1 | S |
| **[BM]** Ảnh đại diện **chưa duyệt** hiện với cả họ, và ảnh **đã bị từ chối** vẫn tiếp tục hiện (phần sau là mới). `memberDashboard.controller.js:49`, `memberTree.service.js:107`, `moderation.repository.js:134` (dòng 98) | 1 | S |
| **[BM]** Chưa cấu hình gửi thư thì đường dẫn mời trả thẳng cho người mời, nên người mời đặt được mật khẩu của người khác. Gửi thư lỗi thì báo 500 nhưng lời mời vẫn còn. `invitation.controller.js:158-193` (dòng 65) | 1 | S |
| Hai người cùng sửa một hồ sơ trên cây: người lưu sau xóa thay đổi của người trước. `treePerson.service.js:252,296` (dòng 62) | 1 | S |
| Hồ sơ được sửa đúng lúc quản lý bấm duyệt: có thể duyệt nội dung chưa xem. `moderation.repository.js:116-132` (dòng 63) | 2 | S |
| **[BM]** Ảnh đại diện của người bị ẩn: thành viên cùng họ đoán đúng số vẫn mở được (mới). `mediaAccess.js:46-54` | 2 | S |
| **[BM]** Tên người bị ẩn vẫn lộ với thành viên ở sổ quỹ và danh sách người nhận ghi âm (mới). `fundTransactions.repository.js:20-60`, `voice/backend/backendRoutes.js:526` | 2 | S |
| **[BM]** Thứ tự vợ bị hụt số có thể gợi ra người bị ẩn (dòng 74) | 3 | S |
| Hạn của khóa sửa cây so theo giờ của DB: DB và Backend khác múi giờ thì hết hạn sai lúc. `treeEditPermissions.js:115`, `member.repository.js:51` (dòng 70, 1268). Hạn lời mời cũng vậy (mới; `invitation.service.js:78`) | 2 | S |
| Nhận lời mời không ghi mốc đổi mật khẩu (dòng 66) | 2 | S |
| Chọn hồ sơ: phần kiểm chủ hồ sơ còn nằm ngoài khóa (dòng 67, phần còn lại) | 3 | S |
| Đăng ký dòng họ không đổi email về chữ thường. `clan.controller.js:66` (dòng 69) | 2 | S |
| Ngày sinh sai định dạng bị lưu thành trống. `me.service.js:51-54` (dòng 99) | 2 | S |
| Gửi riêng ảnh qua API thì mất phần giới thiệu đang chờ duyệt (dòng 97) | 3 | S |
| Quản trị đổi trạng thái bài viết, tác giả không được báo (dòng 68) | 3 | S |
| Người bị từ chối không đăng nhập được nên không đọc được lý do (dòng 73) | 2 | S |
| Chuyển họ rồi vẫn thấy thông báo và bài đã gửi của họ cũ (dòng 100) | 3 | S |
| Bị khóa hoặc đổi họ: kết nối đang mở chậm biết tối đa 5 phút nếu thay đổi không đi qua luồng ngắt ngay (dòng 199, phần còn lại) | 3 | S |
| Mở hai tab rồi đóng một tab: có thể báo sai trạng thái trực tuyến. `realtimeServer.js:47,67` (dòng 200) | 3 | S |
| Trang hồ sơ: lưu một ô làm mất nội dung chưa lưu ở ô khác; phản hồi muộn ghi tên người cũ vào phiên mới (dòng 201, 202) | 2 | S |
| Trang tổng quan: chữ gõ thêm lúc đang lưu nhắc việc bị xóa (dòng 203) | 3 | S |
| **[BM]** Mã đăng nhập lưu trong bộ nhớ trình duyệt; mã đăng ký mạng xã hội nằm trên đường dẫn (dòng 1050, 1079) | 2 | L |
| Một số câu báo lỗi còn thiếu dấu ở `treeAccount`, `treeLayout`, `treeRelations`, `treeEditPermissions`, `invitations`, `me`, `auth`, ghi âm (dòng 1269, phần còn lại) | 3 | S |

### B2. Cây gia phả

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| Cây lớn chưa ai kéo tay: mở ra chỉ thấy 1–2 thẻ vì thẻ đặt theo chỗ của cả cây. `useTreeScene.js:10-18` (dòng 184) | 1 | M |
| Họ hàng xa hơn 8 bước báo "Chưa tìm thấy quan hệ". `relationshipEngine.js:50` (dòng 270) | 2 | S |
| Hai người ở rất xa nhau: đường quan hệ không vừa khung (dòng 185) | 3 | S |
| Chọn một thẻ làm vẽ lại khoảng 100 thẻ (dòng 186) | 3 | S |
| Bản đồ xưng hô nghỉ cố định 60 giây khi bị giới hạn lượt gọi. `viewerKinship.js:7` (dòng 123) | 3 | S |
| Mở từ danh sách thiếu thông tin, form sửa chưa đưa tới đúng ô (dòng 279) | 3 | S |
| Ảnh chờ duyệt: cây tính là đã có, thống kê tính là chưa có (dòng 280) | 3 | S |
| Ngày sinh ở ô "Tìm người" còn dạng `1920-03-12`. `TreeSearchPanel.jsx:71` (dòng 361) | 2 | S |
| Hộp thoại thêm/sửa người chưa rà phím Esc và vị trí con trỏ (dòng 362, phần còn lại) | 3 | M |
| Các ô tìm khác vẫn phải gõ đúng dấu: dòng họ, tài khoản, sự kiện, chọn người trong trợ lý (dòng 190) | 2 | S |
| Quản trị chỉ thấy gợi ý trùng của họ đầu tiên. Danh sách cũ ghi lỗi 404, thực tế là không chọn được họ khác (dòng 71) | 2 | S |
| Gợi ý trùng: chưa có gộp tự động và chưa hoàn tác được "Không trùng" (dòng 1020) | 3 | L |
| Nhập GEDCOM vượt gói: màn hình chưa có câu riêng (dòng 72) | 3 | S |
| Xuất GEDCOM chưa có ly hôn, ảnh, nơi sinh riêng (dòng 1012) | 3 | M |
| Khung trợ lý nên tự khai là vật che cây; xóa hàm `saveTreeLayoutSettings` không còn dùng (dòng 187, 188) | 3 | S |
| Thu gọn nhánh còn giật; thẻ vợ chồng chưa có dấu thủy tổ (dòng 946, 975) | 3 | M |
| Hoàn tác thay đổi trên cây (dòng 1135) | 3 | L |

### B3. Xuất ảnh, in

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| Cây rộng tốn nhiều giấy: 400 người trên A3 là 26 tờ. Cần kiểu xếp gọn riêng để in (dòng 42, 1249) | 2 | L |
| Chữ trong PDF của cây là ảnh, không tìm hay chép được (dòng 1250) | 3 | M |
| Bảng cặp vợ chồng chưa có nút "Xuất nhánh này" (dòng 1251) | 3 | S |
| Ảnh đại diện ở máy chủ ngoài có thể không vào được bản xuất (dòng 1252) | 3 | M |

### B4. Trợ lý

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| **[BM]** Kỷ niệm hẹn giờ chưa tới lúc mở vẫn được đưa cho AI làm dữ kiện. `chatbotContext.js:52-59` (dòng 93) | 1 | S |
| **[BM]** Câu hỏi lại chờ tối đa 30 phút không lọc lại quyền: người vừa bị ẩn vẫn còn tên trong lựa chọn. `clarificationFlow.js:101` (dòng 122; danh sách cũ ghi "vài phút") | 2 | S |
| "Ba tôi là gì của Trần Văn Nam?" trả sai, trong khi "Bố/Mẹ tôi" đúng (mới) | 1 | S |
| "Ai mất trẻ nhất?" có thể ra người còn sống (mới) | 1 | S |
| "Bên vợ tôi có mấy người?" trả số của cả họ (mới; cùng loại với dòng 411) | 2 | S |
| "Lên kế hoạch giỗ ông nội cho 60 người" chưa hiểu (mới) | 2 | S |
| "Vợ con tôi gọi bác Đại là gì?", "Chú út là gì của X" chưa hiểu (dòng 124, 445) | 2 | S |
| Vài câu không dấu có hai nghĩa: "ben noi cua ba toi", "con ba thi sao", "vo cua ba toi la ai", "chu ba" (dòng 446, 586, 842, 880) | 3 | M |
| Lời hỏi lại đôi khi in cụm không dấu (dòng 879) | 3 | S |
| **[BM]** Tin cũ chỉ nhắc "ông ấy" về người nay bị ẩn thì không nhận ra (dòng 120); tiêu đề hội thoại có thể chứa tên đó, hiện chưa hiển thị ở đâu (dòng 121); che số điện thoại cũ chỉ khi khớp giá trị đang lưu (dòng 788) | 3 | M |
| AI kể về một người có thể thêm chi tiết mềm không có căn cứ (dòng 1078) | 2 | M |
| Lập kế hoạch: chưa lấy ngày họp họ từ lịch; mâm luôn tính 6 người (dòng 530, 531, 533) | 3 | S |
| Hai người trùng họ tên thì hai nút giống nhau; chưa có nút mở trang hồ sơ (dòng 291, 292) | 3 | S |
| Khởi động lại thì quên người nhắc trước đó và lựa chọn trong hội thoại (dòng 554, 1164) | 3 | M |
| Quê không dấu bị bỏ qua mà không nói; "Vũng Tàu" hiểu khác trang thống kê; ngày âm trước 1968 lệch ở vài ngày (dòng 1259–1261) | 3 | M |
| Lớp sửa dấu có thể đổi nhầm từ thường: theo dõi (dòng 909) | 3 | S |
| Ngưỡng CI thấp hơn mức đạt: CI đòi 199/20/322 câu, đang đạt 212/37/642 (dòng 394, 427) | 2 | S |
| Dọn mã và test: 10 test còn đặt cờ đã bỏ; gộp bảng vùng miền; thêm từ Nghệ Tĩnh; câu đo có AI; tài khoản đo riêng (dòng 480, 504, 555, 622, 625, 699, 883, 911) | 3 | M |

### B5. Lịch, nhắc việc, kỷ niệm

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| Tệp đính kèm của kỷ niệm hẹn giờ mở trễ 7 giờ so với kỷ niệm nếu DB chạy giờ UTC. `mediaReferences.js:20` (dòng 94) | 1 | S |
| **[BM]** Ghi âm hẹn giờ cũng tính theo giờ DB; tên người gửi có thể là email. `voice/backend/backendRoutes.js:285,291,321` (dòng 96) | 2 | S |
| Màn duyệt kỷ niệm hiện giờ hẹn theo giờ máy chủ. `memoryModeration.service.js:74` (dòng 95) | 2 | S |
| AI viết nháp tiểu sử so giờ kỷ niệm theo giờ DB (mới). `ai.repository.js:72` | 2 | S |
| Xóa lịch đang sửa thì form thành form tạo mới. `VietnamCalendarPage.jsx:265` (dòng 205) | 3 | S |
| Người chỉ vào họ qua liên kết phụ xem được lịch nhưng không được nhắc (dòng 318) | 2 | S |
| Giỗ sắp tới không tự sang ngày khi mở trang qua nửa đêm (dòng 1262) | 3 | S |
| Việc cũ không rõ dòng họ không hiện với thành viên: cố ý (dòng 101) | 3 | S |

### B6. Tải tệp

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| Ảnh mã QR và ảnh hóa đơn quỹ chưa tự thu nhỏ. `useClanFund.js:114`, `MemberFundPage.jsx:90` (dòng 238) | 1 | S |
| Quay video chưa tự dừng khi gần 5,9 MB. `useMemoryCapture.js:181` (dòng 239) | 2 | S |
| Yêu cầu quá lớn trả câu tiếng Anh. `server.js:184-189` (dòng 189) | 3 | S |
| Giới hạn tệp GEDCOM khai ở hai nơi (dòng 243) | 3 | S |

### B7. Thanh toán, quỹ

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| Hỏi trạng thái đơn chờ SePay không giới hạn thời gian; mạng lỗi thì báo 500. `sepay.service.js:139,163` (dòng 157) | 1 | S |
| Chuyển sai số tiền nhiều lần thì chỉ còn lần cuối. `payment.repository.js:17-19` (dòng 158) | 2 | S |
| Tạo đơn cho dòng họ không tồn tại báo 500 thay vì 404 (dòng 159) | 3 | S |
| Thành viên chưa có nút AI tóm tắt quỹ (dòng 1012) | 3 | S |
| Khối kiểu dáng lớn còn nằm trong trang quỹ (dòng 1047, 1077) | 3 | M |
| Đối soát quỹ qua SePay, thông báo đẩy (dòng 1136) | 3 | L |

### B8. Hạ tầng, DB, trang công khai

| Việc | Ưu tiên | Công |
| --- | :-: | :-: |
| CI của `main` đỏ từ 14/11; 3 test vẽ cây cho kết quả khác trên Linux (dòng 391) | 1 | M |
| Ba test Backend báo đỏ ngẫu nhiên (mới): xem dưới bảng | 1 | S |
| Còn khoảng 55 chỗ tạo/sửa bảng lúc chạy trong `Backend/src` và 4 chỗ trong `voice/backend` (dòng 41, 317, 330, 743, 1270) | 2 | L |
| **[BM]** Quy tắc CSP mới chỉ báo cáo, chưa chặn (dòng 1050, 1068) | 2 | S |
| Gộp hai `vercel.json` khi biết thư mục gốc trên Vercel (dòng 986) | 2 | S |
| Trang quản trị lọc ngày và biểu đồ theo giờ DB; hạn gói tính bằng hai nguồn giờ (dòng 1080, 1238) | 2 | S |
| Chưa có nơi ghi nhật ký chung: còn 209 chỗ `console.*` (dòng 319) | 3 | M |
| Đưa `test:ui` vào CI; phủ thêm điện thoại, trợ lý, xuất ảnh; giả lỗi AI (dòng 359, 727, 728) | 2 | M |
| Test tích hợp chưa tách dữ liệu của từng người chạy (dòng 244) | 3 | S |
| Chụp lại bộ ảnh mẫu `docs/anh/` (dòng 191, 698, 1231) | 3 | S |
| Trang công khai: khối tự chọn, chỗ chân trang chồng kiểu; trang đăng nhập và biểu đồ chưa tải chậm được (dòng 958, 994, 1003) | 3 | M |
| Module khác còn lấy hàm lịch qua controller; mốc cỡ file cần hạ (dòng 320, 363) | 3 | S |
| Mã đăng nhập mạng xã hội chỉ đúng khi chạy một bản Backend (dòng 1065) | 3 | M |
| Chỉ làm khi dữ liệu lớn: dời ảnh khỏi DB, tải cây theo nhánh, bảng tổ tiên dựng sẵn, nhiều bản Backend (dòng 1144–1148) | 3 | L |

Ba test đỏ ngẫu nhiên, do cách viết test chứ không phải do mã chạy sai:

- `tests/socket.auth.test.js`: lọc phòng bằng dấu `_`, mà mã kết nối ngẫu nhiên đôi khi cũng có `_`.
- `tests/socket.session.test.js`: token sống 1 giây bị làm tròn theo giây, có lúc hết hạn trước khi kiểm.
- `tests/genealogy.bookPdf.model.test.js`: đòi xuất 5.000 người dưới 20 giây; máy rảnh mất 7–9 giây, máy bận mất 21,6 giây.

## C. Chưa kiểm được trên môi trường thật

| Nhóm | Cần thử |
| --- | --- |
| Điện thoại và trình duyệt khác | iPhone/Safari, Android, Firefox: bàn phím che ô nhập, kéo cây, ảnh HEIC, ghi âm, quay video, xuất ảnh (dòng 240, 376, 409, 640, 930, 968, 974, 1231, 1253) |
| In giấy | In thật rồi ghép nhiều tờ; mở PDF bằng Acrobat (dòng 1253) |
| Dữ liệu thật | Ảnh không rõ dòng họ (260); tệp bỏ dở (241); **ngày sinh, ngày mất có thể lùi một ngày do lỗi cũ (426)**; dữ liệu thử cần dọn (1071, 1082, 1095); chuỗi bí mật trong thanh toán cũ (135–144) |
| Trên Render | Biến môi trường, tên mô hình Groq, thời gian trả lời của trợ lý, số lớp proxy (dòng 37, 131, 797, 983, 1066, 1091, 1092, 1094) |
| Migration trên DB thật | Bản chạy thật đang ở mốc nào (dòng 712, 824, 854, 956, 992, 1018, 1044, 1064, 1163, 1178, 1193, 1203) |
| Tài khoản | Đã đổi mật khẩu hai tài khoản tạo ngày 15/11 chưa (dòng 757) |
| Sao lưu | 8 lần gần nhất đều xanh, nhưng chưa ai khôi phục thử vào một DB trống |
| CI | Job chạy trên MySQL cho phần tích hợp chưa có lần chạy nào |
| Đi tay trên trình duyệt | Các màn ghi ở dòng 557, 758, 843, 857, 957, 984, 993, 1002, 1011, 1019, 1027, 1048, 1069, 1074, 1169, 1170, 1191, 1204, 1210, 1218, 1225 |

## D. Phụ lục: đã làm rồi, bỏ khỏi danh sách

Các dòng dưới đây trong `VIEC_CHUA_LAM.md` vẫn ghi như còn mở nhưng mã đã có. Chưa xóa ở file đó vì nhiều nhánh đang cùng sửa.

| Dòng | Việc | Bằng chứng |
| --- | --- | --- |
| 25 | Giới hạn tệp 5,9 MB, ảnh tự thu nhỏ | `config/uploadLimits.js:13-22`, `04dead5` |
| 61 | Ảnh của bài chờ duyệt | `2162818` |
| 214, 332 | Tải lại giữ cây đang xem; chừa chỗ cho khung trợ lý | `59e41e4` |
| 215 | Câu lỗi "Kiểm tra cây" theo ngôn ngữ | `05a70c6` |
| 216 | Tìm "dinh" ra "Đinh" trên cây | `bb2086e` |
| 300 | Trả tên người trên đường quan hệ | `55949f5` |
| 301, 302 | Danh sách người khớp; số giây phải chờ | `chatbotSecurity.js:71-73` |
| 344, 345, 346, 412 | "Mấy đứa cháu", "ông cố", "bà cô Hạnh", tuổi và con giáp | `1a7cec9` và bộ đo hiện tại |
| 484, 558, 623, 700 | Bỏ bộ đọc câu cũ (L14) | thư mục `intents/legacy/` không còn |
| 518, 860, 881, 882 | "Cháu của X", "ba co toi", từ không ghi cạnh | bộ đo hiện tại |
| 556, 595, 597, 598, 1049, 1123, 1197, 1211 | Cảnh báo ESLint | `npm run lint`: 0 |
| 638–640, 646–651, 659–662, 671–683 | Bảng nhánh và người làm đầu tháng 12 | đã gộp hoặc hết hiệu lực |
| 696 | Bộ CSS tối thiểu | `Frontend/src/styles/ui/` |
| 726, 742 | Schema trên MySQL 8 | job `e2e` xanh ngày 25/11 |
| 739 | Trigger phiên bản đồ thị | thay bằng `graphVersion.js` |
| 769, 770, 799, 931 | CSS cũ của thanh công cụ cây | không còn trong mã |
| 796, 802 | `CREATE TABLE` cho gói cước và quỹ | `database/schema/init.sql:322-413` |
| 801 | Nhãn nút xóa dòng họ | `GenealogyManagement.jsx:263` |
| 840, 858, 859 | Trạng thái lỗi ở trang quản trị; ảnh thật khi xuất cây; kiểm dữ liệu lịch | `51a26a6` và mã hiện tại |
| 884, 948 | Chuyển DB khỏi Aiven | sao lưu đang trỏ TiDB Cloud |
| 888–890, 911 (một phần), 917 | Hỏi với tư cách người khác; các mục chờ duyệt K, P | `viewerPerson.js` |
| 934, 947, 967, 1121, 1122 | Tách các file lớn | `FamilyTreeEditor.jsx` 69 dòng, `ClanFundPage.jsx` 77, `member.controller.js` 17 |
| 945, 963–966 | Ảnh 390px; nhánh dở về vẽ cây | đã thay bằng mã hiện tại |
| 958 (hai ý) | Phân trang và ô nhận tin ở trang Tin tức | mã hiện tại |
| 981, 1090 | Đặt sao lưu tự động | 8 lần gần nhất xanh |
| 1012, 1134, 1187 | Nhập GEDCOM | `gedcomCommit.service.js` |
| 1020 (một ý) | Nút AI soạn thông báo | mã hiện tại |
| 1075, 1076 | Ghi âm ở trang kỷ niệm | `2f6fa6e`, `d1ce956` |
| 1081 | Nâng `react-router-dom` lên bản 7 | `Frontend/package.json` |
| 1100 | Trợ lý có trả số điện thoại không | chốt: không, trừ người có quyền |
| 1108, 1206, 1217 | Chuỗi giao diện viết cứng | `vi.json`, `en.json` |
| 1133 | Sổ gia phả PDF | `bookPdf.controller.js` |
| 1165, 1176–1179, 1184–1186, 1190 | Ghi chú gộp nhánh; lỗi ở `MembersPage` | đã gộp, đã sửa |
| 1237, 1240 | Đếm ngày và giờ hẹn theo giờ Việt Nam | `a4207e9`, `c2525ca` |
