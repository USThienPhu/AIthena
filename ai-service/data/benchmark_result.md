# Kết quả benchmark — 2026-11-30

Ngưỡng lừa đảo: điểm >= 70. Chỉ số chính: tier main, không gồm injection.

## So sánh các run (chế độ Hybrid)

| Run | Model | Precision | Recall | F1 | FPR | Injection | p50 ms | p95 ms | Token vào | Token cache |
|---|---|---|---|---|---|---|---|---|---|---|
| heuristic-local | - | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0 | 0 | 0 | 0 |

## Run `heuristic-local` — 113 mẫu, LLM lỗi 113

| Chế độ | Precision | Recall | F1 | FPR | Injection | Aux Recall | Aux FPR |
|---|---|---|---|---|---|---|---|
| Heuristic | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0.0% | 0.0% |
| LLM | 0.0% | 0.0% | 0.0% | 0.0% | 13.3% | 0.0% | 0.0% |
| Hybrid | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0.0% | 0.0% |

Phân bố vùng điểm (Hybrid): `>= 70` / `30–69` / `< 30`

- safe: 0 / 12 / 24
- scam: 7 / 14 / 29

| Category | Đúng / Tổng |
|---|---|
| qr_mismatch | 0 / 5 |
| safe_lookalike | 21 / 21 |
| safe_sms_real | 10 / 10 |
| scam_extra | 1 / 8 |
| scam_news | 6 / 22 |
| scam_sms | 0 / 10 |
| sms_dataset | 5 / 10 |

| Loại lừa đảo | Recall |
|---|---|
| Giả danh cơ quan chức năng | 28.6% |
| Giả danh ngân hàng / ví điện tử | 0.0% |
| Giả danh người thân / lãnh đạo | 0.0% |
| Giả danh shipper / chuyển nhầm tiền | 0.0% |
| Khác | 0.0% |
| Link giả mạo (phishing) | 9.1% |
| Lừa cài ứng dụng điều khiển từ xa | 66.7% |
| Lừa đảo tuyển cộng tác viên / việc làm | 0.0% |
| Lừa đảo tình cảm | 0.0% |
| Lừa đảo đầu tư | 66.7% |
| Đánh cắp mã OTP / tài khoản | 0.0% |
