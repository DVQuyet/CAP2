# P4.5 · Nhập GEDCOM cho quản lý dòng họ

## Điểm vào

Trong [ManagerGenealogy.jsx](../Frontend/src/features/tree/pages/ManagerGenealogy.jsx), đặt nút ghost **Nhập GEDCOM** ngay trước **Xuất GEDCOM** trong `tree-panel-actions`. Nhóm thao tác xuống dòng ở 390 px. Chỉ hiện nút với người có quyền nhập vào dòng họ đang mở. Cho phép nhập vào cây rỗng khi đã tải được thông tin dòng họ. Khi triển khai, sửa gợi ý `tree.page.gedcomHint` để mô tả riêng hành động xuất và bỏ câu “Chỉ xuất” ở hai ngôn ngữ.

Dùng một `Modal` cỡ `lg` cho cả năm bước. Hiện tên dòng họ trong đầu hộp thoại. Giữ tệp, dòng họ đích và `preview_hash` cho bước xác nhận. Khi rời phiên nháp bằng Hủy, Đóng hoặc Esc, dùng xác nhận bỏ bản xem trước của trình quản lý hộp thoại hiện có. Đặt `dismissOnBackdrop={false}`. Hủy và Đóng dùng chung kiểm tra bản nháp. Với nội dung xác nhận riêng trong bảng vi/en, dùng `useConfirm` và một đường xử lý đóng chung. Trong lúc ghi dữ liệu, khóa đường đóng và chuyển bước, kể cả Esc, rồi mở lại khi có kết quả cuối hoặc cần xác định kết quả sau gián đoạn kết nối.

## Luồng và điều kiện chuyển bước

| Bước | Nội dung và hành vi | Điều kiện đi tiếp |
|---|---|---|
| 1. Chọn tệp | Một ô chọn tệp gốc, một tệp `.ged`. Hiện tên tệp, dung lượng và giới hạn 5 MiB và 5.000 người. Hỗ trợ UTF-8. Chọn tệp xong vẫn ở bước 1. Nút **Xem trước** gửi tệp để phân tích. | Tệp vượt qua kiểm tra phía trình duyệt. Định dạng, phiên bản hỗ trợ và nội dung hợp lệ do máy chủ xác nhận. |
| 2. Xem trước | Hiện số **Người trong tệp** và **Gia đình trong tệp**, kể cả giá trị 0. Cảnh báo hiển thị dòng, thông điệp, giá trị gốc khi có và cách xử lý. Với lỗi chặn, hiện lý do và **Đổi tệp**. Thiếu tên là cảnh báo `MISSING_NAME` và vẫn được nhập. Nhãn nguồn dùng mã bản ghi khi tên rỗng. Hiện số bản ghi nghi trùng. | Có ít nhất một bản ghi đủ điều kiện xử lý và không còn lỗi chặn. Nếu không có trùng, **Xem lại trước khi nhập** sang bước 4, với bước 3 hiện “Không có bản ghi trùng”. |
| 3. Xử lý trùng | Đối chiếu người trong tệp và ứng viên có sẵn theo tên, năm sinh, đời hoặc quan hệ khi dữ liệu có sẵn. Hiện lý do máy chủ đề xuất trùng. Mỗi người ban đầu là **Chưa chọn**. Chọn **Bỏ qua**, **Gộp** hoặc **Tạo mới** cho từng người. Lưu lựa chọn khi đổi bộ lọc, sang trang hoặc quay lại. | Mọi bản ghi nghi trùng đã có quyết định hợp lệ, cả các bản ghi ngoài trang đang xem. Nếu gộp, mỗi người phải có một đích cụ thể hợp lệ. |
| 4. Xác nhận | Hiện dòng họ đích, tên tệp, dự kiến **Tạo mới / Gộp / Bỏ qua**, và số quan hệ dự kiến nếu tính được từ dữ liệu xem trước. Hiện lại các cảnh báo ảnh hưởng đến kết quả. Cho quay lại chỉnh quyết định. **Xác nhận nhập** gửi lại tệp cùng `preview_hash`, `idempotency_key`, `decisions` và `clan_id` với admin. | Phiên xem trước còn hiệu lực, lựa chọn hợp lệ và có thay đổi dự kiến. Lựa chọn bỏ qua toàn bộ mà không phát sinh thay đổi khác dẫn tới trạng thái “Không có thay đổi để nhập”. |
| 5. Kết quả | Thành công hiện số người, hộ và liên kết đã tạo, số người đã gộp/bỏ qua, cảnh báo và danh sách `conflicts` với giá trị hiện có được giữ nguyên. Lỗi xác định hiển thị nguyên nhân và thông báo chưa ghi dữ liệu. Khi thành công, **Về cây gia phả** đóng wizard và làm mới bằng `loadTree`. Nếu tải lại cây lỗi, dùng lỗi và **Thử lại** của trang cây, giữ kết quả nhập đã xác nhận. | Đây là điểm kết thúc. Hiện kết quả trong hộp thoại đến khi người dùng đóng. |

**Quay lại và đổi tệp.** Quay lại giữ quyết định và phiên còn hiệu lực. **Đổi tệp** đi qua xác nhận nếu đã có bản xem trước hoặc quyết định. Sau khi xác nhận, xóa bản xem trước, lựa chọn, `preview_hash` và khóa của yêu cầu cũ. Bỏ qua phản hồi muộn của phiên trước để tên tệp và dữ liệu xem trước luôn khớp.

### Chọn theo dòng và hàng loạt

- **Bỏ qua** loại bản ghi nguồn theo quy tắc máy chủ. **Gộp** yêu cầu chọn đích từ danh sách ứng viên hợp lệ và hiển thị trước những thay đổi đã biết. **Tạo mới** yêu cầu giữ nguồn là người riêng. Cách giữ trường, ánh xạ quan hệ khi bỏ qua và phạm vi ảnh hưởng do nghiệp vụ/API cung cấp, giao diện hiển thị trước hệ quả có thể xác định.
- Checkbox từng dòng dùng để tạo nhóm thao tác. Checkbox đầu danh sách chỉ chọn các mục của trang đang hiển thị và có trạng thái chọn một phần. Hiện “Đã chọn {count} người” và **Bỏ chọn tất cả**. Xóa vùng chọn hàng loạt khi đổi trang hoặc bộ lọc, giữ các quyết định đã áp dụng.
- Chọn hành động, xem phạm vi và bấm **Áp dụng cho {count} người**. Nếu có quyết định cũ, báo số quyết định sẽ được thay thế trước khi áp dụng. Với **Gộp**, chỉ áp dụng cho các dòng có đúng một đích hợp lệ theo ứng viên trong bản xem trước. Dòng có nhiều đích, thiếu đích hoặc xung đột đích giữ quyết định cũ và hiện lý do để xử lý riêng. Bản xem trước của thao tác hàng loạt ghi rõ số dòng có thể áp dụng và số dòng cần xử lý riêng. Nhóm không có dòng hợp lệ vô hiệu hóa nút áp dụng.
- Bộ lọc **Tất cả / Chưa xử lý** và số còn lại tính trên toàn bộ bản xem trước. Sau mỗi thay đổi quyết định, cập nhật tổng và thông báo số dòng vừa áp dụng qua vùng trạng thái. Nếu lọc làm dòng biến mất, đưa focus về dòng kế tiếp hoặc bộ lọc nếu danh sách rỗng.

## Bố cục và thành phần

| Vùng | Desktop tham chiếu 1280 px | Màn hình 390 px |
|---|---|---|
| Đầu hộp thoại | Tiêu đề, tên dòng họ và nút Đóng. Dưới đó là danh sách năm bước theo chiều ngang, đánh dấu bước hiện tại. | Lề ngoài 16 px, khung khoảng 358 px. Hiện “Bước {step}/{total} · {name}”. Cho tên dài xuống dòng. |
| Bước 1–2 | Tên tệp trước, hai ô số liệu cùng hàng, cảnh báo dưới toàn chiều rộng. | Ô chọn tệp và tên xếp dọc. Hai ô số liệu tự xuống hàng nếu thiếu chỗ. Cảnh báo và giá trị gốc ngắt dòng. |
| Bước 3 | Thanh lọc và thao tác hàng loạt, tiếp theo là bảng có các cột Tệp / Trong cây / Quyết định. Nút phân trang sau danh sách. | Thanh lọc và thao tác hàng loạt xếp dọc. Dùng danh sách thẻ theo K7 ở ≤480 px. Mỗi thẻ theo thứ tự checkbox, người trong tệp, ứng viên trong cây, lý do và quyết định. Select rộng theo thẻ. |
| Bước 4–5 | Tóm tắt theo cặp nhãn–giá trị, cảnh báo và chi tiết bên dưới. | Nhãn đặt trên giá trị, nhóm số liệu tự xuống hàng. |
| Chân hộp thoại | Chân cố định trong Modal, Quay lại hoặc Hủy bên trái, nút chính bên phải. Thân hộp thoại cuộn. | Nút chính rộng toàn hàng khi thiếu chỗ. Hành động phụ xuống dòng, vùng bấm tối thiểu 44 × 44 px khi chạm. Tính safe area và chiều cao viewport khả dụng khi bàn phím ảo mở. |

Dùng [quy ước K2/K7](thiet-ke/K2_K7.md) và [exports ui-*](../Frontend/src/shared/components/ui/index.js). Dùng `--space-4` cho lề trong và khoảng cách giữa nhóm, `--space-2` giữa điều khiển, `--ui-radius` và `--ui-ring`. Dùng `--surface` cho khung, `--surface-raised` và `--border` cho ô số liệu, `--font-display` cho tiêu đề/tên và `--font-ui` cho điều khiển. Chữ nhập trên mobile tối thiểu 16 px. Cảnh báo dùng màu ngữ nghĩa và chữ chỉ mức độ. Nút tiến/lưu dùng `Button` primary, nút phụ dùng secondary/ghost. Dùng `Field` cùng ô file gốc và `Select`, `Badge` tĩnh cho mức độ, `Skeleton` cho vùng đang tải, `IconButton` cho Đóng trong `Modal`. Giữ kết quả và lỗi quan trọng trong hộp thoại để đọc lại.

## Nội dung vi / en

Dùng namespace đề xuất `tree.gedcomImport` trong hai bộ locale, dùng quy tắc số nhiều của i18next với `count`. Tên tệp và dữ liệu gốc hiển thị dưới dạng văn bản. Mã lỗi/cảnh báo từ API ánh xạ sang thông điệp đã dịch.

| Ngữ cảnh | vi | en |
|---|---|---|
| Nút mở, tiêu đề | Nhập GEDCOM | Import GEDCOM |
| Các bước | Chọn tệp · Xem trước · Xử lý trùng · Xác nhận · Kết quả | Choose file · Preview · Resolve duplicates · Confirm · Results |
| Nhãn tệp và gợi ý | Tệp GEDCOM · Chọn một tệp .ged. | GEDCOM file · Choose one .ged file. |
| Thao tác chung | Hủy · Đóng · Quay lại · Đổi tệp · Thử lại | Cancel · Close · Back · Change file · Try again |
| Bỏ nháp | Bỏ bản xem trước và các lựa chọn? · Tiếp tục chỉnh · Bỏ bản xem trước | Discard the preview and your choices? · Keep editing · Discard preview |
| Số liệu | Người trong tệp · Gia đình trong tệp · Cảnh báo | People in file · Families in file · Warnings |
| Cảnh báo mẫu | Không lưu được ngày này: {value}. · Thiếu tên ở bản ghi {id}. | This date cannot be saved: {value}. · Missing name in record {id}. |
| Tiến từ bước 2–3 | Xử lý bản ghi trùng · Xem lại trước khi nhập | Resolve duplicate records · Review import |
| Quyết định | Chưa chọn · Bỏ qua · Gộp · Tạo mới · Chọn người để gộp | No decision · Skip · Merge · Create new · Choose a person to merge into |
| Hàng loạt | Tất cả · Chưa xử lý · Đã chọn {count} người · Bỏ chọn tất cả · Áp dụng cho {count} người | All · Unresolved · {count} people selected · Clear selection · Apply to {count} people |
| Danh sách trùng | Người trong tệp · Người trong cây · Quyết định · Còn {count} bản ghi cần xử lý | Person in file · Person in tree · Decision · {count} records still need a decision |
| Gộp hàng loạt | Có thể áp dụng cho {eligible} người. Cần xử lý riêng {remaining} người. Sẽ thay thế {changed} quyết định. | Can apply to {eligible} people. Review {remaining} people individually. This will replace {changed} decisions. |
| Phạm vi xác nhận | Dòng họ đích · Không có thay đổi để nhập. · Xác nhận nhập | Destination family tree · There are no changes to import. · Confirm import |
| Đang tải | Đang đọc tệp GEDCOM… · Đang nhập GEDCOM… · Đang kiểm tra kết quả… | Reading GEDCOM file… · Importing GEDCOM… · Checking import status… |
| Rỗng | Chưa chọn tệp. · Tệp không có bản ghi có thể nhập. · Không có bản ghi trùng. · Không còn bản ghi cần xử lý. | No file selected. · The file contains no importable records. · No duplicate records found. · No unresolved records remain. |
| Lỗi tệp | Chọn tệp .ged. · Tệp vượt quá {limit}. · Không đọc được tệp GEDCOM. | Choose a .ged file. · The file exceeds {limit}. · This GEDCOM file could not be read. |
| Lỗi kết nối xem trước | Không tạo được bản xem trước. Thử lại với tệp này. | Could not create a preview. Try again with this file. |
| Phiên cũ | Bản xem trước đã hết hiệu lực. Hãy xem trước lại và kiểm tra các lựa chọn. | The preview is no longer valid. Preview the file again and review your choices. |
| Lỗi quyền | Bạn không có quyền nhập GEDCOM vào dòng họ này. | You don’t have permission to import GEDCOM into this family tree. |
| Kết quả lỗi | Không thể nhập GEDCOM. Chưa ghi dữ liệu. | Could not import GEDCOM. No data was saved. |
| Chưa rõ kết quả | Mất kết nối khi nhập. · Kiểm tra kết quả | Connection lost during import. · Check import result |
| Kết quả đã ghi | Đã nhập GEDCOM. · Đã tạo · Đã gộp · Đã bỏ qua · Trường giữ giá trị hiện có · Về cây gia phả | GEDCOM import complete. · Created · Merged · Skipped · Fields with existing values kept · Back to family tree |

## Trạng thái, phục hồi và dữ liệu

- **Xem trước đang tải.** Giữ kích thước nút và tên truy cập, khóa gửi lặp, hiển thị Skeleton theo bố cục xem trước. Nếu lỗi giữ tệp đã chọn khi còn truy cập được và cho thử lại. Lỗi trường gắn sát ô chọn tệp, lỗi dịch vụ hiển thị ở đầu bước.
- **Lỗi xác nhận hoặc thay đổi dữ liệu.** `409 PREVIEW_STALE` đưa người dùng về Xem trước, đọc lại tệp còn giữ và yêu cầu rà lại quyết định với `preview_hash` mới. `400 DECISION_REQUIRED` hoặc `400 INVALID_MERGE_TARGET` đưa về Xử lý trùng, đánh dấu dòng cần sửa. `409 IDEMPOTENCY_CONFLICT` hiển thị lỗi và yêu cầu xem lại tệp trước khi bắt đầu lần nhập mới. `403` chặn ghi và cho đóng hộp thoại.
- **Đang ghi hoặc chưa rõ kết quả.** Khóa gửi lặp trong khi chờ. Nếu mất kết nối, giữ nguyên yêu cầu và dùng **Kiểm tra kết quả** để gửi lại cùng tệp, dòng họ, hash, quyết định và `idempotency_key`. Kết quả 200 kèm `replayed: true` hiển thị như lần nhập thành công ban đầu. Chỉ mở bước Kết quả khi máy chủ đã xác nhận thành công hoặc lỗi, sau khi xử lý các mã có thể quay lại bước trước.
- **Tích hợp.** Dùng [hợp đồng API nhập GEDCOM](DAC_TA_NHAP_GEDCOM.md#api-nhập-gedcom). Tính thống kê nguồn từ `people` và `families`, lấy cảnh báo từ `warnings` và ứng viên theo `duplicates[].importRef`. Gộp gửi `targetPersonId` của người hiện có cùng họ. Hộ mới dùng `relationship_status=active`. Các mặc định UTF-8, giới hạn, ngày tháng, quê quán, loại con và cách gộp theo [Câu hỏi mở](DAC_TA_NHAP_GEDCOM.md#câu-hỏi-mở).

## Bàn phím và ARIA

- Modal dùng `role="dialog"`, `aria-modal="true"`, tên từ tiêu đề và vòng Tab/Shift+Tab của bộ dùng chung. Vô hiệu tương tác với cây phía sau. Vào bước 1 focus ô chọn tệp. Khi đổi bước, focus tiêu đề bước có `tabIndex={-1}` và cuộn tiêu đề vào vùng thấy được. Khi đóng, trả focus về nút mở, hoặc tiêu đề trang nếu nút đã mất.
- Stepper dùng danh sách có thứ tự và `aria-current="step"`. Nút dùng Enter/Space, checkbox dùng Space, Select hỗ trợ các phím gốc. Dùng nhãn kèm tên hoặc mã bản ghi để phân biệt các checkbox, Select quyết định và Select đích gộp. Bảng desktop có caption và `th scope="col"`. Chỉ bố cục đang hiển thị tham gia cây truy cập và thứ tự Tab.
- Dùng `aria-invalid` và `aria-describedby` cho lỗi trường. Focus trường lỗi đầu tiên hoặc tóm tắt lỗi khi xác nhận thất bại. Nguyên nhân nút đi tiếp bị khóa hiển thị cạnh nút. Dùng `aria-busy` cho vùng thay nội dung, `aria-hidden="true"` với Skeleton trang trí và một vùng `role="status"` bên ngoài phần bận cho cập nhật. Dùng `role="alert"` cho lỗi chặn phát sinh tại chỗ. Với giảm chuyển động, dùng dấu tải tĩnh kèm chữ.
- Kiểm thử luồng bằng Tab, Shift+Tab và Esc ở cả 1280 và 390 px, gồm xác nhận bỏ bản xem trước và giai đoạn đang ghi. Ở 390 px kiểm thêm tên dài, nhãn tiếng Anh, bàn phím ảo và khả năng cuộn đến mọi điều khiển mà không cuộn ngang.

## Tên thành phần React đề xuất

| Thành phần | Trách nhiệm |
|---|---|
| `GedcomImportDialog` | Giữ trạng thái wizard, phiên xem trước và lựa chọn, điều phối Modal, gửi preview/xác nhận và gọi `loadTree` từ trang cha sau khi ghi. |
| `GedcomImportStepper` | Tiến trình năm bước và nhãn hiện tại trên màn hình hẹp. |
| `GedcomFileStep` / `GedcomPreviewStep` | Ô chọn tệp, lỗi trường / thống kê, danh sách cảnh báo và lỗi chặn. |
| `GedcomDuplicateStep` / `GedcomDuplicateRow` | Lọc, chọn hàng loạt, bảng/thẻ và quyết định theo từng bản ghi. |
| `GedcomConfirmStep` / `GedcomResultStep` | Tóm tắt trước khi ghi / số liệu và chi tiết kết quả chính thức. |

Đặt các thành phần dưới `Frontend/src/features/tree/components/GedcomImport/`. Tích hợp lời gọi API trong `features/tree/api.js` theo quy ước hiện tại.
