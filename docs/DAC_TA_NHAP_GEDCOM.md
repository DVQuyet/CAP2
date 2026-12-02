# P4.5 — Nhập GEDCOM

Quản lý cây có thể đưa dữ liệu gia phả từ tệp GEDCOM vào một dòng họ, kiểm tra quan hệ và xử lý hồ sơ nghi trùng trước khi lưu. Đây là đề xuất MVP cho [P4.5](VIEC_CHUA_LAM.md#p4--tính-năng-mới), lấy tệp GEDCOM 5.5.1 do CAP2 xuất làm mẫu tương thích.

## User story và tiêu chí chấp nhận

| User story | Given (Cho trước) | When (Khi) | Then (Thì) |
| --- | --- | --- | --- |
| Là quản lý, tôi muốn tải tệp vào đúng dòng họ. | Manager có dòng họ được quản lý, hoặc admin đã chọn dòng họ. | Tải một tệp `.ged` lên. | Hệ thống kiểm quyền, giới hạn và định dạng. Tệp lỗi có thông báo chỉ vị trí khi xác định được. Người dùng có thể chọn tệp khác. |
| Tôi muốn thấy dữ liệu sẽ được nhập. | Tệp đọc được. | Mở bản xem trước. | Hiện dòng họ đích, số người/hộ/liên kết, dữ liệu đã chuẩn hóa, cảnh báo và lỗi chặn theo mã bản ghi hoặc dòng. Mở, tải lại hoặc hủy bản xem trước không ghi DB. |
| Tôi muốn quyết định cách xử lý từng người nghi trùng. | Có ứng viên trong dòng họ hoặc trong tệp. | Chọn bỏ qua, gộp vào một đích hợp lệ, hoặc tạo mới. | Hiện tác động lên hồ sơ và quan hệ, yêu cầu xử lý hết mục nghi trùng và tính lại đồ thị trước khi xác nhận. |
| Tôi muốn xác nhận đúng nội dung đã duyệt. | Các lựa chọn đã đủ, quyền còn hiệu lực, không còn lỗi chặn và các cảnh báo cần xác nhận đã được duyệt. | Xác nhận nhập. | Kiểm lại quyền, dữ liệu và đồ thị hiện tại. Lưu toàn bộ trong một giao dịch. Nếu dữ liệu đã đổi làm bản xem trước lỗi thời, yêu cầu xem lại. Nếu có lỗi khi ghi, hoàn tác toàn bộ. |
| Tôi muốn biết kết quả. | Lần nhập đã hoàn tất hoặc thất bại. | Nhận phản hồi hoặc gửi lại sau khi mất kết nối. | Thành công hiển thị số người tạo/gộp/bỏ qua, số hộ và liên kết thêm/dùng lại/bỏ, cùng lý do và cảnh báo. Thất bại nêu lỗi và không có thay đổi một phần. Gửi lại cùng yêu cầu đã thành công trả kết quả cũ. |

## Ánh xạ dữ liệu MVP

| GEDCOM | CAP2 và quy tắc đề xuất |
| --- | --- |
| `INDI` | Một bản nháp `people` với `clan_id` do máy chủ xác định. Xref như `@I42@` chỉ có nghĩa trong tệp, kể cả khi trùng ID từng xuất từ CAP2. Cấp ID thật khi lưu hoặc ánh xạ tới hồ sơ được chọn khi gộp. |
| `NAME`, `GIVN`, `SURN` | Ưu tiên thành phần tên có cấu trúc ở NAME chính đầu tiên có nội dung. Với `Văn An /Nguyễn/`, lưu `surname=Nguyễn`, `middle_name=Văn`, `first_name=An`, `display_name=Nguyễn Văn An`. Tách từ cuối của phần tên gọi theo quy ước tiếng Việt. Với tên tự do, giữ thứ tự chữ trong `display_name`, để trống thành phần chưa xác định và báo cảnh báo. Tên thiếu/rỗng hoặc vượt giới hạn cột (255 ký tự hiển thị, 100 mỗi thành phần) cần sửa nguồn hoặc bỏ bản ghi. Tên thay thế hiển thị cảnh báo. |
| `SEX` | M → `gender=1`, F → `gender=2`, thiếu hoặc không xác định → `NULL`. Không suy giới tính từ tên hoặc vai trò trong FAM. |
| `BIRT.DATE`, `DEAT.DATE`, `MARR.DATE` | Lần lượt vào `people.birth_date`, `people.death_date`, `families.marriage_date` cùng cột `*_date_precision`. Ngày đủ hợp lệ → `exact`; tháng/năm → ngày 01 và `month`; chỉ năm → 01/01 và `year`; `ABT` hợp lệ → 01/01 của năm và `approximate` (cùng mức chi tiết với bộ xuất CAP2). Ngày đại diện chỉ dùng để lưu, giao diện hiển thị theo precision. Kiểm ngày lịch Gregory thực, kể cả năm nhuận và phạm vi cột DATE. `BEF`, `AFT`, `BET … AND …` là mốc/khoảng mà enum hiện tại không diễn đạt được. Lưu `NULL` / `unknown`, hiển thị nguyên văn và cảnh báo ở bản xem trước/báo cáo. Áp dụng tương tự cho ngày tự do, ngày sai hoặc lịch chưa hỗ trợ. Ngày sinh/mất hợp lệ dùng `solar`. |
| `DEAT`, `BIRT.PLAC`, `NOTE` | `DEAT Y` hoặc sự kiện mất có chi tiết → `is_living=0` kể cả ngày không sử dụng được. `DEAT N` hoặc thiếu bằng chứng rõ ràng → `NULL` cho MVP. Để đọc lại tệp CAP2, đề xuất ánh xạ `BIRT.PLAC` → `hometown` và NOTE nội tuyến → `bio`. Giải mã `@@`, nối `CONC` và `CONT` theo ngữ cảnh, hiển thị dưới dạng văn bản. |
| `FAM.HUSB/WIFE/CHIL` | `families.father_id/mother_id` từ HUSB/WIFE và `children(family_id, person_id, sort_order)` từ CHIL theo thứ tự trong tệp. FAM là nguồn liên kết chính, đối chiếu FAMC/FAMS và cảnh báo khi bất nhất. Có thể thiếu một phụ huynh. Hộ mất cả hai đầu phụ huynh cần xử lý hoặc bỏ để tránh tạo chung khóa cặp `(0,0)`. Xref trùng làm tệp không xác định được; tham chiếu thiếu/sai loại chặn quan hệ tương ứng cho đến khi sửa nguồn hoặc xác nhận bỏ quan hệ. |
| Thuộc tính quan hệ | Đề xuất `visibility=managers` cho hộ mới, giữ visibility hộ đã có. `MARR` cho phép đặt `union_type=marriage`; nếu thiếu dùng `unknown`. Tình trạng quan hệ mặc định `unknown`. Với CHIL chưa có bằng chứng về loại con, dùng `child_type=unknown`; chỉ chọn dòng chính khi đồ thị có một lựa chọn rõ ràng, chặn trường hợp mơ hồ cho tới khi sửa nguồn hoặc loại liên kết. Giữ loại con/dòng chính của liên kết dùng lại. Tính đời bằng quy tắc CAP2, coi đời ban đầu của gốc mới là 1 khi không suy được từ đồ thị. |

Chuẩn hóa chuỗi Unicode NFC sau khi giải mã, giữ dấu tiếng Việt. MVP đề xuất đọc GEDCOM 5.5.1, UTF-8 có hoặc không BOM và ANSEL khi khai báo `HEAD.CHAR=ANSEL`. Kiểm UTF-8 nghiêm ngặt và giải mã dấu tổ hợp ANSEL, báo lỗi khi byte không hợp lệ hoặc bảng mã/phiên bản chưa hỗ trợ. Chấp nhận CRLF/LF, kiểm HEAD/TRLR và cấp bản ghi. Đề xuất giới hạn cấu hình ban đầu **5 MiB/tệp và 5.000 INDI/tệp**, cần đo trước khi chốt. Kiểm byte trong lúc nhận, số người trong lúc phân tích, trả lỗi vượt ngưỡng trước khi đối chiếu. Ảnh, tài liệu đính kèm, liên hệ, trích dẫn nguồn, DIV, loại con theo PEDI, lịch ngoài Gregory và nhãn tùy biến nằm ngoài MVP. Báo nhóm nhãn bị bỏ; không tải URL hay mở tệp được tham chiếu.

## Đối chiếu và xử lý trùng

Tái sử dụng cách chuẩn hóa và chấm điểm của [duplicates.service.js](../Backend/src/modules/genealogy/duplicates.service.js) cho cặp có ít nhất một INDI nhập. Đặt ID tạm riêng với ID DB, dùng tín hiệu tên, năm sinh/mất, giới tính và quan hệ khi có. Chỉ dùng đời khi có căn cứ. Trả lý do và mức tin cậy, không tự gộp. Rà soát bổ sung tên một từ và nhóm tên quá lớn vì bộ gom ứng viên hiện tại có thể loại chúng. Hồ sơ lưu trữ không làm đích gộp.

- **Bỏ qua** — không tạo hồ sơ và không ánh xạ INDI. Bỏ các liên kết tới INDI đó, hiện tác động (ví dụ hộ còn một phụ huynh) trước khi xác nhận. Liên kết của những người còn lại vẫn được kiểm.
- **Gộp** — ánh xạ INDI tới hồ sơ hoạt động đã chọn cùng họ, hoặc tới một INDI khác được tạo trong cùng lần nhập. Chỉ điền trường trống đã hiển thị trong bản xem trước. Cặp ngày và precision cập nhật cùng nhau, giữ dữ liệu hiện có khi xung đột, báo chênh lệch. Giữ nguyên tài khoản và lịch sử hồ sơ. Chặn đích là bản ghi bị bỏ, ánh xạ vòng hoặc gộp gây xung đột đồ thị.
- **Tạo mới** — cấp ID mới, kể cả khi có ứng viên nếu người quản lý xác nhận. Hồ sơ không có ứng viên mặc định tạo mới.
- Dùng lại hộ theo khóa dòng họ/cặp phụ huynh không phân biệt thứ tự và liên kết theo khóa `(family_id, person_id)`. Giữ vai trò và thuộc tính hiện có, báo xung đột thay vì đổi ngầm. Với nhiều FAM khác nhau cùng khóa, nhất là hộ chỉ có một phụ huynh, chỉ dùng lại khi xác định là cùng hộ. Trường hợp mơ hồ chặn cho tới khi xử lý.

## Quyền và an toàn

- Preview và commit cùng xác thực, chỉ nhận admin/manager. Dùng [managerClan.service.js](../Backend/src/modules/manager/managerClan.service.js) để suy dòng họ manager từ hồ sơ tài khoản, dự phòng là membership active đầu tiên. Từ chối dòng họ khác do client gửi. Admin phải chọn rõ `clan_id` đang tồn tại cho thao tác ghi. Member, kể cả có khóa sửa cây, không được nhập.
- Chỉ đọc ứng viên cùng họ. Kiểm phạm vi từng người, hộ và liên kết được thêm/dùng lại, kể cả ID đích bị sửa trong request. Khoanh cả tính lại đời và báo cáo vào một dòng họ. Tệp và tên tệp không quyết định quyền hoặc dòng họ đích.
- Preview chỉ đọc, dùng dữ liệu tạm ngắn hạn ngoài DB và tách theo tài khoản/dòng họ. Nếu tái dùng `loadClanRows`, tách phần đọc khỏi `ensureGenealogySchema()` vì phần khởi tạo có thể dùng DDL. Xóa dữ liệu tạm khi hết hạn hoặc hủy. Không ghi nội dung tệp trong log.
- Commit khóa dòng họ theo mẫu [relationCommand.service.js](../Backend/src/modules/genealogy/relationCommand.service.js), đọc và kiểm lại dữ liệu ảnh hưởng. Dựng đồ thị cuối và dùng quy tắc hiện có để chặn lỗi mới như tự làm cha/mẹ, vòng tổ tiên, vai trò vợ/chồng mâu thuẫn hoặc nhiều dòng chính. Cảnh báo cần xác nhận đi theo chính sách dòng họ và lưu vết trong cùng giao dịch. Ghi người, ID ánh xạ, hộ, liên kết, tính lại đời và kết quả chống nhập lặp trong một giao dịch. Lỗi ở bất kỳ bước nào đều rollback.

## API đề xuất

| API | Yêu cầu và phản hồi |
| --- | --- |
| `POST /api/manager/tree/import.gedcom/preview` | Multipart `file` và `clan_id` cho admin. Trả `preview_id`, hạn dùng, dòng họ đích, thống kê, danh sách chuẩn hóa/ứng viên có giới hạn phân trang, trạng thái từng mục và lỗi/cảnh báo có Xref hoặc số dòng. Gửi lại cùng endpoint bằng JSON với preview_id và các lựa chọn để nhận phiên bản preview mới cùng tác động đã tính lại trước khi bấm xác nhận. |
| `POST /api/manager/tree/import.gedcom/commit` | JSON `preview_id`, phiên bản bản xem trước đã duyệt, lựa chọn theo Xref, xác nhận cảnh báo và khóa chống gửi lặp. Kiểm ràng buộc tài khoản/dòng họ và nội dung đã duyệt. Cùng khóa và cùng nội dung trả lại báo cáo cũ kể cả lần trước mất phản hồi. Cùng khóa khác nội dung, preview lỗi thời/hết hạn hoặc đã nhập với yêu cầu khác trả 409. Báo cáo gồm số lượng từng kết quả và mã lý do theo bản ghi. |

Dùng 401/403 cho xác thực/quyền, 404 nếu không xác định được dòng họ đích, 413 khi vượt giới hạn và 422 khi nội dung hoặc lựa chọn ngăn việc nhập.

## Kiểm thử và chia việc

- **Backend 1** — parser và chuẩn hóa, hợp đồng preview và phân quyền. Test tệp do CAP2 xuất, UTF-8/BOM, ANSEL có dấu, byte lỗi, tên một từ/thiếu/quá dài, ngày nhuận/sai, ABT/BEF/AFT/BET, dòng nối, Xref lặp/thiếu/sai loại và hai giới hạn upload.
- **Backend 2** — đối chiếu trùng, áp lựa chọn lên đồ thị nháp rồi commit. Test ba lựa chọn trong cùng tệp, tên gần giống, gộp vào hồ sơ đã lưu trữ/ngoài họ bị từ chối, hộ trùng khóa, hộ một phụ huynh, CHIL lặp, vòng tổ tiên và nhiều dòng chính. Test preview không ghi DB, admin thiếu dòng họ, manager giả mạo dòng họ, member có khóa, thay quyền giữa hai bước, dữ liệu đổi sau preview, hai commit đồng thời, lỗi giữa giao dịch và gửi lại sau khi mất phản hồi.
- **Frontend 1** — từ trang cây quản lý, chọn dòng họ/tệp rồi hiển thị thống kê, lỗi theo bản ghi và ứng viên. Test tệp lỗi, tệp vượt ngưỡng và hiển thị chuỗi từ tệp dưới dạng văn bản.
- **Frontend 2** — chọn cách xử lý, xem tác động, xác nhận và hiển thị báo cáo. Test chưa xử lý hết mục trùng, preview lỗi thời, bấm xác nhận hai lần, thử lại sau mất kết nối, hủy và quay về cây sau thành công.

## Câu hỏi mở

1. MVP cần ANSEL ngay hay ưu tiên UTF-8 với hướng dẫn chuyển mã? Tệp thực tế lớn cỡ nào để chốt giới hạn byte và số người?
2. Có cần lưu lâu dài nguyên văn các ngày BEF/AFT/BET để tra cứu hay chỉ cần cảnh báo và báo cáo lần nhập?
3. Hộ mới mặc định chỉ quản lý thấy hay công khai trong dòng họ? Có giữ ánh xạ PLAC → quê quán cho tệp từ phần mềm khác?
4. Khi loại con hoặc dòng chính chưa rõ, có cần giao diện chọn ngay trong preview hay dùng quy trình sửa nguồn/loại liên kết cho MVP?
5. Có cho người quản lý chủ động chọn ghi đè từng trường khi gộp, hay giữ quy tắc chỉ điền chỗ trống?
