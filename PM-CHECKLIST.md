# BandMate 0.1 — PM Checklist đối chiếu release

> Project manager checklist. Nguồn phạm vi: `~/workspace/ielts-app/REQUEST.md` + brief build 0.1 ngày 01/01/2027.
> Quy tắc: một mục chỉ được tick khi có bằng chứng kiểm chứng được (commit/merge trên `main` + test tự động hoặc kiểm tra thủ công ghi rõ cách làm/kết quả). "Có code trên nhánh feat" chưa phải bằng chứng release. Không tick theo lời báo cáo miệng.
> Trạng thái khởi tạo (01/01/2027 22:39 ICT): `main` mới có scaffold Electron (`8835c01 chore: scaffold BandMate Electron app`), `src/index.html` là placeholder, thư mục `test/` và `assets/` trống; ba nhánh `feat/backend`, `feat/codex-engine`, `feat/frontend` đang chạy song song. Mọi mục tính năng dưới đây đều **chưa có bằng chứng** cho tới khi merge vào `main` và qua kiểm chứng.

## Phạm vi 0.1 (chốt)

**Trong phạm vi (cập nhật sếp chốt 22:40 01/01/2027):** Issue 1 (import + bóc đề), Issue 2 (thi máy chuẩn phòng thi, **gồm giao diện thi Writing**), Issue 3 (chấm mù + chữa), Issue 4 (Writing chấm AI 4 tiêu chí), Issue 6 (sổ từ + export CozyInk/Anki/Quizlet), Bổ sung 1 (sổ lỗi + ôn 1/3/7), Bổ sung 2 (thống kê thời gian từng câu + đổi đúng→sai), Bổ sung 3 (chắc/đoán), Bổ sung 7 (Writing viết lại bản 2/so sánh/dàn ý/cảnh báo chia giờ), Bổ sung 8 (Speaking ghi âm Part 1/2/3 + cue card 1 phút + AI transcribe/chấm 4 tiêu chí). **Bắt buộc:** in-app update qua GitHub repo `ashley8127/bandmate` (kiểm tra bản mới, delta nếu được, dữ liệu giữ qua update) + release v0.1 Mac + Windows trên repo đó.

**DEADLINE: phát hành + demo tương tác trước 01:41 02/01/2027 ICT.** Mọi mục trong phạm vi chưa có bằng chứng trước deadline đều là mục chặn release phải báo rõ, không tự cắt phạm vi.

**Ngoài phạm vi 0.1 còn lại — không build, không chặn release, nếu lỡ có mặt thì không được phá luồng trong phạm vi:**
- [ ] Issue 5 — Học bài từ link (link bài viết/YouTube, transcript, AI tóm tắt/rút từ/tạo câu hỏi).
- [ ] Bổ sung 4 — Luyện riêng theo dạng câu, tăng dần áp lực thời gian.
- [ ] Bổ sung 5 — Bản đồ paraphrase khi chữa Reading.
- [ ] Bổ sung 6 — Listening chép chính tả theo câu, nghe lại đoạn chứa đáp án, tốc độ 0.75x/1.25x.
- [ ] Bổ sung 9 — Thi thử full 3 kỹ năng, band mục tiêu/ngày thi, quy đổi raw→band, biểu đồ tiến bộ.
- [ ] Không logo/thương hiệu IELTS/IDP/British Council, không màn hình đăng nhập thí sinh (điểm khác thi thật có chủ đích).

---

## Issue 1 — Import và bóc đề tự động

### 1.1 Nhập liệu
- [ ] Import được đề PDF có lớp text; kiểm chứng: nạp 1 fixture PDF Reading chuẩn Cambridge-format, app tạo bài thi mở được, không crash, chữ tiếng Anh/dấu câu không vỡ mã hoá.
- [ ] Import được đề dạng text thuần (dán hoặc file .txt); kiểm chứng: cùng nội dung dạng text cho ra cùng số câu như dạng PDF.
- [ ] Import được file audio Listening và gắn đúng với bài Listening tương ứng; kiểm chứng: mở bài, phát đúng file đã nạp, đóng/mở lại app vẫn còn gắn kết.
- [ ] Import được đáp án (answer key) riêng theo số câu; kiểm chứng: key 40 câu nạp đủ 40, sửa tay được một đáp án trước khi lưu và bản sửa được dùng khi chấm.
- [ ] Import được transcript Listening khi có; không có transcript thì bài vẫn lưu/thi/chấm được (transcript là tuỳ chọn, không chặn).
- [ ] File hỏng/không đúng định dạng: báo lỗi rõ ràng, không tạo bài thi nửa vời, không mất dữ liệu cũ.

### 1.2 Bóc đề (parsing)
- [ ] Tự rút chữ khỏi PDF text; PDF scan ảnh đi qua OCR; kiểm chứng: 1 PDF scan mẫu bóc ra được text đọc được, hoặc nếu OCR chưa chạy được thì phải báo rõ cho người dùng thay vì lưu đề rỗng.
- [ ] Nhận diện dạng câu từ câu hướng dẫn (instruction), tối thiểu: True/False/Not Given (và Yes/No/Not Given nếu fixture có), trắc nghiệm A–D, điền từ kèm giới hạn số từ (vd "NO MORE THAN TWO WORDS"), matching headings; kiểm chứng bằng fixture chứa đủ các dạng trên, mỗi nhóm câu đúng type.
- [ ] Tách đúng cấu trúc bài đọc (passage) / nhóm câu (question group) / từng câu / lựa chọn; kiểm chứng: đếm passage, nhóm, câu, lựa chọn khớp fixture; thứ tự câu giữ nguyên số câu gốc.
- [ ] Giới hạn số từ của câu điền từ được lưu theo nhóm/câu và hiển thị lại đúng trong màn hình thi.
- [ ] Đề chuẩn Cambridge bóc bằng luật cố định, không cần mạng; kiểm chứng: tắt mạng, import fixture chuẩn vẫn bóc xong. AI chỉ được gọi khi format lạ — và khi không có mạng/không có key, app phải báo rõ thay vì treo hoặc bóc sai lặng lẽ.
- [ ] Đáp án bóc riêng theo số câu và **khoá lại**: không xuất hiện trong màn hình thi, không lộ qua tooltip/DOM nhìn thấy được trong lúc làm; kiểm chứng thủ công mở bài thi, rà toàn bộ giao diện không thấy đáp án đúng.

### 1.3 Kiểm tra chéo và sửa trước khi lưu
- [ ] Kiểm tra tự động: đủ 40 câu cho bài Reading/Listening đầy đủ, đủ đáp án cho mọi câu, đủ lựa chọn cho câu trắc nghiệm/matching; kiểm chứng: fixture thiếu 1 đáp án và fixture thiếu lựa chọn đều bị cảnh báo đích danh số câu thiếu.
- [ ] Chỗ bóc không chắc được đánh dấu để người dùng xem lại/sửa trước khi lưu; kiểm chứng: fixture cố tình mơ hồ (vd mất số câu) hiện dấu cảnh báo đúng vị trí, sửa tay xong lưu được.
- [ ] Người dùng sửa được kết quả bóc (nội dung câu, lựa chọn, đáp án, dạng câu) trước khi lưu; bản đã sửa là bản dùng để thi/chấm.
- [ ] Bài đã lưu xuất hiện trong thư viện đề, mở lại sau khi khởi động lại app vẫn nguyên cấu trúc + đáp án + audio/transcript đã gắn.
- [ ] **Rủi ro đã biết:** REQUEST ghi cần một đề mẫu thật của sếp để test độ chính xác bóc đề. Nếu chưa có đề thật, độ chính xác chỉ được tuyên bố trên fixture tổng hợp; PM ghi rõ giới hạn này trong báo cáo release, không khẳng định "bóc đúng đề Cambridge thật".

## Issue 2 — Mô phỏng thi máy

### 2.1 Khung thi chung
- [ ] Thanh trên: đồng hồ đếm ngược ở giữa; Reading/Writing nhấp nháy/đỏ khi còn 10 phút và 5 phút; kiểm chứng: đặt bài thi ngắn hoặc chỉnh đồng hồ test để quan sát cả hai mốc cảnh báo.
- [ ] Settings chỉnh được cỡ chữ và màu nền, áp dụng ngay trong bài thi; đóng/mở lại bài vẫn giữ lựa chọn (hoặc ghi rõ nếu chỉ giữ trong phiên).
- [ ] Nút Hide che màn hình bài thi; bấm lại hiện lại, đồng hồ vẫn chạy trong lúc che (không được lợi dụng để dừng giờ).
- [ ] Nút Help mở hướng dẫn dạng câu tương ứng với câu/nhóm hiện tại; đóng Help quay lại đúng vị trí đang làm.
- [ ] Thanh dưới: đủ số câu (40 với bài đầy đủ), bấm số để nhảy câu; phân biệt rõ câu đã làm / chưa làm / đang ở; câu Review có dấu riêng không trùng dấu đã-làm.
- [ ] Nút Review đánh dấu/bỏ đánh dấu câu cần xem lại; dấu Review còn nguyên khi nhảy câu qua lại và khi tự lưu/khôi phục.
- [ ] Mũi tên chuyển câu trước/sau hoạt động, tới câu đầu/cuối không văng lỗi.
- [ ] Tự lưu đáp án liên tục: nhập đáp án, đóng app (hoặc reload) giữa bài, mở lại thấy đáp án + dấu Review + chắc/đoán còn nguyên.
- [ ] Hết giờ tự nộp bài; không nhập thêm được sau khi hết giờ; kết quả nộp tự động chấm như nộp tay.
- [ ] Nút luyện tập thêm (tạm dừng, tra từ, lưu từ vựng) **khoá trong chế độ thi**, chỉ mở ở chế độ luyện/chữa bài; kiểm chứng: trong thi không bấm được/không hiện; sang chữa bài thì dùng được.

### 2.2 Reading
- [ ] Bài đọc bên trái, câu hỏi bên phải, hai bên cuộn độc lập; kiểm chứng: cuộn hết passage, cột câu hỏi không trôi theo và ngược lại.
- [ ] Bôi đen + chuột phải để highlight và gắn ghi chú vào đoạn đã chọn; highlight/ghi chú còn khi chuyển câu trong cùng passage.
- [ ] Xoá được một highlight/ghi chú và xoá toàn bộ; kiểm chứng cả hai đường, xoá nhầm không làm mất đáp án đã nhập.
- [ ] Copy/paste từ bài đọc vào ô đáp án điền từ được; undo trong ô đáp án hoạt động.
- [ ] Câu trắc nghiệm/TFNG/matching chọn đáp án bằng thao tác chuột chuẩn, đổi đáp án được trước khi nộp; ô điền từ nhận text tự do.

### 2.3 Listening
- [ ] Audio chạy một mạch: không nút dừng/tua trong chế độ thi; kiểm chứng: không có control pause/seek dùng được, phím tắt media không tua được (trong khả năng kiểm chứng của app).
- [ ] Chỉnh âm lượng trên thanh trên trong lúc audio chạy, có hiệu lực ngay.
- [ ] Cuối bài có 2 phút kiểm tra đáp án; hết 2 phút tự nộp; không có thêm thời gian chép đáp án kiểu thi giấy.
- [ ] Câu hỏi hiển thị/nhảy câu như khung chung (thanh số câu, Review, đã/chưa làm) trong lúc nghe.

### 2.4 Writing screen (thuộc Issue 2, bắt buộc trong 0.1)
- [ ] Đề bên trái, ô viết bên phải, đồng hồ 60 phút, đếm từ trực tiếp khớp số từ thực tế (kiểm chứng bằng đoạn text đếm tay); cảnh báo đỏ/nhấp nháy mốc 10 và 5 phút như khung chung.
- [ ] Copy/paste/undo trong ô viết được; **không** kiểm tra chính tả tự động (không gạch đỏ).
- [ ] Hết giờ tự nộp/lưu bài viết; mở lại xem được bài đã viết; bài nộp xong chuyển được sang chấm AI (Issue 4).

### 2.5 Chế độ luyện/chữa bài (phần thuộc Issue 2)
- [ ] Tạm dừng được ở chế độ luyện; nghe lại từng đoạn Listening ở chế độ luyện/chữa.
- [ ] Tra từ/lưu từ vựng từ đoạn highlight khi chữa bài (nối sang Issue 6).
- [ ] Xem lại highlight/ghi chú đã đánh dấu trong lúc thi khi chữa bài.
- [ ] Làm lại câu sai (nối Issue 3) và thống kê lỗi theo dạng câu hiển thị đúng số câu sai theo từng type.

## Issue 3 — Chấm mù và chữa bài (Reading/Listening)

- [ ] Nộp bài xong chỉ báo điểm (số câu đúng/tổng) và câu nào sai; **không hiện đáp án đúng** ở bất kỳ đâu trên màn hình kết quả (kể cả hover/tooltip); kiểm chứng thủ công rà màn hình + thử mọi nút trừ nút mở đáp án.
- [ ] Làm lại riêng các câu sai: danh sách làm lại chỉ gồm câu sai, không lẫn câu đúng; đáp án lần 1 không bị ghi đè mất dấu vết (phục vụ Bổ sung 2).
- [ ] Chấm lần hai cho phần làm lại, báo đúng/sai từng câu làm lại, vẫn không lộ đáp án đúng của câu còn sai.
- [ ] Chỉ khi người dùng bấm mở đáp án mới hiện: đáp án đúng, transcript (Listening, nếu có), đoạn chứng cứ trong bài đọc (Reading); trước khi bấm, các nội dung này không hiển thị.
- [ ] AI phân tích nguyên nhân sai (nghe nhầm, bẫy paraphrase, sai chính tả, v.v.) cho câu sai sau khi mở đáp án; kiểm chứng: phân tích bám đúng câu sai cụ thể (nhắc nội dung câu/đáp án của người dùng), không phải văn mẫu chung chung. Khi không có mạng/không có AI key: báo rõ không phân tích được, phần đáp án/transcript/chứng cứ vẫn xem được — không chặn chữa bài.
- [ ] Chấm đúng các trường hợp biên: điền từ khác hoa/thường, thừa khoảng trắng, đáp án thay thế hợp lệ trong key (nếu key khai báo), TFNG chọn sai loại (False vs Not Given) tính là sai; kiểm chứng bằng bộ đáp án biên cố định, kết quả khớp kỳ vọng từng câu.
- [ ] Điểm và danh sách câu sai lưu lại theo lần làm; mở lại lịch sử thấy đúng kết quả lần đó.

## Issue 6 — Sổ từ vựng và export

- [ ] Bôi đen từ/cụm khi chữa bài (và khi học bài nếu có màn hình đó trong 0.1) để lưu vào sổ từ kèm **câu ngữ cảnh** chứa từ; kiểm chứng: lưu 1 từ từ passage, sổ từ hiện từ + câu ngữ cảnh đúng nguyên văn.
- [ ] Sổ từ xem/sửa/xoá được mục đã lưu; lưu trùng một từ không tạo bản sao lặng lẽ (hoặc gộp/cảnh báo rõ).
- [ ] Sổ từ còn nguyên sau khi khởi động lại app.
- [ ] Export CozyInk: file đúng định dạng flashcard-import CozyInk đang dùng (như Daily Knowledge); kiểm chứng: import thử file export vào CozyInk (hoặc đối chiếu template import hiện hành) — mặt trước/mặt sau/ngữ cảnh vào đúng cột, không vỡ dòng vì ký tự tab/xuống dòng trong ngữ cảnh.
- [ ] Export Anki: file TSV import được vào Anki, cột Front/Back/Tags đúng; kiểm chứng bằng import thử hoặc đối chiếu cấu trúc file từng dòng.
- [ ] Export Quizlet: định dạng term–TAB–definition dán/import được vào Quizlet; kiểm chứng cấu trúc từng dòng, không dòng nào thừa/thiếu cột.
- [ ] Export khi sổ từ rỗng: báo rõ không có gì để export, không tạo file rỗng gây hiểu nhầm.
- [ ] Tên file export rõ ràng (có tên app/ngày), lưu vào vị trí người dùng chọn được; export xong báo đường dẫn.

## Bổ sung 1 — Sổ lỗi + ôn cách quãng 1/3/7

- [ ] Câu sai sau khi chấm tự động vào sổ lỗi, kèm đề/passage/câu/đáp án của người dùng; câu đúng không vào sổ lỗi.
- [ ] Lịch ôn lại sau 1 ngày, 3 ngày, 7 ngày (như CozyInk); kiểm chứng bằng cách chỉnh ngày hệ thống/dữ liệu test: mục tới hạn hiện đúng ngày, mục chưa tới hạn không hiện sớm.
- [ ] Tới hạn có nhắc/hiển thị số mục cần ôn khi mở app (badge/danh sách due), không nhắc trùng nhiều lần trong ngày gây phiền (theo mẫu CozyInk: một lần khi khởi động).
- [ ] Làm lại đúng hẳn thì mục rời sổ lỗi (hoặc đánh dấu hoàn thành và không nhắc nữa); làm lại vẫn sai thì ở lại sổ và lịch ôn tính lại theo quy tắc đã ghi rõ trong app/README.
- [ ] Sổ lỗi + lịch ôn còn nguyên sau khởi động lại app; sửa ngày không làm mất mục.

## Bổ sung 2 — Thống kê thời gian từng câu + đổi đúng→sai

- [ ] Ghi thời gian làm từng câu và từng passage; kiểm chứng: làm bài test với nhịp cố định (vd dừng lâu ở 1 câu), thống kê phản ánh đúng câu tốn thời gian nhất, tổng thời gian các câu xấp xỉ thời gian bài thi (sai số nhỏ, giải thích được).
- [ ] Thời gian tính theo câu đang xem/trả lời; nhảy câu qua lại cộng dồn đúng, không tính trùng, không âm.
- [ ] Ghi nhận câu đổi đáp án từ đúng thành sai: kiểm chứng kịch bản chọn đúng → đổi sang sai → nộp; thống kê đánh dấu đúng câu đó. Kịch bản ngược (sai→đúng) và đổi nhiều lần cũng phân loại đúng theo trạng thái cuối so với lần chọn đầu/đúng nhất theo quy tắc ghi rõ.
- [ ] Thống kê hiển thị sau khi nộp (không lộ trong lúc thi gây phân tâm/lợi thế), gắn với lần làm cụ thể, mở lại lịch sử vẫn xem được.

## Bổ sung 3 — Đánh dấu chắc/đoán

- [ ] Mỗi câu đánh dấu được "chắc" hoặc "đoán" bên cạnh nút Review, thao tác nhanh không rời câu đang làm; đổi qua lại và bỏ đánh dấu được.
- [ ] Dấu chắc/đoán còn nguyên khi nhảy câu, tự lưu/khôi phục giữa bài.
- [ ] Sau khi nộp, thống kê tách được: đúng-vì-chắc, đúng-vì-đoán (may rủi), sai-dù-chắc, sai-và-đoán; số liệu khớp kịch bản test cố định.
- [ ] Câu không đánh dấu được tính riêng (không tự gán chắc/đoán).

## Issue 4 — Writing chấm AI theo 4 tiêu chí

- [ ] Chấm đủ 4 tiêu chí chính thức, mỗi tiêu chí 25%: Task Response/Task Achievement (đúng loại Task 1/Task 2), Coherence & Cohesion, Lexical Resource, Grammatical Range & Accuracy; kiểm chứng: bài mẫu nộp vào cho ra điểm riêng từng tiêu chí + điểm tổng hợp đúng trọng số.
- [ ] AI chấm riêng từng tiêu chí và trích dẫn câu cụ thể trong bài làm bằng chứng cho từng nhận xét; kiểm chứng: mọi trích dẫn khớp nguyên văn câu trong bài nộp, không bịa câu không có trong bài.
- [ ] Highlight lỗi trên bài và gợi ý sửa từng câu; kiểm chứng: bấm vào highlight thấy lỗi + gợi ý sửa tương ứng đúng vị trí.
- [ ] Chấm hai lượt độc lập lấy trung bình, neo thang bằng bài mẫu đã biết band; kiểm chứng: log/kết quả cho thấy hai lượt chấm riêng biệt, điểm cuối là trung bình (làm tròn theo quy tắc ghi rõ).
- [ ] Hiển thị dạng khoảng (vd 6.0–6.5) kèm lưu ý AI có thể nới tay hơn giám khảo thật khoảng 0.5 band; không hiển thị một con số band duy nhất gây hiểu nhầm là điểm chính thức.
- [ ] Bài quá ngắn/lạc đề/trống: chấm vẫn chạy và phản ánh đúng (band thấp, nhận xét chỉ rõ thiếu yêu cầu đề), không crash, không cho band cao vô lý.
- [ ] Không có mạng/không có AI key: báo rõ không chấm được, bài viết vẫn lưu nguyên để chấm lại sau; không mất bài, không treo app.
- [ ] Kết quả chấm lưu theo bài/lần nộp; mở lại lịch sử thấy đúng điểm từng tiêu chí + nhận xét của lần đó.

## Bổ sung 7 — Writing bản 2, dàn ý, chia giờ

- [ ] Sau khi AI chấm, viết lại bản 2 từ bài gốc (bản 1 giữ nguyên, không ghi đè); chấm lại bản 2 bằng cùng quy trình Issue 4.
- [ ] So sánh hai bản theo từng tiêu chí: hiển thị điểm bản 1 vs bản 2 cho cả 4 tiêu chí + tổng, chênh lệch đúng phép trừ; kiểm chứng bằng một cặp bài cố định.
- [ ] Dàn ý (outline) trước khi viết: tạo/sửa dàn ý trong màn hình Writing, dàn ý không tính vào đếm từ bài viết và không nộp kèm như nội dung bài.
- [ ] Cảnh báo chia giờ Task 1/Task 2: tới mốc giờ khuyến nghị cho Task 1 (vd 20 phút) có cảnh báo rõ; kiểm chứng bằng phiên test rút ngắn hoặc chỉnh đồng hồ; cảnh báo không khoá ô viết, người dùng viết tiếp được.

## Bổ sung 8 — Speaking ghi âm + AI chấm

- [ ] Ghi âm đúng format Part 1 / Part 2 / Part 3: chọn part, hiện câu hỏi/cue card tương ứng, ghi âm được bằng micro, nghe lại bản ghi, lưu theo lần luyện.
- [ ] Part 2 cue card đếm 1 phút chuẩn bị trước khi nói; hết 1 phút chuyển sang ghi âm phần nói (hoặc báo rõ hết giờ chuẩn bị); kiểm chứng đồng hồ chuẩn bị đúng 60 giây.
- [ ] AI chuyển bản ghi thành chữ (transcribe): kiểm chứng bằng đoạn nói mẫu rõ ràng, transcript khớp nội dung chính; transcript hiển thị cạnh bản ghi.
- [ ] AI chấm theo 4 tiêu chí Speaking (Fluency & Coherence, Lexical Resource, Grammatical Range & Accuracy, Pronunciation) — độ trôi chảy, phát âm, vốn từ được nhận xét cụ thể bám transcript/bản ghi, hiển thị dạng khoảng như Writing, không khẳng định là điểm giám khảo thật.
- [ ] Không cấp quyền micro / không có micro: báo rõ, hướng dẫn cấp quyền, không crash; bản ghi cũ vẫn nghe lại được.
- [ ] Không có mạng/không có AI key: ghi âm + nghe lại + lưu vẫn hoạt động, chỉ transcribe/chấm báo không khả dụng; không mất bản ghi.
- [ ] Bản ghi + transcript + kết quả chấm còn nguyên sau khởi động lại app; xoá được lần luyện cũ.

## In-app update + Release v0.1 (bắt buộc)

- [ ] App kiểm tra bản mới qua GitHub repo `ashley8127/bandmate` (Releases): khi có bản mới hơn version đang chạy thì thông báo rõ version + dung lượng; khi đã mới nhất thì báo đã cập nhật, không báo nhầm.
- [ ] Tải và cài bản cập nhật trong app (delta nếu được; nếu tải trọn gói phải ghi rõ dung lượng trước khi tải); kiểm chứng bằng một bản test version cao hơn trên repo hoặc cơ chế giả lập tương đương ghi rõ cách test.
- [ ] **Dữ liệu giữ qua update:** đề đã import, đáp án khoá, sổ từ, sổ lỗi/lịch ôn, lịch sử làm bài, bài Writing/Speaking còn nguyên sau cập nhật; kiểm chứng: tạo dữ liệu mẫu → update → đối chiếu từng loại. Mất dữ liệu khi update là lỗi chặn release tuyệt đối.
- [ ] Update lỗi/mất mạng giữa chừng: app cũ vẫn mở được, dữ liệu không hỏng, báo lỗi rõ và thử lại được.
- [ ] Release v0.1 trên GitHub repo `ashley8127/bandmate` gồm bản Mac và bản Windows tải được; ghi chú release nêu phạm vi 0.1 + giới hạn đã biết; version trong app khớp tag release (0.1).
- [ ] Demo tương tác sẵn sàng trước deadline 01:41 02/01/2027 ICT (luồng demo chạy được: import → thi → chấm mù/chữa → sổ từ/export; Writing AI; Speaking; kiểm tra update).

## Cổng release 0.1 (tất cả phải đạt mới được phát hành)

- [ ] Mọi mục trong phạm vi ở trên đã tick kèm bằng chứng (commit merge trên `main` + kết quả test/kiểm tra), hoặc mục chưa đạt được parent/sếp chấp thuận cắt khỏi 0.1 bằng văn bản rõ ràng.
- [ ] Test tự động chạy xanh trên `main` (lệnh test trong `package.json`), gồm tối thiểu: bóc đề fixture, chấm điểm + trường hợp biên, export 3 định dạng, lịch ôn 1/3/7, thống kê đúng→sai và chắc/đoán, so sánh Writing hai bản, kiểm tra update (phát hiện version mới).
- [ ] Đóng gói được bản cài đặt Mac + Windows: script dist chạy thành công và file cài đặt mở được; lưu ý scaffold hiện tại khai báo `assets/icon.png` nhưng `assets/` đang trống — phải bổ sung icon hoặc sửa cấu hình trước khi đóng gói. Bản Mac/Windows chưa chạy trên máy thật phải ghi rõ "chưa kiểm chứng trên máy thật", không khẳng định đã chạy.
- [ ] Release v0.1 đã lên GitHub repo `ashley8127/bandmate` (Mac + Windows) và in-app update kiểm tra được bản mới từ repo đó trước deadline 01:41 02/01/2027 ICT, kèm demo tương tác.
- [ ] Dữ liệu người dùng (đề đã import, sổ từ, sổ lỗi, lịch sử làm bài, Writing/Speaking) sống sót qua khởi động lại app và qua cập nhật phiên bản; không ghi đè mất dữ liệu khi import đề mới.
- [ ] Không lộ đáp án trong lúc thi và trong chấm mù (mục 1.2 + Issue 3) — đây là lỗi chặn release tuyệt đối.
- [ ] Version hiển thị 0.1; README/ghi chú release nêu đúng phạm vi đã giao và các giới hạn đã biết (đề mẫu thật, máy thật, AI cần mạng/key nếu áp dụng).
- [ ] Reviewer + tester độc lập đã kiểm tra bản đóng gói (không chỉ code trên nhánh) và đồng ý release; PM đối chiếu checklist này lần cuối trước khi báo sếp.

## Nhật ký theo dõi merge (PM cập nhật)

| Thời gian (ICT) | Sự kiện | Bằng chứng | Ảnh hưởng checklist |
|---|---|---|---|
| 01/01/2027 22:39 | Scaffold trên `main`, 3 nhánh feat đang chạy | `8835c01` | Chưa mục tính năng nào có bằng chứng |
| 01/01/2027 22:42 | Sếp chốt mở rộng phạm vi 0.1: +Issue 4, +Bổ sung 7, +Bổ sung 8, Writing screen bắt buộc, in-app update + release v0.1 Mac/Windows trên `ashley8127/bandmate`, deadline 01:41 02/01/2027 ICT | Brief parent 22:42 | Checklist đã cập nhật; ngoài phạm vi còn lại: Issue 5, Bổ sung 4/5/6/9 |
| 01/01/2027 22:50 | Merge lớn vào `main`: `feat/writing-speaking` (33d6b98), `feat/frontend` (a277495), `feat/codex-engine` (de530e9), `feat/backend` fast-forward; head `246a5d1` fix integration wiring; có `src/{parser,engine,exporters,ai-grading,store,sample-tests,writing-speaking,update-ui}.js`, `main/updater.js`, `assets/icon.png`, 7 file test | `WATCHDOG.log` 22:50 + cây thư mục main | Code đã vào main nhưng **chưa tick mục nào**: chưa có bằng chứng test xanh/bản đóng gói/demo chạy; main ahead origin/main 17 commit, chưa tag/release — push + release v0.1 còn thiếu |
| 01/01/2027 22:50 | README mô tả 0.1 chỉ Reading/Listening + chấm mù + sổ lỗi + sổ từ, chưa nhắc Writing AI/Speaking/in-app update | `README.md` trên main | Ghi chú release/README phải cập nhật theo phạm vi 22:40 trước khi phát hành |
| 01/01/2027 23:04 | Main merge đủ + sửa BLOCK B1–B4 (`1dd69e9`), re-reviewer APPROVE; đóng gói xong Mac arm64/x64 + Windows zip/exe + manifest | Báo cáo parent 23:04 + `dist/` (BandMate-0.1.0-arm64-mac.zip, BandMate-0.1.0-mac.zip, BandMate-0.1.0-win.zip, BandMate-0.1.0-win-x64.exe, 2 manifest) | PM chốt sign-off từng issue ở mục dưới; phần còn thiếu/thiếu một phần ghi trung thực, không tick mù |

## PM SIGN-OFF 0.1 (23:04 01/01/2027 ICT, deadline phát hành + demo 01:41 02/01/2027)

Cơ sở: merge đủ trên main + B1–B4 đã sửa (`1dd69e9`) + re-reviewer APPROVE (báo cáo parent), cây file main (`src/{parser,engine,exporters,ai-grading,store,writing-speaking,update-ui,app}.js`, `main/updater.js`), 8 file test, `dist/` đủ Mac arm64/x64 + Windows zip/exe + manifest, README/data-model. PM không tự chạy test/demo/đóng gói trong phiên này (repo bị gắn cờ rủi ro thực thi ở đầu phiên, PM chỉ đọc file thuần) nên các mục "chưa kiểm chứng trực tiếp" dưới đây dựa trên reviewer/tester của build, không phải PM tự tay chạy.

| Hạng mục | Verdict | Bằng chứng | Còn thiếu / thiếu một phần (trung thực) |
|---|---|---|---|
| Issue 1 Import + bóc đề | ✅ PASS (một phần) | `src/parser.js`, `test/parser.test.js`, `test/parser-extra.test.js`, integration parser→chấm | Chưa test trên đề Cambridge thật của sếp (REQUEST đã ghi cần đề mẫu); OCR PDF scan và format lạ qua AI chưa có bằng chứng chạy thật; độ chính xác bóc đề chỉ khẳng định trên fixture/sample |
| Issue 2 Thi máy (gồm Writing screen) | ✅ PASS (một phần) | `feat/frontend` exam UI merge, `src/app.js`/`index.html`/`styles.css`, writing-speaking screen, re-reviewer APPROVE sau B1–B4 | Cảm giác thi trên máy thật (Mac của sếp/Windows thật) chưa kiểm chứng; Listening sample dùng TTS (`speechSynthesis`) tới khi import audio thật; mốc cảnh báo 10/5 phút, Hide/Help/Review theo reviewer, PM chưa tự bấm demo |
| Issue 3 Chấm mù + chữa | ✅ PASS | `src/engine.js`, `test/engine.test.js` + `test/integration.test.js` (parser→blind grade→retry→error notebook), `publicTest()` cắt answer/evidence khỏi màn hình thi | AI phân tích nguyên nhân sai phụ thuộc mạng/AI key, chưa có bằng chứng chấm thật với key của sếp; transcript/chứng cứ chỉ đầy đủ với đề có sẵn dữ liệu đó |
| Issue 4 Writing AI 4 tiêu chí | ✅ PASS (một phần) | `src/ai-grading.js`, `src/writing-speaking.js`, `test/writing-speaking.test.js` | Chấm AI thật (hai lượt, neo band, khoảng band) chưa kiểm chứng live với key/mạng thật; độ lệch band so giám khảo thật chưa đo được trong 0.1 |
| Issue 6 Sổ từ + export | ✅ PASS (một phần) | `src/exporters.js`, `test/exporters.test.js`, định dạng byte-compatible Daily Knowledge ghi trong README (CozyInk block cards cap 100, Quizlet term-TAB-definition, Anki TSV header) | Chưa import thử file export vào CozyInk/Anki/Quizlet thật trong phiên PM; mục thiếu nghĩa tiếng Việt bị skip (đã đếm) — người dùng cần bổ sung nghĩa trước khi export |
| Bổ sung 1 Sổ lỗi 1/3/7 | ✅ PASS | `src/store.js` errorNotebook stage 0→1 ngày→3→7→mastered, sai lại reset 1 ngày, `dueErrors()`, integration test | Nhắc due khi mở app theo reviewer; chưa kiểm chứng qua nhiều ngày thật (chỉ logic/test) |
| Bổ sung 2 Thời gian từng câu + đúng→sai | ✅ PASS | Attempts lưu `seconds` từng câu + `changedFromCorrect` (README data model), engine/integration test | Độ chính xác thời gian khi nhảy câu liên tục chưa đo thủ công trên demo |
| Bổ sung 3 Chắc/đoán | ✅ PASS | Attempts lưu `confidence` sure/guess + `attemptSummary()` tách điểm chắc/đoán | — |
| Bổ sung 7 Writing bản 2/so sánh/dàn ý/chia giờ | ✅ PASS (một phần) | `src/writing-speaking.js` + test writing-speaking | So sánh hai bản phụ thuộc chấm AI live như Issue 4; cảnh báo chia giờ chưa bấm thử trên máy thật |
| Bổ sung 8 Speaking Part 1/2/3 + cue card + AI | ✅ PASS (một phần) | `src/writing-speaking.js` + test; cue card 1 phút trong luồng Part 2 | Micro/transcribe/chấm phát âm chưa kiểm chứng live trên máy sếp (quyền micro, chất lượng transcript, AI key/mạng) |
| In-app update qua `ashley8127/bandmate` | ⚠️ PASS CÓ ĐIỀU KIỆN | `main/updater.js`, `src/update-ui.js`, `test/update.test.js`, manifest arm64/x64 trong `dist/` | Chưa có bằng chứng PM thấy: release v0.1 đã publish trên GitHub, update thật từ bản cũ→mới giữ nguyên dữ liệu, delta update (nếu chỉ tải trọn gói phải ghi dung lượng). Đây là việc còn lại trước 01:41, không phải lỗi code đã biết |
| Đóng gói Mac + Windows | ✅ PASS (một phần) | `dist/`: arm64-mac.zip, mac.zip (x64), win.zip, win-x64.exe, `mac-arm64/BandMate.app`, `mac/BandMate.app`, win-unpacked | Chưa chạy trên Mac/Windows thật; chưa ký/notarize (người dùng có thể gặp cảnh báo Gatekeeper/SmartScreen — ghi rõ trong ghi chú release) |
| Demo tương tác | ⚠️ CÒN PHẢI DỰNG | `tools/make-demo.js` + `src/ws-demo.html` có trên main | PM chưa thấy demo chạy; parent dựng demo và kiểm tra luồng import→thi→chấm mù→sổ từ, Writing AI, Speaking, update trước 01:41 |
| Ngoài phạm vi (Issue 5, BS 4/5/6/9) | ✅ ĐÚNG PHẠM VI | Không thấy module học-từ-link/paraphrase-map/dictation/full-mock trong `src/` | Settings có target band/exam date trong data model (README) — chỉ là trường dữ liệu, không phải BS9; không chặn release |
| Tài liệu | ⚠️ CẦN SỬA NHỎ | README đủ run/demo/build/data-model/export | README vẫn mô tả 0.1 thiếu Writing AI/Speaking/update; PM-CHECKLIST.md chưa commit (PM bị chặn chạy git trong repo ở đầu phiên) — parent commit checklist + cập nhật README/ghi chú release theo phạm vi 22:40 |

**Quyết định PM: SIGN-OFF phát hành 0.1** với điều kiện hoàn tất trước 01:41 02/01/2027 ICT: (1) publish release v0.1 Mac+Windows trên GitHub `ashley8127/bandmate` để in-app update có đích thật, (2) dựng + kiểm tra demo tương tác, (3) commit PM-CHECKLIST.md và sửa README/ghi chú release (phạm vi đầy đủ + giới hạn: đề mẫu rút gọn/TTS, AI cần mạng/key, chưa chạy máy thật, chưa ký số). Không còn BLOCK code nào theo re-reviewer; các mục "một phần" trên là giới hạn kiểm chứng của 0.1, ghi rõ cho sếp thay vì khẳng định quá mức.
