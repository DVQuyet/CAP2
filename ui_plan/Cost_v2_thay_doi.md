# VipoTech Testing Hub · thay đổi dự toán ngày 01/12/2026

Phạm vi cơ sở là 25–30 người dùng ở Singapore. Bản v2 giữ ba trang và bố cục của bản gốc, thêm **Kịch bản** và **Nguồn giá**. Đơn vị dưới đây là USD/tháng cho Production, trước thuế. Tỷ giá kế hoạch giữ ở 26.000 VND/USD.

| Khoản | Gốc → v2 | Căn cứ |
|---|---:|---|
| Hạ tầng / Bedrock / tổng chuẩn | 115,60 / 10,90 / 126,50 → **115,57 / 10,90 / 126,47** | Các dòng hạ tầng dùng công thức theo đơn giá; giữ độ chính xác trước khi cộng. [Báo giá gốc](https://calculator.aws/#/estimate?id=2192e095d2ac6e737205f8c1638ef60b45e56900) |
| Worker PDF | 8 GB / 11,63 → **8 GB / 11,63** | Chọn 8 GB thay cho đề xuất 4 GB để dự phòng đỉnh RAM khi chuyển đổi và ký PDF bảo trì khoảng 80 MB; đây là giả định sizing cần đo bằng PDF đại diện. [Fargate](https://aws.amazon.com/fargate/pricing/) |
| Backup RDS | 14 → **35 ngày**; 21,96 → **21,96** | Bao phủ một kỳ rà soát tháng, giữ dự phòng 10 GB backup vượt hạn mức. Mức sử dụng thực tế phụ thuộc lượng thay đổi. [RDS PostgreSQL](https://aws.amazon.com/rds/postgresql/pricing/) |
| WAF chuẩn | 1 triệu → **300.000 request**, 8,60 → **8,18** | Cùng lưu lượng với distribution, 1 ACL và 3 rule. Biểu giá thay đổi ngày 01/02/2027; số 12 tháng là mức chạy hiện tại nhân 12. [AWS WAF](https://aws.amazon.com/waf/pricing/) |
| IPv4 | 3,65 → **4,05** | Thêm 80 giờ Worker. [VPC](https://aws.amazon.com/vpc/pricing/) |
| CloudWatch | 3,11 → **3,10** | Gồm log 2 GB, 3 metric, 8 alarm; bỏ 70 mobile OTEL event chưa xác định trong phạm vi web app. [CloudWatch](https://aws.amazon.com/cloudwatch/pricing/) |
| Cognito | Thiếu → **0** ở 30/100/200 MAU | Essentials/Lite đăng nhập trực tiếp hoặc social, còn đủ 10.000 MAU miễn phí. Nếu toàn bộ qua SAML/OIDC doanh nghiệp, ba mức là 0 / 0,75 / 2,25. [Cognito](https://aws.amazon.com/cognito/pricing/) |
| UAT | +22,49 → **+26,14** | 22,49 compute và 3,65 cho IPv4 riêng; dùng chung ALB và RDS. [Fargate](https://aws.amazon.com/fargate/pricing/) · [VPC](https://aws.amazon.com/vpc/pricing/) |
| NAT Gateway | +43,07 → **+43,26** | Một NAT, 10 GB xử lý, IP NAT thay IP App, bỏ IP Worker. Dữ liệu truyền theo đích tính riêng. [VPC](https://aws.amazon.com/vpc/pricing/) |
| Multi-AZ micro | +18,25 → **+21,74** | Chênh lệch instance và 20 GB gp3, một standby. [RDS Singapore](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRDS/current/ap-southeast-1/index.json) |
| Worker chạy giờ làm việc | +26,17 → **+27,06** | Tăng 180 giờ compute (26,16) và IPv4 (0,90). [Fargate](https://aws.amazon.com/fargate/pricing/) · [VPC](https://aws.amazon.com/vpc/pricing/) |

**Các dòng giữ nguyên đến cent.** App x86 44,98; ALB nội bộ 18,63; S3 0,90; SQS 0,04; ECR 0,20; CloudFront PAYG 1,56; SES 0,34; SNS 0,00. S3 lấy dung lượng cuối năm tính từ workload rồi làm tròn lên GB. Giá PAYG CloudFront và SQS là trước hạn mức dùng chung của tài khoản. Nguồn theo từng dịch vụ, URL biểu giá vùng và ngày kiểm tra nằm ở **Nguồn giá**.

**Hai kiến trúc cho 30 người.** PAYG + WAF + ALB nội bộ **126,47**. Flat-rate Free + ALB công khai **123,91**, gồm hai IPv4 công khai trên ALB và credit 5 GB S3. Free đủ cho 300.000 request và 10 GB; có WAF cơ bản, rate limit theo IP, DDoS luôn bật, tối đa 5 rule. Pro giá 15 USD, 25 rule; cả hai thiếu VPC Origin, Bot Control và ATP chuyên chống chiếm tài khoản. Free cần giới hạn ALB chỉ nhận từ CloudFront của dự án; bucket riêng dùng OAC. Giữ ALB nội bộ qua VPC Origin thì chọn PAYG hoặc Business từ 200 USD/distribution. Cloudflare Free/Pro chỉ để đối chiếu, không cộng vào tổng. [CloudFront](https://aws.amazon.com/cloudfront/pricing/) · [Điều kiện theo gói](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/flat-rate-pricing-plan.html) · [Cloudflare](https://www.cloudflare.com/plans/)

**Mở rộng.** Ba cột dùng 1/2/3 App task, RDS micro/small/medium, Worker 80/266,67/533,33 task-giờ. AI, dung lượng và số thao tác S3 tăng theo biên bản. Tổng chuẩn cho 100/200 người là **255,19 / 428,32**. Giữ nguyên 20% đọc lại ảnh và 20% tóm tắt lại. Bedrock Global gọi từ Singapore có thể xử lý ngoài vùng. Trợ lý M13, số hóa IDP và nhận xét ảnh bảo trì có ví dụ token riêng, chưa cộng tiền. [Bedrock](https://aws.amazon.com/bedrock/pricing/)

**Kiểm tra.** Đã tính lại toàn bộ bằng Excel, lưu và đọc lại giá trị công thức của cả năm trang. Không phát hiện ô lỗi; tổng chuẩn 30 người khớp trang Tổng Hợp. Chưa đo tải thật hoặc xác minh hạn mức còn lại trên tài khoản dự án.
