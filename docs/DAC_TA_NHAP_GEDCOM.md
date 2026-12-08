# P4.5 — Nhập GEDCOM

Quản lý cây có thể đưa dữ liệu gia phả từ tệp GEDCOM vào một dòng họ, kiểm tra quan hệ và xử lý hồ sơ nghi trùng trước khi lưu. Đây là đề xuất MVP cho [P4.5](VIEC_CHUA_LAM.md#p4--tính-năng-mới), lấy tệp GEDCOM 5.5.1 do CAP2 xuất làm mẫu tương thích.

## User story và tiêu chí chấp nhận

| User story | Given (Cho trước) | When (Khi) | Then (Thì) |
| --- | --- | --- | --- |
| Là quản lý, tôi muốn tải tệp vào đúng dòng họ. | Manager có dòng họ được quản lý, hoặc admin đã chọn dòng họ. | Tải một tệp `.ged` lên. | Hệ thống kiểm quyền, giới hạn và định dạng. Tệp lỗi có thông báo chỉ vị trí khi xác định được. Người dùng có thể chọn tệp khác. |
| Tôi muốn thấy dữ liệu sẽ được nhập. | Tệp đọc được. | Mở bản xem trước. | Hiện dòng họ đích, số người/hộ/liên kết, dữ liệu đã chuẩn hóa, cảnh báo và lỗi chặn theo mã bản ghi hoặc dòng. Mở, tải lại hoặc hủy bản xem trước không ghi DB. |
| Tôi muốn quyết định cách xử lý từng người nghi trùng. | Có ứng viên là hồ sơ hiện có trong dòng họ. | Chọn bỏ qua, gộp vào một đích hợp lệ, hoặc tạo mới. | Hiện tác động có thể xác định và yêu cầu xử lý hết mục nghi trùng trước khi xác nhận. Máy chủ kiểm lại đồ thị khi ghi. |
| Tôi muốn xác nhận đúng nội dung đã duyệt. | Các lựa chọn đã đủ, quyền còn hiệu lực và người quản lý đã xem cảnh báo. | Xác nhận nhập. | Kiểm lại quyền, dữ liệu và đồ thị hiện tại. Lưu toàn bộ trong một giao dịch. Nếu dữ liệu đã đổi làm bản xem trước lỗi thời, trả `409 PREVIEW_STALE` và quay về Xem trước. Nếu có lỗi khi ghi, hoàn tác toàn bộ. |
| Tôi muốn biết kết quả. | Lần nhập đã hoàn tất hoặc thất bại. | Nhận phản hồi hoặc gửi lại sau khi mất kết nối. | Thành công hiển thị số người tạo/gộp/bỏ qua, số hộ và liên kết tạo mới, cùng danh sách xung đột được giữ nguyên và cảnh báo. Thất bại nêu lỗi và không có thay đổi một phần. Gửi lại cùng yêu cầu đã thành công trả kết quả cũ. |

## Ánh xạ dữ liệu MVP

| GEDCOM | CAP2 và quy tắc đề xuất |
| --- | --- |
| `INDI` | Một bản nháp `people` với `clan_id` do máy chủ xác định. Xref như `@I42@` chỉ có nghĩa trong tệp, kể cả khi trùng ID từng xuất từ CAP2. Cấp ID thật khi lưu hoặc ánh xạ tới hồ sơ được chọn khi gộp. |
| `NAME`, `GIVN`, `SURN` | Ưu tiên thành phần tên có cấu trúc ở NAME chính đầu tiên có nội dung. Với `Văn An /Nguyễn/`, lưu `surname=Nguyễn`, `middle_name=Văn`, `first_name=An`, `display_name=Nguyễn Văn An`. Tách từ cuối của phần tên gọi theo quy ước tiếng Việt. Với tên tự do, giữ thứ tự chữ trong `display_name`, để trống thành phần chưa xác định và báo cảnh báo. Nếu không dựng được tên, bộ đọc trả `display_name=''`, các phần tên là `null` và cảnh báo `MISSING_NAME` kèm dòng, mã bản ghi. Hồ sơ vẫn được nhập, giao diện dùng mã bản ghi khi tên rỗng. Tên tự do có `FREE_NAME`, tên bổ sung có `ALTERNATE_NAME`. Tên vượt giới hạn cột (255 ký tự hiển thị, 100 mỗi thành phần) có `LONG_NAME` ở bước xem trước và cần chỉnh nguồn hoặc bỏ bản ghi trước khi ghi. |
| `SEX` | M → `gender=1`, F → `gender=2`, thiếu hoặc không xác định → `NULL`. Không suy giới tính từ tên hoặc vai trò trong FAM. |
| `BIRT.DATE`, `DEAT.DATE`, `MARR.DATE` | Lần lượt vào `people.birth_date`, `people.death_date`, `families.marriage_date` cùng cột `*_date_precision`. Ngày đủ hợp lệ → `exact`; tháng/năm → ngày 01 và `month`; chỉ năm → 01/01 và `year`; `ABT` hợp lệ → 01/01 của năm và `approximate` (cùng mức chi tiết với bộ xuất CAP2). Ngày đại diện chỉ dùng để lưu, giao diện hiển thị theo precision. Kiểm ngày lịch Gregory thực, kể cả năm nhuận và phạm vi cột DATE. `BEF`, `AFT`, `BET … AND …` là mốc/khoảng mà enum hiện tại không diễn đạt được. Lưu `NULL` / `unknown`, giữ nguyên văn trong cảnh báo xem trước. Áp dụng tương tự cho ngày tự do, ngày sai hoặc lịch chưa hỗ trợ. Ngày sinh/mất hợp lệ dùng `solar`. |
| `DEAT`, `BIRT.PLAC`, `NOTE` | `DEAT Y` hoặc sự kiện mất có chi tiết → `is_living=0` kể cả ngày không sử dụng được. `DEAT N` hoặc thiếu bằng chứng rõ ràng → `NULL` cho MVP. `BIRT.PLAC` có thể đọc ở bước xem trước. Khi ghi, giữ nguyên quê quán hiện có và để trống `hometown` cho hồ sơ mới. NOTE nội tuyến → `bio`. Giải mã `@@`, nối `CONC` và `CONT` theo ngữ cảnh, hiển thị dưới dạng văn bản. |
| `FAM.HUSB/WIFE/CHIL` | `families.father_id/mother_id` từ HUSB/WIFE và `children(family_id, person_id, sort_order)` từ CHIL theo thứ tự trong tệp. FAM là nguồn liên kết chính, đối chiếu FAMC/FAMS và cảnh báo khi bất nhất. Có thể thiếu một phụ huynh. Hộ mất cả hai đầu phụ huynh cần xử lý hoặc bỏ để tránh tạo chung khóa cặp `(0,0)`. Xref trùng làm tệp không xác định được; tham chiếu thiếu/sai loại chặn quan hệ tương ứng cho đến khi sửa nguồn hoặc xác nhận bỏ quan hệ. |
| Thuộc tính quan hệ | Đề xuất `visibility=managers` cho hộ mới, giữ visibility hộ đã có. `MARR` cho phép đặt `union_type=marriage`; nếu thiếu dùng `unknown`. Hộ mới dùng mặc định DB `relationship_status=active`. Với CHIL chưa có bằng chứng về loại con, dùng `child_type=unknown`; chỉ chọn dòng chính khi đồ thị có một lựa chọn rõ ràng, chặn trường hợp mơ hồ cho tới khi sửa nguồn hoặc loại liên kết. Giữ loại con/dòng chính của liên kết dùng lại. Tính đời bằng quy tắc CAP2, coi đời ban đầu của gốc mới là 1 khi không suy được từ đồ thị. |

Chuẩn hóa chuỗi Unicode NFC sau khi giải mã, giữ dấu tiếng Việt. MVP đọc GEDCOM 5.5.1, chỉ UTF-8 có hoặc không BOM. Kiểm UTF-8 nghiêm ngặt, báo lỗi khi byte không hợp lệ hoặc bảng mã/phiên bản chưa hỗ trợ. Chấp nhận CRLF/LF, kiểm HEAD/TRLR và cấp bản ghi. Giới hạn tạm là **5 MiB/tệp và 5.000 INDI/tệp**. Kiểm byte trong lúc nhận, số người trong lúc phân tích, trả lỗi vượt ngưỡng trước khi đối chiếu. Ảnh, tài liệu đính kèm, liên hệ, trích dẫn nguồn, DIV, loại con theo PEDI, lịch ngoài Gregory và nhãn tùy biến nằm ngoài MVP. Báo nhóm nhãn bị bỏ; không tải URL hay mở tệp được tham chiếu.

## Đối chiếu và xử lý trùng

Tái sử dụng cách chuẩn hóa và chấm điểm của [duplicates.service.js](../Backend/src/modules/genealogy/duplicates.service.js) để so INDI trong tệp với hồ sơ hoạt động cùng dòng họ. Đặt ID tạm riêng với ID DB, dùng tín hiệu tên, năm sinh/mất, giới tính và quan hệ khi có. Chỉ dùng đời khi có căn cứ. Trả lý do và mức tin cậy, không tự gộp. Rà soát bổ sung tên một từ và nhóm tên quá lớn vì bộ gom ứng viên hiện tại có thể loại chúng. Hồ sơ lưu trữ không làm đích gộp.

- **Bỏ qua** — không tạo hồ sơ và không ánh xạ INDI. Bỏ các liên kết tới INDI đó, hiện tác động (ví dụ hộ còn một phụ huynh) trước khi xác nhận. Liên kết của những người còn lại vẫn được kiểm.
- **Gộp** — ánh xạ INDI tới hồ sơ hoạt động đã chọn cùng họ qua `targetPersonId`. Chỉ điền trường trống đã hiển thị trong bản xem trước. Cặp ngày và precision cập nhật cùng nhau, giữ dữ liệu hiện có khi xung đột, báo chênh lệch. Giữ nguyên tài khoản và lịch sử hồ sơ. Chặn đích không hợp lệ hoặc gộp gây xung đột đồ thị.
- **Tạo mới** — cấp ID mới, kể cả khi có ứng viên nếu người quản lý xác nhận. Hồ sơ không có ứng viên mặc định tạo mới.
- Dùng lại hộ theo khóa dòng họ/cặp phụ huynh không phân biệt thứ tự và liên kết theo khóa `(family_id, person_id)`. Giữ vai trò và thuộc tính hiện có, báo xung đột thay vì đổi ngầm. Với nhiều FAM khác nhau cùng khóa, nhất là hộ chỉ có một phụ huynh, chỉ dùng lại khi xác định là cùng hộ. Trường hợp mơ hồ chặn cho tới khi xử lý.

## Quyền và an toàn

- Preview và commit cùng xác thực, chỉ nhận admin/manager. Dùng [managerClan.service.js](../Backend/src/modules/manager/managerClan.service.js) để suy dòng họ manager từ hồ sơ tài khoản, dự phòng là membership active đầu tiên. Từ chối dòng họ khác do client gửi. Admin phải chọn rõ `clan_id` đang tồn tại cho thao tác ghi. Member, kể cả có khóa sửa cây, không được nhập.
- Chỉ đọc ứng viên cùng họ. Kiểm phạm vi từng người, hộ và liên kết được thêm/dùng lại, kể cả ID đích bị sửa trong request. Khoanh cả tính lại đời và báo cáo vào một dòng họ. Tệp và tên tệp không quyết định quyền hoặc dòng họ đích.
- Preview chỉ đọc. Máy chủ tạo `preview_hash` để đối chiếu khi nhận lại tệp ở bước xác nhận. Nếu tái dùng `loadClanRows`, tách phần đọc khỏi `ensureGenealogySchema()` vì phần khởi tạo có thể dùng DDL. Không ghi nội dung tệp trong log.
- Commit khóa dòng họ theo mẫu [relationCommand.service.js](../Backend/src/modules/genealogy/relationCommand.service.js), đọc và kiểm lại dữ liệu ảnh hưởng. Dựng đồ thị cuối và dùng quy tắc hiện có để chặn lỗi mới như tự làm cha/mẹ, vòng tổ tiên, vai trò vợ/chồng mâu thuẫn hoặc nhiều dòng chính. Ghi người, ID ánh xạ, hộ, liên kết, tính lại đời và kết quả chống nhập lặp trong một giao dịch. Lỗi ở bất kỳ bước nào đều rollback.

## API nhập GEDCOM

- `POST /api/manager/tree/import.gedcom/preview` nhận multipart `file` và `clan_id` cho admin. Trả `{people, families, warnings[{line, code, message}], duplicates[{importRef, candidates}], preview_hash}`. Máy chủ tính `preview_hash = sha256(nội dung file + clan_id + phiên bản dữ liệu dòng họ)`.
- `POST /api/manager/tree/import.gedcom/commit` nhận multipart `file`, `clan_id` cho admin, `preview_hash`, `idempotency_key` và trường `decisions` chứa JSON `[{importRef, action: create|skip|merge, targetPersonId?}]`. Mỗi bản ghi nghi trùng cần quyết định. Khi gộp, đích phải thuộc cùng dòng họ. Chỉ điền trường trống, trả các trường khác giá trị trong `conflicts` và giữ giá trị hiện có.
- Thành công trả 200 `{import_id, created: {people, families, children}, merged, skipped, conflicts[{importRef, targetPersonId, field, existing, incoming}], warnings[]}`. Bảng `gedcom_imports` lưu kết quả trong cùng giao dịch. Cùng khóa và cùng tệp trong phạm vi được phép trả kết quả cũ kèm `replayed: true`, kể cả sau khi lần ghi thành công đã đổi phiên bản dữ liệu.
- Commit trả `400 DECISION_REQUIRED` nếu thiếu quyết định cho bản ghi nghi trùng, `400 INVALID_MERGE_TARGET` nếu đích gộp không hợp lệ, `409 PREVIEW_STALE` nếu bản xem trước lỗi thời và `409 IDEMPOTENCY_CONFLICT` nếu dùng lại khóa với tệp khác. Trả 413 khi vượt giới hạn, 403 khi thiếu quyền. Khi giao dịch lỗi, hoàn tác toàn bộ.

## Kiểm thử và chia việc

- **Backend 1** — parser và chuẩn hóa, hợp đồng preview và phân quyền. Test tệp do CAP2 xuất, UTF-8/BOM, từ chối ANSEL, byte lỗi, tên một từ/thiếu vẫn nhập được/quá dài, ngày nhuận/sai, ABT/BEF/AFT/BET, dòng nối, Xref lặp/thiếu/sai loại và hai giới hạn upload.
- **Backend 2** — đối chiếu trùng, áp lựa chọn lên đồ thị nháp rồi commit. Test ba lựa chọn trong cùng tệp, tên gần giống, gộp vào hồ sơ đã lưu trữ/ngoài họ bị từ chối, hộ trùng khóa, hộ một phụ huynh, CHIL lặp, vòng tổ tiên và nhiều dòng chính. Test preview không ghi DB, admin thiếu dòng họ, manager giả mạo dòng họ, member có khóa, thay quyền giữa hai bước, dữ liệu đổi sau preview, quyết định thiếu, hai commit đồng thời, lỗi giữa giao dịch, gửi lại cùng khóa/cùng tệp sau khi mất phản hồi và xung đột khi dùng cùng khóa với tệp khác.
- **Frontend 1** — từ trang cây quản lý, chọn dòng họ/tệp rồi hiển thị thống kê, lỗi theo bản ghi và ứng viên. Test tệp lỗi, tệp vượt ngưỡng và hiển thị chuỗi từ tệp dưới dạng văn bản.
- **Frontend 2** — chọn cách xử lý, xem tác động, xác nhận và hiển thị báo cáo. Test chưa xử lý hết mục trùng, preview lỗi thời, bấm xác nhận hai lần, thử lại sau mất kết nối, hủy và quay về cây sau thành công.

## Câu hỏi mở

Các lựa chọn dưới đây là **mặc định tạm, chờ người dùng xác nhận**.

| Cần xác nhận | Mặc định tạm |
| --- | --- |
| Có cần ANSEL ngay? Tệp thực tế lớn cỡ nào? | Chỉ UTF-8. Tối đa 5 MiB và 5.000 người mỗi tệp. |
| Có cần lưu nguyên văn ngày ước lượng hoặc khoảng ngày để tra cứu? | ABT → `approximate`. BEF/AFT/BET → `unknown`, chỉ giữ nguyên văn trong cảnh báo xem trước. |
| Hộ mới hiển thị cho ai? Có dùng nơi sinh làm quê quán? | Đề xuất hộ mới chỉ quản lý thấy. Không dùng BIRT.PLAC làm quê quán. |
| Có cần chọn loại con hoặc dòng chính ngay khi xem trước? | Chưa cho chọn ở bước xem trước. |
| Có cho chọn ghi đè từng trường khi gộp? | Chỉ điền trường trống và báo trường xung đột. |
