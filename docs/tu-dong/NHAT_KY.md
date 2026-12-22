# Nhật ký lượt chạy tự động

## Lượt 10/12/2026 21:05 (giờ máy)

### Cách chạy
- Máy không cho chạy lệnh từ xa: mã được ghép trong môi trường đám mây (bản `origin/main` 1c75790 + 225 file mới hơn chép từ máy),
  đã đối chiếu SHA từng file Backend/database/CLAUDE.md với `.git/index` của máy (khớp, chỉ khác CRLF).
- Bản gốc của mọi file bị ghi đè: `docs/tu-dong/goc/2026-12-10_2105/` (cùng đường dẫn tương đối). Hoàn tác = chép đè ngược lại,
  hoặc `git checkout -- <file>` (không có gì được commit; thay đổi nằm ở cây làm việc của `main` af27d34).
- Không commit, không push, không đụng .env/.git, không chạy với DB thật.

### Số đo nền (trước khi sửa)
Backend `npm test` 621/621; e2e chính 200/200 + hội thoại 21/21; accent 322/322; check-accent-strip và check-file-size xanh.

### Kế hoạch (ưu tiên "AI hỏi quan hệ" theo CLAUDE.md; lỗi trả lời sai trước, mở rộng câu hiểu được sau)
1. Nhãn chiều ngược của `describeKinship` lệch một đời (người hỏi bị gọi "chắt" của bà cô).
2. Hai người thông gia bị gọi "anh họ".
3. "X gọi tôi là chi?" bị đổi thành "là chị".
4. Lexicon: "mệ nội", "ôn nội", "chắt nội/ngoại", "chút", "chít", "tên chi".
5. "Bên ngoại của <người khác>"; "Vợ của bác Bình / của ông ấy …".
6. Frontend: lint/test/build nền, rà cây và xuất ảnh (nếu còn hạn mức).

Bỏ qua vì cần người quyết: R6, P1, giữ dâu rể ruột hay không ("em dâu của bố"), nội dung 32 mục phong tục, mọi việc cần DB thật/Render.

### Tiến độ

#### Việc 1 – XONG: nhãn chiều ngược lệch một đời ("chắt" của bà cô → "cháu")
- Nguyên nhân: `describeConsanguine` gọi con cháu bàng hệ theo độ sâu tính từ tổ tiên chung (`descendantTerm(dB)`, `below + 1`),
  nên cháu nội của em trai bị gọi "chắt". Sửa: hàm `collateralTerm(gap)` theo số đời chênh (≥ 2 đời mới là "chắt"), dùng ở ba chỗ
  (con cháu của anh chị em, của họ hàng, và dâu/rể của họ). Con cháu trực hệ (`descendant`) không đổi.
- File đổi: `Backend/src/modules/genealogy/core/kinshipNaming.js` (453 → 451 dòng), `Backend/tests/genealogy.core.test.js` (+5 assert),
  `Backend/scripts/chatbot-e2e/casesL15b.js` (2 câu đo đổi đáp án), `Backend/scripts/file-size-allowlist.json` (mốc 453 → 451).
- Hai câu đo cũ ghi theo lỗi nên đã sửa đáp án (không bớt câu, không hạ `--min`):
  "Cháu của ông Đinh Văn Hòa" nay gồm cả Đinh Văn Nam (cháu nội của em trai ông Hòa, gọi ông Hòa bằng ông);
  "chắt của Đinh Văn Hùng (1960)" nay trả "chưa có thông tin" (Đinh Văn An gọi ông Hùng bằng ông → cháu họ).
- Kiểm tra: npm test 621/621; e2e chính 200/200 + 21/21; accent 322/322; check-accent-strip, check-file-size xanh.
- Còn lệch: đường dự phòng `kinshipPathInterpreter.js` (chỉ dùng khi `describeKinship` trả null) vẫn gọi cháu của anh chị em
  ở đời +2 là "chắt họ". Để nguyên vì không có câu đo đi qua đường này; ghi vào VIEC_CHUA_LAM.
- Bản gốc: `docs/tu-dong/goc/2026-12-10_2105/Backend/...`. Tiếp: việc 2 (thông gia bị gọi "anh họ").

#### Việc 2 – XONG: người thân bên dâu/rể bị gọi "anh họ"; chuỗi ngược in "cha:" cho người mẹ
- Trần Văn Nam (chú) – Phạm Văn Cường (cậu) trước đây: "Cường là anh họ của Nam" (đường dự phòng theo chuỗi cạnh vì
  `describeKinship` trả null). Nay: "Phạm Văn Cường là em trai của chị dâu của Trần Văn Nam … Ngược lại, Trần Văn Nam là
  em trai của anh rể của Phạm Văn Cường. Đây là quan hệ qua hôn nhân …". Không đặt từ xưng hô mới, chỉ mô tả.
- File mới `Backend/src/modules/genealogy/core/kinshipInLaw.js` (100 dòng): `describeKinship` gọi bản cũ trước, null thì thử
  (a) người thân gần của dâu/rể "em trai của chị dâu", (b) qua vợ/chồng mình "em dâu họ của chồng", (c) vợ/chồng của (a)
  "vợ của em trai của con rể". `core/index.js` xuất bản này (kinshipNaming.js không dài thêm). Hai vòng quét cả cây
  (`findPeopleByKinshipTerm`, bên nội/ngoại) truyền `inLaw: false` để giữ tốc độ và hành vi cũ.
- Lỗi kèm theo: `relationshipEngine.reverseEdgeType` lấy giới tính sai người khi đảo cạnh con → in "→ cha: Đỗ Thị Hóa".
  Sửa dùng `fromPerson` (người cha/mẹ). `kinshipCheckHandler`: `in_law_relative` thuộc nhóm "qua hôn nhân".
- File đổi: core/index.js, core/kinshipInLaw.js (mới), chatbot/relationshipEngine.js (3 dòng, không dài thêm),
  chatbot/familySideHandler.js, chatbot/kinshipCheckHandler.js, tests/genealogy.kinshipInLaw.test.js (mới, 3 test),
  scripts/chatbot-e2e/casesL15a.js (+3 câu đo, gồm câu "A với B có họ hàng không" khi cả hai không phải người hỏi).
- Kiểm tra: npm test 624/624; e2e chính 200/200 + 21/21; accent 325/325; check-accent-strip, check-file-size xanh.
- Không ghi được `.github/` từ xa (thư mục được bảo vệ) → chưa nâng `--min 322` lên 325: xem `de-xuat/ci-nang-min-accent.md`.
- Phát hiện thêm: "Trần Văn Nam là gì của Phạm Văn Cường?" (hai họ tên, không có "tôi") trả **unknown / ngoài phạm vi**,
  trong khi "Quan hệ giữa A và B" và "A và B là gì của nhau" chạy đúng. Làm ở việc 3.

#### Việc 3 – XONG: "A là gì của B" với hai họ tên trả "ngoài phạm vi"
- `intents/kinship.js`: `parseCompareRelationship` nhận thêm mẫu "<họ tên> là gì của <họ tên>" (có dấu và không dấu),
  đi handler so hai người sẵn có (`compare_relationship`), trả lời theo góc nhìn người đứng sau: "A là … của B. Ngược lại …".
  Chặn vế không phải tên: "tôi/mình", có "của", bắt đầu bằng cách gọi ("bố tôi", "bà nội", "ba noi"), danh xưng + thứ bậc
  ("chú út", "bà Sáu"). Chỉ xét chữ đầu vì tên không dấu có âm trùng cách gọi ("ly thi mo": "mo" = mợ).
  Không dấu mà tên mơ hồ (tran van hung → Hưng/Hùng) thì hỏi lại như cũ.
- File đổi: `Backend/src/modules/chatbot/intents/kinship.js` (159 → 183 dòng), `Backend/tests/chatbot.namedOf.test.js` (mới),
  `Backend/scripts/chatbot-e2e/casesL15a.js` (+3 câu đo).
- Kiểm tra: npm test 626/626; e2e chính 200/200 + 21/21; accent 328/328; check-accent-strip, check-file-size xanh.
- Đề xuất CI cập nhật: `de-xuat/ci-nang-min-accent.md` (322 → 328).
- Còn mở (không sửa lượt này): "Bố tôi là gì của Trần Văn Hưng?" trả "cha bạn là Trần Văn Hùng…" (không trả lời câu hỏi);
  "Bà nội là gì của Trần Văn Nam?" vẫn unknown. Cần parser "<cách gọi của tôi> là gì của <tên>" – việc riêng.

#### Việc 4 – XONG: miền Trung "là chi", "mệ nội", "ôn nội"
- "X gọi tôi là chi?" trước đây thành "là chị?" (sửa sót dấu) → unknown. Nay: `text/lexicon/words.js` giữ "chi" sau "là/bằng/tên"
  (KEEP_PLAIN_PHRASES); `text/lexicon/typos.js` thêm luật đổi "là/bằng/tên chi" ở cuối câu hỏi (kèm "rứa/vậy/hả/ạ") thành "… gì".
  Chỉ khi chữ đứng trước có dấu: câu không dấu "la chi" còn có thể là "là chị" nên để nguyên. "chi trưởng", "chi nào" không đổi.
- `text/lexicon/kinship.js`: thêm "ôn nội/ôn ngoại", "mệ nội/mệ ngoại" (noPlain, như "ôn", "mệ").
- File đổi: words.js, typos.js, kinship.js (lexicon), `tests/chatbot.typingNormalizer.test.js` (+1 test),
  `scripts/chatbot-e2e/casesDialect.js` (+4 câu đo nhóm Phương ngữ).
- Kiểm tra: npm test 627/627; e2e chính 200/200 + 21/21; accent 332/332; check-accent-strip, check-file-size xanh.
- Ghi nhận lỗi có sẵn (không sửa): "Ông Hưng là chi trưởng không?" bị bỏ chữ "trưởng"; "thuộc chi nào" thành "chị nào".

#### Việc 3b – XONG: sửa lỗi của chính việc 3 ("Chú tôi là gì của X" bị coi là tên "tôi")
- `looksLikeName` bỏ danh xưng "Chú" rồi còn "tôi" nên lọt. Nay vế có "tôi/mình/tui/tớ" (hoặc "toi/minh" viết thường) thì không
  phải tên. "Minh" đầu câu vốn đã bị chuẩn hóa thành "Mình" từ trước (không đổi).
- File: `intents/kinship.js` (+4 dòng), `tests/chatbot.namedOf.test.js` (+2 assert). npm test 627/627, e2e 200/200 + 21/21, accent 332/332.

#### Kiểm tra Frontend nền (chưa sửa gì ở Frontend)
- Đã chép 169 file Frontend mới hơn bản nền, đối chiếu SHA với `.git/index` (khớp). `npm run lint`: 0 lỗi, 14 cảnh báo;
  `npm run build` OK; `check:css` xanh (1793 hex).
- `npm test`: 253/256. Ba test `treeScene.snapshot` (random120/500/2000) lệch mã băm – lệch cả ở commit tạo ảnh chuẩn 3c347a6
  và cả với Node 24.24, không phụ thuộc múi giờ hay ngày hiện tại. Không tự cập nhật ảnh chuẩn (cần người xác nhận cách vẽ đúng):
  xin chạy `cd Frontend && node --test tests/treeScene.snapshot.test.js` trên máy; nếu máy cũng đỏ thì CI (Node 22) đang đỏ.

#### Việc 5 – XONG: "Bên nội/ngoại của <họ tên>"
- `intents/familySide.js`: vế "của …" nhận họ tên (không phải "tôi", không phải cách gọi như "bố tôi" – câu đó vẫn unknown như cũ).
  `familySideHandler.js`: người gốc là người có tên (qua `resolveNamedPerson` sẵn có, trùng tên thì hỏi lại), câu trả lời ghi
  "bên nội của Trần Văn Khôi (phía cha Trần Văn Nam) có 10 người: …". Đồ thị vẫn lọc theo quyền người xem: câu đo `accentHidden`
  xác nhận không lộ chồng cô Út (quan hệ nhạy cảm) khi hỏi bên nội của người khác.
- File đổi: intents/familySide.js, familySideHandler.js, tests/chatbot.intentsL15.test.js (+3 câu), scripts/chatbot-e2e/casesL15a.js (+2 câu đo).
- Kiểm tra: npm test 630/630; e2e chính 200/200 + 21/21; accent 334/334; check-accent-strip, check-file-size xanh.
  Đề xuất CI cập nhật 322 → 334 (`de-xuat/ci-nang-min-accent.md`).

#### Việc 6 – XONG: "Vợ của bác Bình sinh năm nào?" (danh xưng + tên một chữ)
- Trước: find_spouse với tên "Bình sinh năm nào" → "chưa tìm thấy thành viên". Nay `intents/relatedInfo.js` nhận người chủ
  "<danh xưng> <tên>" khi đứng sau một cách gọi (vợ/chồng/con trai… của): trả "Hoàng Thị Nga sinh ngày 06/06/1945".
  Không dấu mà tên mơ hồ ("chu nam": Nam/Năm) thì hỏi lại như cũ. "Vợ của ông ấy …" (đại từ) để nguyên cho bước thay đại từ.
- File đổi: intents/relatedInfo.js (+14 dòng), tests/chatbot.relatedInfo.test.js (+1 test), scripts/chatbot-e2e/casesL15a.js (+2 câu đo).
- Kiểm tra: npm test 631/631; e2e chính 200/200 + 21/21; accent 336/336; check-accent-strip, check-file-size xanh.

#### Việc 7 – XONG: "chút", "chít" (con cháu đời thứ 4, 5)
- `text/lexicon/kinship.js` thêm "chút", "chít" (noPlain: "chut" lẫn "một chút"); `kinshipEdges.js` thêm chuỗi 4 và 5 đời.
  "Chút của cụ Đinh Công Thành là ai?" → "Đinh Văn An"; trước đây unknown. Lời đệm "hỏi chút", "Cho mình hỏi chút, …" vẫn như cũ.
- Không làm "chắt nội/chắt ngoại": nhãn của describeKinship cho đời thứ 3 không tách nội/ngoại, cần thống nhất nghĩa (qua con trai
  ở bước đầu hay mọi bước) trước khi làm – ghi vào việc còn mở.
- File đổi: lexicon/kinship.js, lexicon/kinshipEdges.js, tests/chatbot.namedDescendants.test.js (+1 test), scripts/chatbot-e2e/casesL15b.js (+2 câu đo).
- Kiểm tra: npm test 632/632; e2e chính 200/200 + 21/21; accent 338/338; check-accent-strip, check-file-size xanh.

#### Việc 8 – XONG: "<cách gọi của tôi> là gì của <tên>" và ngược lại
- Trước: "Bố tôi là gì của Trần Văn Hưng?" trả "cha bạn là Trần Văn Hùng…" (không trả lời); "Bà nội là gì của X", "Trần Văn Nam là
  gì của bố tôi" → unknown. Nay `intents/kinship.js` nhận vế là cách gọi của người hỏi (mỗi từ một nghĩa, phần còn lại chỉ
  "tôi/mình"); tên giữ nguyên để `resolveNamedPerson` → `resolveKinshipReference` tra theo đồ thị (đường sẵn có), rồi so hai người.
  Cách gọi không kèm "tôi" thêm "tôi"/"toi". "ba toi …" không dấu hai nghĩa vẫn đi đường hỏi lại cũ.
- `core/kinshipInLaw.js`: thêm bước con của người thân bên dâu/rể ("con trai của em trai của anh rể") – chiều ngược của câu
  "Cậu là gì của Trần Văn Khôi" trước đây in "cháu họ".
- Quyền: câu đo `accentHidden` "Mai Văn Kín là gì của Trần Văn Nam?" → "chưa tìm thấy đường quan hệ" (không lộ quan hệ nhạy cảm).
- File đổi: intents/kinship.js, core/kinshipInLaw.js, tests/chatbot.namedOf.test.js, tests/genealogy.kinshipInLaw.test.js (+1 test),
  scripts/chatbot-e2e/casesL15a.js (+4 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 634/634; e2e chính 200/200 + 21/21; accent 342/342; check-accent-strip, check-file-size xanh.

#### Việc 9 – XONG: "Bên nội của bố tôi có những ai?"
- `intents/familySide.js`: vế "của …" nhận cả cách gọi của người hỏi (mỗi từ một nghĩa + "tôi/mình"), tra người qua
  `resolveNamedPerson` như việc 5. "ben noi cua ba toi" (ba = cha/bà) vẫn unknown như cũ.
- File đổi: intents/familySide.js, tests/chatbot.intentsL15.test.js (+1), scripts/chatbot-e2e/casesL15a.js (+1 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 635/635; e2e chính 200/200 + 21/21; accent 343/343; check-accent-strip, check-file-size xanh.

#### Việc 10 – XONG: "chi" (nhánh họ) bị sửa thành "chị", "chi trưởng" mất chữ "trưởng"
- `text/lexicon/words.js`: giữ "chi" trong "thuộc chi", "chi trưởng", "chi thứ". `typingNormalizer.js` (+1 dòng): câu có dấu mà còn
  "chi" không dấu thì không coi là "chị + thứ bậc". "Chi họ tôi là ai?" vẫn hiểu là "chị họ".
- File đổi: lexicon/words.js, typingNormalizer.js, tests/chatbot.typingNormalizer.test.js (+1 test), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 636/636; e2e chính 200/200 + 21/21; accent 343/343; check-accent-strip, check-file-size xanh.

#### Việc 11 – XONG: câu nối không dấu "con vo thi sao" sau câu có dấu
- Trước: sau "Đinh Văn Lâm sinh năm nào?", "con vo thi sao" ghép thành "vo của Đinh Văn Lâm sinh năm nào?" và trả lời "vợ của … là"
  (câu khác). Nay `conversationFlowService.rewriteBareKin` đổi cách gọi không dấu một nghĩa sang dạng có dấu khi câu trước có dấu
  (`plainTermToKey`, không bỏ dấu thêm): trả "Ngô Thị Hoa sinh ngày 14/02/1972". "ba" hai nghĩa giữ nguyên như cũ.
- File đổi: conversationFlowService.js (+3 dòng), scripts/chatbot-e2e/conversationAccent.js (+2 lượt; hội thoại 21 → 23).
  Đã thử bỏ bản sửa: lượt mới đỏ (22/23) → câu đo bắt đúng lỗi.
- Kiểm tra: npm test 636/636; e2e chính 200/200 + hội thoại 23/23; accent 343/343; check-accent-strip, check-file-size xanh.
  Có thể nâng `--min-conversation 20` lên 23 (ghi thêm vào `de-xuat/ci-nang-min-accent.md`).

#### Việc 12 – XONG: "ma toi" không dấu = mẹ
- `text/lexicon/typos.js`: "ma" không dấu, viết thường, ngay trước "toi/tui/minh" đổi thành "me" (má/mạ đều là mẹ; "ma" đứng một
  mình vẫn để nguyên vì trùng "mà"). "ma toi la ai" trước trả "chưa tìm thấy thông tin người này"; "em re cua ma toi la ai" trước unknown.
- File đổi: lexicon/typos.js, tests/chatbot.typingNormalizer.test.js (+1 test), scripts/chatbot-e2e/casesL15b.js (+1 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 637/637; e2e chính 200/200 + 23/23; accent 344/344; check-accent-strip, check-file-size xanh.

#### Việc 13 – XONG: "Giỗ đầu của ông nội là ngày nào?"
- Trước: rơi vào câu ngày giỗ với tên "đầu của ông nội" → "chưa tìm thấy thành viên". Nay ý định mới `first_anniversary`
  (parser `intents/firstAnniversary.js` đứng trước `parsePersonAnniversary`; handler `firstAnniversaryHandler.js` đăng ký ở
  `intentRegistry.js`, controller không dài thêm). Tính: ngày mất dương → âm, cộng một năm âm, đổi lại dương (lịch âm sẵn có
  của calendar.controller). Chỉ biết năm mất + ngày giỗ âm thì nói ngày âm và năm, không đoán ngày dương. Còn sống / chưa ghi
  ngày mất thì nói rõ. "Giỗ đầu là gì?" vẫn đi kho phong tục.
- File mới: intents/firstAnniversary.js (34 dòng), firstAnniversaryHandler.js (75 dòng), tests/chatbot.firstAnniversary.test.js.
  File đổi: intentParserService.js (+2), intentRegistry.js (+1), scripts/chatbot-e2e/casesL15b.js (+2 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 639/639; e2e chính 200/200 + 23/23; accent 346/346; check-accent-strip, check-file-size xanh.
- Chưa làm giỗ hết (đại tường): hai hay ba năm tùy vùng, cần người am hiểu quyết.

#### Việc 14 – XONG: "Lên kế hoạch giỗ ông tổ / cụ tổ"
- Trước: "giỗ ông tổ" → "Tôi chưa tìm thấy Ông tổ trong gia phả"; "giỗ cụ tổ" → hỏi lại giữa vợ chồng thủy tổ. Nay
  `intents/planEvent.js` coi "cụ tổ, ông tổ, cụ/ông thủy tổ, ông bà tổ" là giỗ tổ của cả họ (như "giỗ thủy tổ" đã làm).
- File đổi: intents/planEvent.js (+1 dòng chú thích), tests/chatbot.planEvent.test.js (+2 assert), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 639/639; e2e chính 200/200 + 23/23; accent 346/346; check-accent-strip, check-file-size xanh.

#### Kiểm tra tổng (16:35 UTC)
- Chép lại 35 file đã đổi TỪ MÁY về một bản sạch (nền e1161dc + 35 file), so từng file với bản làm việc: khớp hết.
  Chạy đúng lệnh CI trên bản đó: npm test 639/639; `chatbot-e2e-check.js --min 199 --min-conversation 20` thoát 0 (200/200, 23/23);
  bộ accent với mọi `--min-group` của ci.yml thoát 0 (346/346, Quyền hạn 14/14); check-accent-strip, check-file-size xanh.
- Frontend không đổi ở lượt này.

#### Việc 15 – XONG: đường dự phòng `kinshipPathInterpreter.js` thống nhất với việc 1
- Thấp hơn 1–2 đời gọi "cháu họ" (đời +2 trước đây "chắt họ"), 3 đời mới "chắt họ"; dâu/rể tương tự. Chỉ chạy khi describeKinship
  trả null (sau việc 2 rất hiếm).
- File đổi: chatbot/kinshipPathInterpreter.js (+1 dòng chú thích), tests/chatbot.kinshipPathInterpreter.test.js (sửa 1 đáp án), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 639/639; e2e chính 200/200 + 23/23; accent 346/346; check-accent-strip, check-file-size xanh.

#### Việc 16 – XONG: "A gọi B là gì" (A không phải người hỏi) và "X là con của ai"
- Thử thêm 20 câu tự nhiên trên dòng họ dinh, tìm ra hai lỗi rõ:
  - "Đinh Văn Phúc gọi Đinh Văn Bình là gì?" trả lời như "tôi gọi Đinh Văn Bình" ("ông chú của bạn") – sai người. Nay
    `parseCallTermQuestion` xét người gọi đứng trước "gọi": không phải "tôi" thì so hai người theo góc nhìn người gọi
    ("Đinh Văn Bình là cha nuôi của Đinh Văn Phúc"); người gọi là cách gọi ("Bố tôi gọi …") cũng được.
  - "Đinh Văn Nam là con của ai?" → unknown. Nay `intents/family.js` (CHILD_OF) → find_parents (cả cha lẫn mẹ); "Tôi là con của ai?" như "Bố mẹ tôi là ai".
- Các câu còn trượt và lỗi con nuôi (cha nuôi không được kể khi hỏi "cha của X") ghi vào VIEC_CHUA_LAM.
- File đổi: intents/kinship.js, intents/family.js (+8 dòng), tests/chatbot.namedOf.test.js (+2 test), scripts/chatbot-e2e/casesL15a.js (+2 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 641/641; e2e chính 200/200 + 23/23; accent 348/348; check-accent-strip, check-file-size xanh.

#### Việc 17 – XONG: "con cháu của X" và "X có bao nhiêu con cháu"
- Lỗi có sẵn: "Con cháu của Đinh Văn Bình là ai?" hiểu thành "con của cháu" → ra Đinh Văn Quyết, Đinh Thị Linh (không phải hậu duệ
  của ông Bình). Nay lexicon có cụm "con cháu"/"hậu duệ" khớp theo nhóm `descendant` (mọi hậu duệ trực hệ): ra Lâm, Phúc, Nam, An.
- "Cụ Thành có bao nhiêu con cháu?" (trước unknown) → descendant_count (`intents/stats.js`); "Ông Bình có mấy người con cháu?"
  trước bị parser đếm con lấy mất (chỉ kể con) → nay `intents/family.js` nhường câu có "con cháu/hậu duệ".
- File đổi: lexicon/kinship.js, intents/stats.js, intents/family.js, tests/chatbot.namedDescendants.test.js (+1 test),
  scripts/chatbot-e2e/casesL15b.js (+2 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 642/642; e2e chính 200/200 + 23/23; accent 350/350; check-accent-strip, check-file-size xanh.

#### Việc 18 – XONG: "Ai trong họ tên Linh?"
- Trước: "ngoài phạm vi gia phả". Nay `intents/person.js` (WHO_NAMED) nhận "ai/những ai/người nào (trong họ) (có) tên X" → person_exists
  như "Có ai tên Hùng không?" (trả cùng nội dung, nhiều người trùng tên thì liệt kê). "Ai tên gì?" không nhận.
- File đổi: intents/person.js (+9 dòng), tests/chatbot.namedOf.test.js (+1 test), scripts/chatbot-e2e/casesL15b.js (+1 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 643/643; e2e chính 200/200 + 23/23; accent 351/351; check-accent-strip, check-file-size xanh.

### Bàn giao cuối lượt (17:40 UTC ngày 10/12, tức 00:40 ngày 11/12 giờ VN)
- **Kiểm tra cuối trên đúng bản ở máy** (nền e1161dc + 40 file chép lại từ máy, so khớp từng file): npm test 643/643;
  `chatbot-e2e-check.js --min 199 --min-conversation 20` thoát 0 (200/200, hội thoại 23/23); bộ accent với mọi `--min-group`
  của ci.yml thoát 0 (351/351); check-accent-strip, check-file-size xanh. Frontend không đổi.
- **Số đo trước → sau:** Backend 621 → 643 test; accent 322 → 351 câu; hội thoại 21 → 23 lượt.
- **Không commit, không push.** Mọi thay đổi nằm ở cây làm việc của `main` trên máy (`git status` sẽ thấy 37 file sửa + 5 file mới).
  Hoàn tác một file: chép bản ở `docs/tu-dong/goc/2026-12-10_2105/<đường dẫn>` đè lại, hoặc `git checkout -- <file>`;
  file mới (kinshipInLaw.js, firstAnniversary.js, firstAnniversaryHandler.js và 3 test) thì xóa tay.
  Gợi ý chia commit theo "Việc 1…18" ở trên (mỗi việc đã liệt kê đủ file).
- **Cần người dùng:** (1) nâng ngưỡng CI: `de-xuat/ci-nang-min-accent.md`; (2) chạy `cd Frontend && node --test tests/treeScene.snapshot.test.js`
  trên máy – trong môi trường đám mây 3 mẫu random lệch mã băm kể cả ở commit tạo ảnh chuẩn; (3) các câu cần quyết ghi trong
  VIEC_CHUA_LAM mục "Lượt tự động 10/12/2026 (tối)" (cha nuôi khi hỏi "cha của X", chắt nội/ngoại, giỗ hết, nhãn bên dâu/rể).
- **Lượt sau có thể làm:** "Ông Hòa có bao nhiêu cháu?", "Bố tôi có mấy anh chị em?" (câu đếm theo cách gọi), "Cô tôi lấy chồng chưa?",
  "Ông nội và bà nội tôi là ai?"; Frontend còn 14 cảnh báo ESLint (FamilyTreeEditor) – cần thử trên trình duyệt có DB nên chưa làm.

### Làm tiếp (người dùng hỏi vì sao dừng giữa chừng)
Lượt trước dừng lúc 16:05 UTC dù còn gần 3 giờ hạn mức và còn việc an toàn – lỗi của tôi (tự dừng vì lo độ dài phiên, không phải
vì hết việc). Ghi chú "17:40 UTC" ở mục bàn giao trên là ước sai giờ; giờ thật lúc đó khoảng 16:05 UTC. Làm tiếp từ đây.

#### Việc 19 – XONG: bốn câu còn trượt
- "Cô tôi lấy chồng chưa?", "Đinh Văn Lâm có vợ chưa?" → find_spouse (`intents/family.js`, HAS_SPOUSE); trước trả lời "cô bạn là …".
- "Ông nội và bà nội tôi là ai?", "Bố và mẹ tôi tên gì?" → gộp thành "ông bà nội tôi", "bố mẹ tôi" (`lexicon/typos.js`, chỉ khi cùng bên
  và đứng trước "tôi/của"); trước trả "chưa tìm thấy thông tin người này".
- "Ông Hòa có bao nhiêu cháu?", "Bố tôi có mấy anh chị em?", "Đinh Văn Bình có mấy cháu nội?" → đổi thành "<cách gọi> của X gồm
  những ai" (`lexicon/typos.js`, cả câu, câu có dấu; người hỏi là "tôi" thì giữ nguyên cho parser xưng hô). Trước unknown.
- File đổi: intents/family.js, lexicon/typos.js, tests/chatbot.typingNormalizer.test.js (+1), tests/chatbot.namedOf.test.js (+1),
  scripts/chatbot-e2e/casesL15b.js (+4 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 645/645; e2e chính 200/200 + 23/23; accent 355/355; check-accent-strip, check-file-size xanh.

#### Việc 20 – XONG: "Đời thứ 4 có những ai?", "Con trai trưởng / con gái út của X"
- Thử 20 câu tự nhiên nữa. "Đời thứ 4 có những ai?" trước trả "chưa tìm thấy thành viên khớp với 'Đời thứ 4 có những ai'". Nay ý định
  mới `generation_members` (`intents/generationMembers.js`, `generationMembersHandler.js`, đăng ký ở intentRegistry): liệt kê theo năm sinh,
  tối đa 30 tên, đọc đồ thị đã lọc theo quyền (không trả liên hệ). `tests/chatbot.eval.test.js` mong ý định cũ cho câu này → sửa thành
  ý định mới (câu trả lời cũ sai; không bớt câu đo).
- "Con trai trưởng của ông Hòa là ai?" trước unknown; nay `intents/family.js` nhận giới tính + thứ bậc. Câu trả lời
  (`chatbotController.js`, sửa đúng 1 dòng, không dài thêm) ghi "con gái út của …" thay vì "con út của …" khi có lọc giới tính
  (trước khi sửa dòng này, "Con gái út của ông Hòa" sẽ nói sai "con út của Đinh Văn Hòa là Đinh Thị Hạnh").
- File mới: intents/generationMembers.js, generationMembersHandler.js, tests/chatbot.generationMembers.test.js.
  File đổi: intentParserService.js, intentRegistry.js, intents/family.js, chatbotController.js (1 dòng), tests/chatbot.eval.test.js,
  tests/chatbot.namedOf.test.js, scripts/chatbot-e2e/casesL15b.js (+2 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 648/648; e2e chính 200/200 + 23/23; accent 357/357; check-accent-strip, check-file-size xanh.

#### Việc 21 – XONG: "A và B có phải anh em ruột/họ không?"
- Trước unknown. `intents/kinship.js` (PAIR) nhận thêm đuôi "có phải (là) anh em/chị em/anh chị em (ruột/họ) không" → so hai người;
  câu trả lời nêu đúng quan hệ ("Đinh Văn Phúc là em nuôi của Đinh Văn Lâm").
- File đổi: intents/kinship.js (+1 dòng), tests/chatbot.namedOf.test.js (+1), scripts/chatbot-e2e/casesL15b.js (+1 câu đo), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 649/649; e2e chính 200/200 + 23/23; accent 358/358; check-accent-strip, check-file-size xanh.

#### Việc 22 – XONG: "X là con thứ mấy?", "Bố tôi là con trưởng phải không?"
- Hai bước, nên tách hai commit khi gộp (quy ước "di chuyển file và đổi hành vi không chung một commit"):
  (a) chỉ di chuyển: `orderedChildrenOf` từ chatbotController.js sang file mới `childOrder.js` (nguyên văn; controller 2525 → 2507 dòng,
  mốc trong file-size-allowlist.json hạ theo); (b) hành vi mới: ý định `child_order` (`intents/childOrder.js`, `childOrderHandler.js`,
  đăng ký ở intentRegistry): vị trí trong số con của cha (không có cha thì mẹ/cha nuôi), ghi rõ con cả/út/một; câu "phải không" trả "Đúng/Không".
- File mới: childOrder.js, intents/childOrder.js, childOrderHandler.js, tests/chatbot.childOrder.test.js.
  File đổi: chatbotController.js, scripts/file-size-allowlist.json, intentParserService.js, intentRegistry.js, scripts/chatbot-e2e/casesL15b.js (+2), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 651/651; e2e chính 200/200 + 23/23; accent 360/360; check-accent-strip, check-file-size xanh.

#### Việc 23 – XONG: "Vợ chú Nam là ai?" (không có "của"), "Ông Hưng có mấy con dâu?"
- Thử 20 câu trên dòng họ Trần. "Vợ chú Nam là ai?", "Chồng cô Út là ai?" trước "chưa tìm thấy thông tin người này"; "Vợ Trần Văn Nam
  là ai?" trước trả thông tin ông Nam. Nay `intents/family.js` (SPOUSE_BARE) → find_spouse; "vợ tôi" và "vợ chồng ông X" giữ như cũ.
- "Ông Hưng có mấy con dâu?" trước kể các con; nay luật đếm ở `lexicon/typos.js` nhận cả con dâu/con rể.
- Còn trượt ghi vào VIEC_CHUA_LAM (cháu gái của X, "lớn tuổi nhất bên ngoại", "vợ chồng ông X").
- File đổi: intents/family.js, lexicon/typos.js, tests/chatbot.namedOf.test.js (+1), scripts/chatbot-e2e/casesL15a.js (+2), docs/VIEC_CHUA_LAM.md.
- Kiểm tra: npm test 652/652; e2e chính 200/200 + 23/23; accent 362/362; check-accent-strip, check-file-size xanh.

## Lượt 11/12/2026 02:15 (giờ VN; 19:15 UTC ngày 10/12)

### Nền
- Máy vẫn không cho chạy lệnh: ghép `origin/main` 1c75790 + các file mới hơn chép từ máy vào môi trường đám mây.
  Số đo nền khớp lượt trước: npm test 652/652; e2e chính 200/200 + hội thoại 23/23; accent 362/362; check-accent-strip, check-file-size xanh.
- Bản gốc của file bị ghi đè lượt này: `docs/tu-dong/goc/2026-12-11_0215/`. Không commit, không push.

### Kế hoạch
1. "Cháu gái/cháu trai của <tên> là ai?" (đang unknown).
2. "Ai lớn tuổi nhất bên ngoại/bên nội?" bỏ qua "bên …" → trả sai.
3. "Vợ chồng ông X là ai?" chưa hiểu.
4. Thử thêm câu tự nhiên, ưu tiên sửa câu trả lời SAI.
5. Frontend: xuất ảnh cây (hàm thuần, kiểm bằng test và Chromium) – theo CLAUDE.md "giao diện trước".
Bỏ qua (cần người quyết): cha nuôi khi hỏi "cha của X", chắt nội/ngoại, giỗ hết, "thuộc chi nào", nâng ngưỡng CI (`.github/` không ghi được).

### Tiến độ

#### Việc 24 – XONG: hỏi tuổi người tên "Nam" bị trả tổng số thành viên; cách gọi không kèm "tôi"
- "Chú Nam bao nhiêu tuổi?", "Trần Văn Nam bao nhiêu tuổi?" trả "Gia phả hiện có 18 thành viên" (chữ "Nam" bị coi là giới tính).
  Nay `intents/stats.js` nhường câu hỏi tuổi cho nhánh thông tin người.
- "Ông nội sinh năm nào?", "Mẹ sinh năm nào?", "Con của ông nội là ai?", "Bố có mấy con?" báo "chưa tìm thấy". Nay cách gọi đứng một
  mình (không còn chữ nào khác) là của người hỏi (`kinshipReferenceService.js`, 1 dòng); "bà Hoa", "cô Út" vẫn tìm theo tên.
- "Sinh nhật chú Nam", "sinh tháng mấy", "mất lúc mấy tuổi" nay hiểu (`intents/person.js`, `personFields.js`).
- File đổi: intents/stats.js, intents/person.js, intents/personFields.js, kinshipReferenceService.js, tests/chatbot.ageQuestions.test.js (mới),
  scripts/chatbot-e2e/casesL15b.js (+6 câu đo).
- Kiểm tra: npm test 655/655; e2e chính 200/200 + 23/23; accent 368/368; check-accent-strip, check-file-size xanh.

#### Việc 25 – XONG: ngày tháng đọc từ DB thật (kiểu Date) bị xử lý như chuỗi
- mysql2 trả cột DATE là đối tượng Date (không bật `dateStrings`), còn bộ đo dùng chuỗi nên không lộ. Trên DB thật:
  "Đời thứ N có những ai" mất năm sinh và xếp sai (lỗi của việc 20); "bên nội/ngoại", con cả/út khi không có `sort_order`,
  danh sách người cùng cách gọi xếp theo TÊN THỨ trong tuần; một câu mô tả người in "sinh năm Sat ".
- Cây của thành viên: ngày cưới/ngày kết thúc trả về dạng "Sat Apr 04" (Frontend dùng để xếp thứ tự vợ).
- `fmtSqlDate` (manager và member) dùng `toISOString()`: máy chạy giờ Việt Nam trả ngày LÙI MỘT NGÀY (máy chủ giờ UTC không bị).
- File đổi: chatbot/chatbotFormat.js (+isoDate), childOrder.js, familySideHandler.js, generationMembersHandler.js,
  relationshipEngine.js, dataIntentHandlers.js (không dài thêm), manager/common.service.js, member/memberAccount.helpers.js,
  member/memberTree.service.js, member/memberDashboard.controller.js, tests/chatbot.dateObjects.test.js (mới),
  tests/shared.sqlDate.test.js (mới).
- Đã thấy test mới đỏ trước khi sửa. Kiểm tra: npm test 660/660; e2e chính 200/200 + 23/23; accent 368/368; hai kiểm tra tĩnh xanh.
- Nên kiểm trên máy: nếu DB local từng lưu lại hồ sơ khi máy chạy giờ +7, ngày sinh có thể đã bị lùi một ngày.

#### Việc 26 – XONG: "lớn tuổi nhất bên ngoại/đời thứ 3", "đời thứ 3 có mấy nam" trả lời cho cả họ
- Trước: phạm vi bị bỏ qua ("lớn tuổi nhất bên ngoại" → bà NỘI); "bao nhiêu phụ nữ" → tổng số thành viên; "đàn ông" → unknown.
- Nay ý định `scoped_stats` (`intents/scopedStats.js`, `scopedStatsHandler.js`, đăng ký ở intentRegistry), đọc đồ thị đã lọc quyền;
  "bên nội/ngoại" dùng đúng danh sách của `familySideHandler` (không tính anh chị em ruột, cha mẹ của người hỏi).
- File: hai file mới, familySideHandler.js (xuất thêm 2 hàm), intentRegistry.js, intentParserService.js,
  tests/chatbot.scopedStats.test.js (mới), scripts/chatbot-e2e/casesL15b.js (+4).
- Kiểm tra: npm test 662/662; e2e chính 200/200 + 23/23; accent 372/372; hai kiểm tra tĩnh xanh.

### Việc 27 — Người thân của một người được gọi tên (xong)

- Câu trước đây không trả lời được, nay đúng: "Tôi gọi vợ của chú Nam là gì?", "Con gái của bác Hùng gọi tôi là gì?", "Vợ của ông Hưng là gì của tôi?", "Bố của Khôi tôi gọi là gì?", "Anh trai / em gái của chú Nam là ai?", "Bố của thím Hóa là ai".
- Đổi: `Backend/src/modules/chatbot/kinOfName.js` (mới), `kinshipReferenceService.js` (gọi kinOfName), `intents/calledBy.js` (người được gọi đứng trước "tôi gọi là gì"), `relationshipParsing.js` + `text/relationshipParser.js` ("chú Nam" = người tên Nam; "chú út", "bà nội" vẫn là cách gọi), `intents/shared.js` (thêm danh xưng mợ, thím, dượng), `scripts/chatbot-e2e/casesL15b.js` (+4), `tests/chatbot.kinOfName.test.js` (mới).
- Quyết định: câu "con / vợ / chồng / cha / mẹ của <danh xưng + tên>" giữ ý định cũ vì trả lời đủ hơn (hôn nhân đã kết thúc, con nuôi).
- Kiểm tra: npm test 664/664; e2e 200/200 + hội thoại 23/23; accent 376/376; check bỏ dấu và cỡ file xanh.
- Còn: câu không dấu "toi goi vo cua chu nam la gi" chưa hiểu; người thân chưa có trong gia phả ("Con của Khôi gọi tôi là gì?") vẫn báo "chưa tìm thấy thành viên khớp".

### Việc 28 — "X là vợ/chồng của ai", "vợ chồng X" (xong)

- Nay trả lời được: "Lý Thị Mơ là vợ ai?", "Trần Văn Nam là chồng của ai?", "Mợ tôi là vợ của ai?", "Vợ chồng chú Nam có mấy con?", "Vợ chồng ông Hưng là ai?" (thông tin ông Hưng kèm vợ).
- Đổi: `intents/family.js` (+SPOUSE_OF_WHOM), `intents/shared.js` ("vợ chồng X" thêm tên X vào danh sách tìm), `casesL15b.js` (+3), `tests/chatbot.spouseOfWhom.test.js` (mới).
- Quyết định: đã thử thêm luật "vợ chồng X là ai" → tìm vợ, nhưng trái với test cũ trong `chatbot.namedOf.test.js` nên bỏ luật đó, không sửa test.
- Kiểm tra: npm test 666/666; e2e 200/200 + 23/23; accent 379/379; check bỏ dấu và cỡ file xanh.
- Lưu ý: "con của vợ chồng X" liệt kê mọi con của X (kể cả con với vợ/chồng khác nếu có).

### Việc 29 — So tuổi hai người, "là anh hay em của" (xong)

- Ý định mới `age_compare`: "Tôi hơn Khôi mấy tuổi?", "Ông nội và bà nội ai già hơn?", "Ai lớn hơn, bố tôi hay chú Nam?", "Bố và mẹ tôi ai lớn tuổi hơn?". Trả tên, năm sinh, chênh lệch theo năm sinh; thiếu ngày sinh thì nói rõ.
- "Chú Nam là anh hay em của bố tôi?", "Dì tôi là chị hay em của mẹ?" trả lời theo quan hệ trong gia phả (không theo tuổi).
- Đổi: `intents/ageCompare.js`, `ageCompareHandler.js`, `tests/chatbot.ageCompare.test.js` (mới); `intentRegistry.js`, `intentParserService.js`, `casesL15b.js` (+4).
- Kiểm tra: npm test 668/668; e2e 200/200 + 23/23; accent 383/383; check bỏ dấu và cỡ file xanh.
- Phát hiện: bước chuẩn hóa chính tả đổi "già" thành "gia" và "bố và mẹ" thành "bố mẹ" trước khi tới parser (parser mới đã tính tới).

### Việc 30 — "Cháu gái / cháu trai của <tên>" (xong)

- Trước đây báo "chưa nắm được". Nay lọc cháu theo giới tính, gồm cả "cháu nội trai", "cháu ngoại gái", câu không dấu, trùng tên thì hỏi lại rồi trả lời.
- Đổi: `intents/namedDescendants.js`, `namedDescendantsHandler.js`, `tests/chatbot.namedDescendants.test.js` (+1), `casesL15b.js` (+4, có 1 hội thoại hỏi lại).
- Kiểm tra: npm test 669/669; e2e 200/200 + 23/23; accent 387/387; check bỏ dấu và cỡ file xanh.
- Còn: "Cháu gái của tôi là ai?" (của chính người hỏi) chưa hỗ trợ.

### Việc 31 — Xuất ảnh cây: tên dòng họ dài bị cắt, ký tự lạ làm hỏng ảnh (xong)

- Lỗi 1 (đã tái hiện trên Chromium): cây nhỏ + tên dòng họ dài thì tiêu đề tràn ra ngoài ảnh (cắt 61px mỗi bên). Nay khung tự nới đều hai bên; cây rộng không đổi.
- Lỗi 2 (đã tái hiện): một ký tự điều khiển trong tên (dán nhầm) làm xuất PNG thất bại hoàn toàn ("svg image load failed"). Nay ký tự không hợp lệ bị bỏ khi dựng SVG.
- Đổi: `Frontend/src/features/tree/utils/tree-editor/treeExportMath.js`, `treeExportSvg.js`, `Frontend/tests/treeExport.test.js` (+1).
- Kiểm tra: treeExport.test 7/7; eslint thư mục tree-editor sạch; đóng gói bằng esbuild và chạy trên Chromium: trước lỗi, sau đúng (đã xem ảnh). Chưa chạy `npm run build` toàn bộ Frontend trên đúng mã trong máy (môi trường đám mây chỉ chép các file xuất ảnh) — nên chạy `npm run build` trước khi commit.

### Bàn giao (cập nhật sau việc 31)

- Mọi thay đổi nằm ở cây làm việc trên máy, **chưa commit, chưa push**. Hoàn tác: chép lại từ `docs/tu-dong/goc/2026-12-11_0215/`
  (file mới tạo thì không có bản gốc, xem danh sách ở từng việc).
- Số đo cuối: Backend 669/669; e2e 200/200 + hội thoại 23/23; accent 387/387; check bỏ dấu, cỡ file xanh.
- Cần người dùng: (1) kiểm tra ngày sinh trong DB có bị lùi một ngày không (việc 25); (2) chạy lint/build/test Frontend trước khi commit;
  (3) quyết nâng ngưỡng CI. Danh sách việc còn mở: mục đầu `docs/VIEC_CHUA_LAM.md`.

### Việc 32 — Tìm theo năm/tháng sinh, "con của X ai lớn nhất" (xong)

- Nay trả lời được: "Ai sinh năm 1963?", "Trong họ những ai sinh tháng 9?", "Con của chú Nam ai lớn nhất?", "Con của ông Hưng, ai nhỏ tuổi nhất?" (trước bị hiểu là hỏi tuổi của "Hưng ai nhỏ tuổi nhất").
- Đổi: `intents/scopedStats.js`, `scopedStatsHandler.js`, `intents/family.js`, `intents/relatedInfo.js`, `casesL15b.js` (+3), `tests/chatbot.scopedStats.test.js` (+1).
- Kiểm tra cuối: npm test 670/670; e2e 200/200 + 23/23; accent 390/390; check bỏ dấu và cỡ file xanh. (Số này thay cho số ở mục "Bàn giao" phía trên; ngưỡng CI đề xuất là 390.)

### Việc 33 — "Cháu gái / cháu trai của tôi" (xong)

- "Cháu gái của tôi là ai?", "Cháu trai tôi tên gì?" nay trả lời theo gia phả (cháu của chính người hỏi, lọc giới tính).
- Đổi: `intents/namedDescendants.js`, `namedDescendantsHandler.js`, `tests/chatbot.namedDescendants.test.js`, `casesL15b.js` (+1).
- Kiểm tra: npm test 670/670; e2e 200/200 + 23/23; accent 391/391; check bỏ dấu và cỡ file xanh. Ngưỡng CI đề xuất: 391.
- Thấy thêm (lỗi có từ trước, chưa sửa): "Cháu gái của bà Hoa lấy chồng chưa?" bị hiểu là tìm người tên "gái của bà Hoa".

### Kết thúc lượt

- Đã làm việc 24–33. Chưa commit, chưa push. Xem mục đầu `docs/VIEC_CHUA_LAM.md` cho việc còn mở và việc cần bạn quyết.

## Lượt 11/12/2026 07:15 (giờ VN; 00:15 UTC)

### Nền
- Máy vẫn không cho chạy lệnh: ghép `origin/main` 1c75790 + 434 file chép từ máy (đối chiếu SHA với `.git/index`: chỉ lệch đúng
  các file lượt trước đã sửa chưa commit).
- Số đo nền: Backend 670/670; e2e 200/200 + hội thoại 23/23; accent 391/391; Frontend lint 0 lỗi 14 cảnh báo, check:css xanh,
  build đạt, test 254/257 (3 ảnh chuẩn `treeScene.snapshot` random120/500/2000 đỏ từ trước; thử TZ và locale vi-VN vẫn đỏ).
- GitHub API không được cấp cho phiên chạy này (repo DVQuyet/CAP2) nên không xem được CI trên GitHub đang xanh hay đỏ.
- Bản gốc lượt này: `docs/tu-dong/goc/2026-12-11_0730/`. Không commit, không push.

### Kế hoạch
Theo CLAUDE.md "giao diện trước": soi trình chỉnh sửa cây bằng Chromium (390 và 1280), xuất ảnh với dữ liệu khó
(tên dài, cây lớn, chiều dọc, chế độ tổng quan), sau đó câu AI còn trượt.

### Việc 34 — Font biểu tượng chậm/mất làm thanh công cụ thành chữ chồng lên nhau (xong)
- Tái hiện: chặn fonts.gstatic.com thì nút hiện "person_add", "my_location"… đè lên chữ.
- Sửa: `Frontend/src/index.css` giữ mỗi biểu tượng đúng một ô 1em (:where, trong @supports); `Frontend/index.html` font biểu tượng
  dùng `display=block` thay `swap`.
- Kiểm tra: ảnh trước/sau khi có font giống nhau (trừ cây được canh đúng giữa khung ngay từ đầu); mất font thì không còn chồng chữ;
  lint, check:css, build đạt; test 254/257 như nền.

### Việc 35 — Ảnh xuất cây có ảnh đại diện thật (kế hoạch tổng thể A4) — XONG
- Trước đó: thẻ trên màn hình có ảnh, ảnh xuất ra chỉ có chữ cái đầu.
- Làm: file mới `features/tree/utils/tree-editor/treeExportAvatars.js` (tải ảnh, cắt vuông, thu nhỏ 192px, hoặc 96px khi hơn 300 ảnh, nhúng vào SVG). Người đã mất ảnh xám như trên màn hình. Tối đa 800 ảnh, 8 giây/ảnh, 30 giây tổng. Ảnh nào lỗi thì giữ chữ cái đầu và báo số ảnh thiếu. Thêm ô "Kèm ảnh đại diện" (mặc định bật; chế độ Tổng quan không dùng ảnh).
- File sửa: `treeExport.js`, `treeExportConfig.js`, `treeExportRaster.js`, `treeExportSvg.js`, `TreeExportDialog.jsx`, `FamilyTreeEditor.jsx` (sửa 1 dòng, không dài thêm), `vi.json`, `en.json`, `tests/treeExport.test.js` (+4 test). Bản gốc ở `docs/tu-dong/goc/2026-12-11_0730/`.
- Kiểm tra: lint 0 lỗi/14 cảnh báo; test 258/261 (3 lỗi ảnh chụp treeScene có từ trước); build, check:css xanh. Xuất thật PNG và SVG trong Chromium: ảnh đúng thẻ, người đã mất ảnh xám, ảnh 404 và nguồn không kết nối được rơi về chữ cái đầu.
- Cần bạn thử tay: (1) xuất trên bản chạy thật với ảnh tải lên máy chủ (ảnh từ máy chủ khác nguồn cần CORS; nếu thấy báo "không tải được" là do vậy); (2) xuất PNG trên iPhone/Safari.
- Lưu ý: file xuất ra chứa ảnh mặt người; ai không muốn thì bỏ tick trước khi gửi.

### Việc 36 — Chữ cái đầu và tên quá dài trên thẻ — XONG
- Thấy khi xuất thử với tên khó: "Nguyễn Thị Hằng (Út)" hiện chữ cái đầu là "(" (cả trên màn hình lẫn ảnh xuất); tên viết liền rất dài tràn ra ngoài thẻ trong ảnh xuất.
- Sửa: `treeCardInfo.js` bỏ phần trong ngoặc khi lấy chữ cái đầu; `treeExportTheme.js` dùng chung hàm đó và cắt từ dài thành nhiều dòng. Thêm 2 test.
- Kiểm tra: lint 0 lỗi/14 cảnh báo; test 260/263 (3 lỗi treeScene có từ trước); build, check:css xanh; xuất thật thẻ ngang, thẻ dọc, tổng quan đều đúng.

### Việc 37 — Trợ lý trả lời "X tuổi con gì?" — XONG
- Trước đó các câu này bị đọc nhầm thành hỏi số tuổi, tên người dính chữ "tuổi con gì".
- Làm: ý định mới `zodiac` (`intents/zodiac.js`, `zodiacHandler.js`, đăng ký trong `intentParserService.js`, `intentRegistry.js`), test `tests/chatbot.zodiac.test.js`. Ngày sinh đủ thì đổi sang âm lịch (sinh trước Tết thuộc năm trước); chỉ ghi năm thì nêu cả hai khả năng; chưa ghi ngày thì nói chưa tính được.
- Kiểm tra: npm test 675/675; e2e 200/200, hội thoại 23/23; accent 391/391; check-accent-strip và cỡ file xanh; hỏi thử qua cả luồng trên gia phả giả đúng.
- Chưa làm: "Ai tuổi Thìn trong họ?" (liệt kê theo con giáp).

### Việc 38 — "Nhà X có mấy người?" trả sai số của cả dòng họ — XONG
- Lỗi: "Nhà chú Nam có mấy người?", "Gia đình tôi có mấy người?" trả "Gia phả hiện có 22 thành viên"; "Gia đình chú Nam gồm những ai?" không hiểu; "Nhà chú Nam có mấy người con?" đi tìm người tên "Nhà chú Nam".
- Sửa: ý định mới `household` (`intents/household.js`, `householdHandler.js`), đăng ký trong `intentParserService.js`, `intentRegistry.js`; test `tests/chatbot.household.test.js`.
- Cách hiểu đã chọn (bạn đổi nếu muốn): "gia đình X" = X + vợ/chồng (không tính đã ly hôn) + các con; X chưa có vợ con thì = cha mẹ + anh chị em. Câu trả lời ghi rõ đã tính những ai.
- Kiểm tra: npm test 679/679; e2e 200/200 + 23/23; accent 391/391; hai bộ kiểm tra phụ xanh.
- Còn lại: "Nhà ngoại tôi/Nhà vợ tôi có mấy người?" vẫn trả số cả dòng họ.

### Việc 39 — Hiểu "con trai đầu", "con gái lớn", "trưởng nam/trưởng nữ của X" — XONG
- Trước đó: không hiểu. Sửa `intents/family.js`; test `tests/chatbot.childRankWords.test.js`.
- Kiểm tra: npm test đạt hết; e2e 200/200 + 23/23; accent 391/391.

### Việc 40 — Hai nhóm câu trả lời sai — XONG
- "Có ai tên Hùng trong họ không?" trả "Không tìm thấy người tên Hùng Trong Họ" (thực ra có 2 người). Sửa `intents/person.js`.
- "Tôi cách cụ tổ mấy đời?", "Đời của tôi / cùng đời với chú Nam có bao nhiêu người?" trả "Gia phả hiện có 5 đời". Sửa `intents/stats.js`.
- Test `tests/chatbot.scopeNames.test.js`; npm test 683/683; e2e 200/200 + 23/23; accent 391/391.

### Việc 41 — "Tên vợ chú Nam", "Ai sinh ra bố tôi?" — XONG
- Trước đó không hiểu. Sửa `intents/family.js`; test `tests/chatbot.parentWords.test.js`.
- Kiểm tra: npm test 685/685; e2e 200/200 + 23/23; accent 391/391.
- (Giữa chừng máy mất kết nối; ghi vào máy sau khi người dùng bảo làm tiếp.)

### Việc 42 — Liệt kê người theo tuổi — XONG
- Trước đó "Ai trên 80 tuổi?", "Ai tuổi Thìn?", "Năm nay ai tròn 70?", "Ai cùng tuổi với tôi?", "Ai lớn tuổi hơn ông Hưng?" đều trả "chưa tìm thấy người này".
- Làm: ý định mới `age_list` (`intents/ageList.js`, `ageListHandler.js`), đăng ký trong `intentParserService.js`, `intentRegistry.js`; test `tests/chatbot.ageList.test.js`. Chỉ tính người còn sống, nói rõ số người thiếu ngày sinh; con giáp theo năm âm lịch.
- Kiểm tra: npm test 689/689; e2e 200/200 + 23/23; accent 391/391; hai bộ kiểm tra phụ xanh.

## Lượt 11/12/2026 12:20 (giờ VN; 05:20 UTC)

### Nền
- Nhánh `origin/tu-dong-2026-12-11` (51a26a6) khớp `.git/index` trên máy (chỉ khác `.gitignore`) nên lấy làm bản làm việc trong
  môi trường đám mây, không phải ghép file. Số đo nền: Backend 689/689; e2e 200/200 + hội thoại 23/23; accent 391/391;
  Frontend lint 0 lỗi 14 cảnh báo, test 260/263 (3 `treeScene.snapshot` đỏ từ trước), build đạt.
- Bản gốc lượt này: `docs/tu-dong/goc/2026-12-11_1225/`. Không commit, không push.

### Kế hoạch (câu trả lời SAI trước, rồi câu chưa hiểu)
43. "ngày dương" bị sửa thành "ngày dượng".
44. Đếm sai phạm vi: "nhà vợ tôi", "chi của ông X", "người họ Lê", "tuổi trung bình" đều trả tổng số cả họ.
45. "X cưới năm nào / bố mẹ tôi cưới ngày nào".
46. "Đời tôi là đời thứ mấy", "Ai đời thứ nhất".
47. Hỏi âm lịch: "hôm nay ngày mấy âm", "X sinh ngày bao nhiêu âm lịch".
48. Danh sách: đã mất, còn sống theo đời, quê quán, con nuôi, thọ nhất, chưa có vợ/chồng.
49. "Con dâu/con rể/cháu nội của cụ Tổ", "X làm nghề gì", câu không dấu "toi goi vo cua chu nam".
50. Frontend: tìm nguyên nhân 3 test `treeScene.snapshot` đỏ.
Bỏ qua (cần người quyết): cha nuôi khi hỏi "cha của X", chắt nội/ngoại, giỗ hết, cháu đích tôn, nâng ngưỡng CI.

### Việc 43 — "ngày dương" bị sửa thành "ngày dượng" — XONG
- "Giỗ cụ Thành ngày dương…" báo không tìm thấy "Thành ngày dượng". Sửa `text/lexicon/words.js` (giữ "dương"), `intents/events.js`
  (đuôi "ngày dương/âm lịch" không thuộc tên người; "ông Dương" vẫn là tên). Test mới `tests/chatbot.solarWords.test.js`,
  file câu đo mới `scripts/chatbot-e2e/casesDaily.js` (nạp trong `casesAccent.js`).
- Kiểm tra: npm test 691/691; e2e 200/200 + 23/23; accent 392/392; hai kiểm tra tĩnh xanh.

### Việc 44 — Câu đếm có phạm vi trả tổng số cả họ — XONG
- Trước: "Nhà vợ tôi / Chi của ông Hòa / Có bao nhiêu người họ Lê / Tuổi trung bình" đều trả "Gia phả hiện có N thành viên".
- Sửa: nhà vợ/chồng = cha mẹ + anh chị em của vợ/chồng (`intents/household.js`, `householdHandler.js`); chi/nhánh của một người =
  con cháu (`intents/stats.js`); đếm theo họ, tuổi và tuổi thọ trung bình (`intents/scopedStats.js`, `scopedStatsHandler.js`).
  `tests/chatbot.household.test.js` bỏ câu "Nhà vợ tôi" khỏi danh sách "không phải household" (nay là household bên vợ).
### Việc 45 — "X cưới năm nào / bố mẹ tôi cưới ngày nào" — XONG
- Ý định mới `marriage_date` (`intents/marriageDate.js`, `marriageDateHandler.js`, đăng ký ở intentParserService/intentRegistry).
  Đọc `families.marriage_date` (kèm độ chính xác); chưa ghi thì nói rõ; ghi chú ly hôn/ly thân.
- Test mới `chatbot.countScope`, `chatbot.marriageDate`; +6 câu đo (casesDaily).
- Kiểm tra (chung 44–45): npm test 696/696; e2e 200/200 + 23/23; accent 398/398; hai kiểm tra tĩnh xanh. Đã ghi về máy.
- Tiếp: việc 46 (đời của tôi / đời thứ nhất), 47 (âm lịch).

### Việc 46 — Đời của một người, danh sách còn sống / đã mất — XONG
- Trước: "Đời tôi là đời thứ mấy?", "Ai đời thứ nhất?" báo không tìm thấy thành viên tên là cả câu; "Ai còn sống ở đời 2",
  "Những ai đã mất" không hiểu.
- Sửa `intents/generationMembers.js`, `generationMembersHandler.js`, `intents/stats.js`; test `tests/chatbot.lifeStatusList.test.js`; +4 câu đo.
- Kiểm tra: npm test 699/699; e2e 200/200 + 23/23; accent 402/402; hai kiểm tra tĩnh xanh. Đã ghi về máy.
- Ghi chú vận hành: `npm test` trong môi trường đám mây mất khoảng 3 phút.
- Tiếp: việc 47 (âm lịch), 48 (quê quán, con nuôi, thọ nhất, chưa có vợ/chồng).

### Việc 47 — Đổi ngày âm / dương — XONG
- Trước: "Hôm nay mấy âm lịch?" trả "Không có sự kiện nào hôm nay"; "X sinh ngày bao nhiêu âm lịch?" trả ngày dương.
- Ý định mới `lunar_date` (`intents/lunarDate.js`, `lunarDateHandler.js`): hôm nay/ngày mai, Tết còn bao lâu, ngày âm <-> dương,
  ngày sinh âm của một người. Dùng lịch âm sẵn có; "hôm nay" theo giờ Việt Nam. Câu "Rằm tháng 7 là ngày gì" vẫn về kho phong tục.
- Quyết định để bạn xem lại: các câu lịch không đọc DB (chỉ tính toán) vẫn được trả lời, vì trước đó trợ lý trả lời sai.
- Test `tests/chatbot.lunarDate.test.js`; +3 câu đo.
- Kiểm tra: npm test 702/702; e2e 200/200 + 23/23; accent 405/405; hai kiểm tra tĩnh xanh. Đã ghi về máy.
- Tiếp: việc 48 (quê quán, con nuôi, thọ nhất, chưa có vợ/chồng), 49.

### Việc 48 — Danh sách theo quê quán, con nuôi, thọ nhất, chưa có vợ/chồng — XONG
- Trước: không hiểu hoặc báo ngoài phạm vi. Ý định mới `member_list` (`intents/memberList.js`, `memberListHandler.js`).
  Quê quán đọc thêm cột `hometown` của đúng những người trong đồ thị (đã bỏ người lưu trữ). "Chưa có vợ/chồng" chỉ tính người
  từ 18 tuổi còn sống và nói là "gia phả chưa ghi" (không suy ra độc thân; không lộ quan hệ nhạy cảm).
- Test `tests/chatbot.memberList.test.js`; +4 câu đo.
- Kiểm tra: npm test 704/704; e2e 200/200 + 23/23; accent 409/409; hai kiểm tra tĩnh xanh. Đã ghi về máy.
- Không làm "ai mất sớm nhất" (nghĩa mơ hồ: mất trẻ nhất hay mất lâu nhất).
- Tiếp: việc 49 (con dâu/cháu nội của cụ Tổ, nghề nghiệp, câu không dấu), 50 (treeScene.snapshot).

### Việc 49 — Cách nói thường ngày còn trượt — XONG
- Đổi về câu đã hiểu (`text/lexicon/typos.js`): "Họ tên mẹ tôi", "Tôi tên gì", "X là ai trong họ", "Kể cho tôi nghe về X",
  "Mấy đứa em của tôi tên gì", "Nhà tôi có mấy anh em", "A và B ai sinh trước". "Liệt kê tất cả thành viên" (`intents/generationMembers.js`).
- Ý định mới `person_extra` (`intents/personExtra.js`, `personExtraHandler.js`): còn bao lâu đến sinh nhật, mất bao lâu rồi,
  nghề nghiệp (nói rõ gia phả không có mục này), anh chị em cùng cha khác mẹ / cùng mẹ khác cha.
- Test `tests/chatbot.personExtra.test.js`; +5 câu đo.
- Kiểm tra: npm test 708/708; e2e 200/200 + 23/23; accent 414/414; hai kiểm tra tĩnh xanh. Đã ghi về máy.
- Còn trượt: "Cháu gái của bà Mai lấy chồng chưa?" (tìm tên "gái của bà Mai"); "cụ tổ" hỏi lại giữa vợ chồng thủy tổ.
- Tiếp: việc 50 (treeScene.snapshot đỏ).

### Việc 50 — Điều tra 3 test `treeScene.snapshot` đỏ — KHÔNG SỬA
- Xác nhận lại: đỏ ngay ở commit 3c347a6 (nơi tạo ảnh chuẩn) trên Linux, Node 22. Chưa tìm được nguyên nhân.
- Không xem được CI GitHub: phiên theo lịch này không được cấp quyền API cho repo DVQuyet/CAP2.
- Phát hiện thêm một lỗi thật: `sortChildrenForFamily` cho thứ tự anh chị em khác nhau tùy thứ tự dữ liệu vào khi có người
  thiếu ngày sinh. Không sửa (sẽ đổi ảnh chuẩn): xem `de-xuat/thu-tu-anh-chi-em-tren-cay.md`.

### Việc 51 — Đếm trùng tên, chữ đầu của tên, quê nội/ngoại, quê gõ không dấu — XONG
- "Có mấy người tên Hùng?" trước trả tổng số cả họ; "ai tên bắt đầu bằng chữ H" trả "không tìm thấy người tên Bắt Đầu Bằng Chữ H";
  "Quê nội tôi ở đâu" báo không tìm thấy người.
- Sửa `intents/person.js`, `intents/memberList.js`, `memberListHandler.js`, `intents/personExtra.js`, `personExtraHandler.js`.
  Test `tests/chatbot.nameAndSideHome.test.js`; +3 câu đo.
- Kiểm tra: npm test 710/710; e2e 200/200 + 23/23; accent 417/417; hai kiểm tra tĩnh xanh. Đã ghi về máy.
- Lỗi có sẵn chưa sửa: câu không dấu "con cua chu nam la ai" báo "chưa tìm thấy chu của bạn" (cũng ảnh hưởng ngày cưới, nghề).
- Tiếp: việc 52 (lỗi "chu nam" không dấu), rồi xem Frontend.

### Việc 52 — Đếm con của một người, con cả của "tôi", em út và người lớn nhất trong anh chị em — XONG
- "Con trai của bố tôi có mấy người?" và "Trong anh em của bố tôi ai trẻ nhất?" trước trả số liệu cả dòng họ;
  "Em út của tôi", "Con cả của tôi" trước không hiểu.
- Mới `intents/siblingRank.js`, `siblingRankHandler.js`, `selfTarget.js`; sửa `intents/family.js`, `intentParserService.js`,
  `intentRegistry.js`, `chatbotController.js` (không dài thêm). Test `tests/chatbot.siblingRank.test.js`; +4 câu đo.
- Kiểm tra: npm test 713/713; e2e 200/200 + 23/23; accent 421/421; hai kiểm tra tĩnh xanh. Đã ghi về máy.
- Đã rà chuỗi tiếng Việt viết cứng ở khu vực cây: không cần sửa (tiền tố cảnh báo GEDCOM dùng để tách câu của máy chủ).

### Bàn giao cuối lượt
- Mọi thay đổi nằm trong thư mục làm việc trên máy, chưa commit, chưa push. Hoàn tác: chép lại từ `docs/tu-dong/goc/2026-12-11_1225/`
  (file cũ) và bỏ các file mới đã liệt kê ở từng việc.
- Chưa sửa mã Frontend. Việc cần người dùng: xem mục đầu của `docs/VIEC_CHUA_LAM.md`.
- Bổ sung việc 53: "Bố tôi có mấy anh em trai?", "Chị em gái của tôi gồm những ai?" (trước không hiểu) — sửa
  `intents/siblingRank.js`, `siblingRankHandler.js`, test, +1 câu đo. npm test 714/714; e2e 200/200 + 23/23; accent 422/422;
  hai kiểm tra tĩnh xanh. Đã ghi về máy.

## Lượt 11/12/2026 17:25 (giờ VN; 10:25 UTC)

### Nền
- Thư mục CAP2 chưa được kết nối sẵn vào lượt chạy; đã xin quyền đúng thư mục này một lần và được chấp thuận.
- Bản làm việc = `origin/tu-dong-2026-12-11` (51a26a6) + bundle `docs/tu-dong/tu-dong-2026-12-11-chieu.bundle` (a877fb5), khớp máy.
- Số đo nền: Backend 714/714; e2e 200/200 + hội thoại 23/23; accent 422/422; check-accent-strip, check-file-size xanh.
- Bản gốc lượt này: `docs/tu-dong/goc/2026-12-11_1730/`. Không commit trên máy, không push.

### Kế hoạch
- 54–57. Sửa "con cua chu nam la ai", "Cháu gái của bà Mai lấy chồng chưa?", "toi goi vo cua chu nam la gi" và thử thêm câu tự nhiên, ưu tiên câu trả lời sai.
- 58. Giao diện cây trên Chromium 390x844 và 1280x800 (CLAUDE.md "giao diện trước").
Bỏ qua (cần người quyết): cha nuôi trong "cha của X", chắt nội/ngoại, cháu đích tôn, "ai mất sớm nhất", thứ tự anh chị em trên cây, chú thích có họ tên người thật trong FamilyTreeEditor, nâng ngưỡng CI.

## Lượt 15/12/2026 (Codex)
- Giữ tên Nam khi gõ không dấu, hỏi lại nếu trùng tên hoặc thứ bậc. Tra hôn nhân từng cháu theo quyền xem và giữ đúng người khi hỏi tiếp “Con lớn tên gì”.
- Backend 714 → 729/729, e2e 200/200, hội thoại 23 → 31/31, accent 422 → 475/475. Hai kiểm tra tĩnh, test và lint ở gốc, build Frontend đều đạt. Lint còn 14 cảnh báo cũ.


## Lượt 15/12/2026 UI (Antigravity)

- Nhánh làm việc: `d1512-ui` (chỉ sửa trong `Frontend/`, không chạm `Backend/`).
- **Trợ lý AI (`Frontend/src/features/ai-chat`):**
  - Tách `ChatComposer.jsx` (textarea tự giãn, `Enter` gửi / `Shift+Enter` xuống dòng, hỗ trợ IME tiếng Việt), `useVisualViewport.js` (co khung theo `visualViewport` trên điện thoại để bàn phím ảo không che ô nhập).
  - Tách `ChatStatusBanners.jsx`, `MessageErrorRetry.jsx`, `useOnlineStatus.js`, `useChatConversation.js`: phân biệt rõ đang trả lời (nhãn `Đang trả lời` + skeleton), lỗi máy chủ, mất mạng (`wifi_off` + băng thông báo ngoại tuyến) và nút **Thử lại** (gồm cả lỗi tải ngữ cảnh, không nhân đôi câu hỏi người dùng).
  - Tách `useChatAutoScroll.js` + hàm thuần `model/chatUx.js`: không giật cuộn khi người dùng đang đọc tin cũ, hiện nút nổi **Xuống tin mới** kèm số tin chưa đọc; gợi ý `SuggestionChips` theo ngữ cảnh (ưu tiên API, lọc câu vừa hỏi, sinh câu theo người đang nói tới khi trống), vùng chạm ≥ 44 px kèm viền mờ gợi ý cuộn ngang.
  - Màn hẹp (≤ 480 px): `FamilyPathVisualizer` chuyển sang chuỗi bước dọc mũi tên xuống tránh cụt mũi tên cuối dòng; tăng tương phản phụ đề header, bổ sung live region `aria-live="polite"` và đóng `confirmClear` trước khi đóng khung bằng `Esc`.
  - Tách CSS mới vào `AIChatExtras.css` (0 mã hex, 0 class nút/hộp thoại ngoài `ui-*`); `ChatWindow.jsx` giảm 322 → 159 dòng. Test mới: `Frontend/tests/chatUx.test.js`.
- **Cây gia phả (`Frontend/src/features/tree`):**
  - Thao tác chạm/zoom: hàm thuần `model/touchDrag.js` + cập nhật `useNodeDrag.js` (theo dõi `pointerId`, hủy kéo ngay khi có ngón thứ hai chụm zoom, ngưỡng dịch 10 px cho cảm ứng, vẫn không `setState` trong `pointermove`); bỏ `touch-action: auto` trên thẻ tĩnh ở `TreeCard.css` và bật `touch-action: none` trên khung nhìn; vô hiệu hóa nút `+`/`-` ở `TreeZoomControls` khi chạm biên zoom.
  - Thanh công cụ & A11y: thêm `aria-haspopup`/`aria-expanded` ở `TreeMobileControls`, đóng bảng trượt `TreeMobileSheet` bằng `Esc` + đưa focus vào dialog, vòng `:focus-visible` rõ qua `--t-accent`, ô tìm kiếm 16 px và nút/dòng kết quả ≥ 44 px trên màn hẹp, dải `.fte-pathBanner` dùng biến `--t-*` và dịch xuống dưới thanh trên điện thoại.
  - Trạng thái trống/đang tải: component mới `TreeCanvasState.jsx` + `TreeCanvasState.css` (khung skeleton hình cây + nhắc khởi động chậm; màn hình trống có hướng dẫn và nút thêm người đầu tiên / tải lại, dùng ở cả `FamilyTreeEditor` và `UserFamilyTree`). Test mới: `Frontend/tests/treeTouchUx.test.js`.
  - Không đổi tọa độ vẽ cây (`treeScene.snapshot.test.js` giữ xanh, không cần chạy lại `treeSceneUpdate.js`).
- **Ảnh chụp trước/sau:** `docs/anh/ui-1512/{truoc,sau}/{chat,cay}` (390×844 và 1280×800; đối chiếu 15/15 ảnh cây trước/sau đạt ngưỡng 1%).
- **Kiểm tra:** Frontend `lint` 0 lỗi (14 cảnh báo cũ), `npm test` 271/271, `build` đạt, `check:css` xanh (1793 hex, 253 class btn/modal); gốc repo `npm test` (Backend 714/714 + Frontend 271/271) và `npm run lint` xanh.

## Lượt 22/12/2026 AI (subagent)
- Nhánh `d2212-ai`, chỉ sửa `Backend/` (chatbot) và docs. Nền: Backend 729/729; e2e 200/200 + hội thoại 31/31; accent 475/475.
- Danh xưng ghép + tên/thứ bậc: `titledKinName.js` (mới) tra người mang cách gọi "bà cô/ông chú/ông bác/bà dì/ông cậu/bà thím/
  bà mợ/ông dượng" với người hỏi trên đồ thị đã lọc quyền, rồi lọc theo tên (có dấu so cả dấu) hoặc thứ bậc. Trước: "Bà cô Năm là ai?"
  → "chưa tìm thấy"; sau: Trần Thị Năm. Không ai khớp thì báo chưa tìm thấy, không trả người cùng tên khác cách gọi (họ Đinh không
  có bà cô Năm: không trả Đinh Văn Nam). Lexicon thêm "bà thím", "bà mợ", "ông dượng" (hai từ sau không nhận ở câu không dấu).
- "X làm gì": `intents/personActivity.js` + `personWork.js` (mới). Trước: unknown. Sau: nói rõ gia phả không có nghề nghiệp và
  không ghi việc đang làm, trích tiểu sử nếu có (che liên hệ với thành viên thường). "chu nam lam gi" vẫn hỏi lại Nam/Năm.
- Sửa câu trả lời sai: "Còn con thì sao?" sau "Chồng bà ấy là ai?" từng thành "chồng con của Đinh Thị Mai" → "chưa có thông tin";
  nay trả Phạm Minh Tuấn (`conversationFlowService.js`). Thêm "bố t/của t" = tôi, "Cô Hạnh tên gì?", "Bà cô Mai của tôi là ai?".
- Đo: 40 câu mới (`scripts/chatbot-e2e/casesL22.js`), 6 lượt hội thoại (`conversationL22.js`), test `tests/chatbot.titledKinWork.test.js`.
- Kết quả: Backend 737/737; e2e 200/200 + hội thoại 37/37; accent 515/515; check-accent-strip, check-file-size xanh; lint gốc 0 lỗi
  (14 cảnh báo cũ). File cũ không dài thêm. Việc còn mở: mục "Lượt 22/12/2026 AI" ở `docs/VIEC_CHUA_LAM.md`.

## Lượt 22/12/2026 UI (subagent)

- Nhánh `d2212-ui`, chỉ sửa `Frontend/`, `e2e/`, `docs/` (không chạm `Backend/`, không dùng DB).
- **Bộ thử giao diện mới (Playwright, không cần DB):** `e2e/playwright.ui.config.mjs` chỉ bật Vite :5181 trên các trang
  `Frontend/dev/*-preview.html`, không có `globalSetup` (không gọi `e2e-seed.js`). Chạy `cd e2e && npm ci && npm run test:ui`
  (máy đã có Chromium 1255 của Playwright 1.65.1). 12 test đạt (390x844 cảm ứng + 1280x800): `ui/chat.spec.mjs` (mất mạng -> Thử lại,
  cuộn lên -> "Xuống tin mới", Esc), `ui/tree-mobile.spec.mjs` (bảng Tìm người / xem cây / nút +), `ui/tree-dialogs.spec.mjs`
  (xuất ảnh, "Chọn thao tác"). `ui/shots.spec.mjs` chụp ảnh khi đặt `UI_SHOTS_DIR`. `ChatPreview` thêm `?state=long`.
- **Lỗi thật tìm được và đã sửa:**
  1. Bảng "Tìm người" trên điện thoại giật focus về bảng mỗi lần cây vẽ lại: gõ "Bình" chỉ còn "Bì" (effect phụ thuộc `onClose` mới mỗi lần render).
  2. Bảng trượt: Tab thoát ra sau bảng, đóng xong focus mất; nay Tab xoay vòng, trả focus về nút mở (`tree/hooks/useDialogFocus.js`).
  3. Hộp thoại "Chọn thao tác" (chạm người trong thẻ đôi): Esc không đóng, focus không vào, không có tên. Tách ra `PersonActionDialog.jsx` (commit riêng, chỉ di chuyển) rồi sửa.
  4. Hộp thoại xuất ảnh: không có tên, Esc không đóng, không bẫy focus, nút PNG/SVG/1x–4x không có `aria-pressed`, cao 34 px và màu xanh lệch tông; thanh tiến trình không nhãn; chữ biểu tượng "download" lọt vào tên nút.
  5. Ô tìm người: nút xoá tìm kiếm gắn nhãn "Đóng" ngay cạnh nút đóng bảng; nay "Xóa tìm kiếm" + biểu tượng `search_off`.
  6. Nút "↑ Hiện các đời tổ tiên" trên thẻ chỉ ~11x19 px khi cây thu nhỏ trên điện thoại: nới vùng chạm (`TreeCardExtras.css`, chỉ `::after`).
  7. Trợ lý AI: nút "Xuống tin mới" lặp số ("1 tin mới" + huy hiệu 1) và tên trợ năng không có số tin; nay chữ "Xuống tin mới" + huy hiệu, tên "Xuống tin mới, 1 tin chưa đọc".
- Bỏ CSS chết `.fte-segmented`/`.fte-displayToggle` (không còn JSX nào dùng). Không đổi tọa độ vẽ cây (không cần `treeSceneUpdate.js`);
  `tree-shots.sh` so với `docs/anh/ui-1512/sau/cay`: 15/15 ảnh đạt ngưỡng 1% (4 ảnh empty/loading không có trong script).
- **Ảnh:** `docs/anh/ui-2212/{truoc,sau}/` (390 và 1280: chat, chat mất mạng, có tin mới, cây, bảng tìm người, nút +, xuất ảnh).
- **Kiểm tra:** Frontend lint 0 lỗi (14 cảnh báo cũ), test 273/273, build đạt, `check:css` xanh (1790 hex, 253 class; mốc hạ từ 1793);
  gốc `npm run lint` xanh; `check-file-size.js` xanh (báo 1 file Backend đã giảm, chưa `--update` vì không sửa Backend).
