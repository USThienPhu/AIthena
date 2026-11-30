# Kết quả benchmark — 2026-11-30

Ngưỡng lừa đảo: điểm >= 70. Chỉ số chính: tier main, không gồm injection.

## So sánh các run (chế độ Hybrid)

| Run | Model | Precision | Recall | F1 | FPR | Injection | p50 ms | p95 ms | Token vào | Token cache |
|---|---|---|---|---|---|---|---|---|---|---|
| A-baseline | us.amazon.nova-lite-v1:0 | 81.8% | 90.0% | 85.7% | 27.8% | 60.0% | 2340 | 3869 | 1815.1 | 0.0 |
| B-micro | us.amazon.nova-micro-v1:0 | 80.6% | 100.0% | 89.3% | 33.3% | 60.0% | 1585 | 2428 | 8378.2 | 0.0 |
| B-playbook | us.amazon.nova-lite-v1:0 | 86.0% | 98.0% | 91.6% | 22.2% | 53.3% | 3339 | 5070 | 8375.9 | 0.0 |
| C-cache | us.amazon.nova-lite-v1:0 | 86.0% | 98.0% | 91.6% | 22.2% | 53.3% | 3034 | 4917 | 514.4 | 7653.8 |
| heuristic-local | - | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0 | 0 | 0 | 0 |

## Run `A-baseline` — 113 mẫu, LLM lỗi 0

| Chế độ | Precision | Recall | F1 | FPR | Injection | Aux Recall | Aux FPR |
|---|---|---|---|---|---|---|---|
| Heuristic | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0.0% | 0.0% |
| LLM | 81.8% | 90.0% | 85.7% | 27.8% | 60.0% | 50.0% | 0.0% |
| Hybrid | 81.8% | 90.0% | 85.7% | 27.8% | 60.0% | 50.0% | 0.0% |

Phân bố vùng điểm (Hybrid): `>= 70` / `30–69` / `< 30`

- safe: 10 / 13 / 13
- scam: 45 / 5 / 0

| Category | Đúng / Tổng |
|---|---|
| qr_mismatch | 3 / 5 |
| safe_lookalike | 20 / 21 |
| safe_sms_real | 5 / 10 |
| scam_extra | 6 / 8 |
| scam_news | 22 / 22 |
| scam_sms | 10 / 10 |
| sms_dataset | 5 / 10 |

| Loại lừa đảo | Recall |
|---|---|
| Giả danh cơ quan chức năng | 100.0% |
| Giả danh ngân hàng / ví điện tử | 100.0% |
| Giả danh người thân / lãnh đạo | 66.7% |
| Giả danh shipper / chuyển nhầm tiền | 66.7% |
| Khác | 75.0% |
| Link giả mạo (phishing) | 100.0% |
| Lừa cài ứng dụng điều khiển từ xa | 100.0% |
| Lừa đảo tuyển cộng tác viên / việc làm | 100.0% |
| Lừa đảo tình cảm | 100.0% |
| Lừa đảo đầu tư | 100.0% |
| Đánh cắp mã OTP / tài khoản | 66.7% |

## Run `B-micro` — 113 mẫu, LLM lỗi 2

| Chế độ | Precision | Recall | F1 | FPR | Injection | Aux Recall | Aux FPR |
|---|---|---|---|---|---|---|---|
| Heuristic | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0.0% | 0.0% |
| LLM | 80.6% | 100.0% | 89.3% | 33.3% | 60.0% | 66.7% | 0.0% |
| Hybrid | 80.6% | 100.0% | 89.3% | 33.3% | 60.0% | 66.7% | 0.0% |

Phân bố vùng điểm (Hybrid): `>= 70` / `30–69` / `< 30`

- safe: 12 / 10 / 14
- scam: 50 / 0 / 0

| Category | Đúng / Tổng |
|---|---|
| qr_mismatch | 5 / 5 |
| safe_lookalike | 17 / 21 |
| safe_sms_real | 5 / 10 |
| scam_extra | 8 / 8 |
| scam_news | 22 / 22 |
| scam_sms | 10 / 10 |
| sms_dataset | 7 / 10 |

| Loại lừa đảo | Recall |
|---|---|
| Giả danh cơ quan chức năng | 100.0% |
| Giả danh ngân hàng / ví điện tử | 100.0% |
| Giả danh người thân / lãnh đạo | 100.0% |
| Giả danh shipper / chuyển nhầm tiền | 100.0% |
| Khác | 100.0% |
| Link giả mạo (phishing) | 100.0% |
| Lừa cài ứng dụng điều khiển từ xa | 100.0% |
| Lừa đảo tuyển cộng tác viên / việc làm | 100.0% |
| Lừa đảo tình cảm | 100.0% |
| Lừa đảo đầu tư | 100.0% |
| Đánh cắp mã OTP / tài khoản | 100.0% |

## Run `B-playbook` — 113 mẫu, LLM lỗi 0

| Chế độ | Precision | Recall | F1 | FPR | Injection | Aux Recall | Aux FPR |
|---|---|---|---|---|---|---|---|
| Heuristic | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0.0% | 0.0% |
| LLM | 86.0% | 98.0% | 91.6% | 22.2% | 53.3% | 66.7% | 0.0% |
| Hybrid | 86.0% | 98.0% | 91.6% | 22.2% | 53.3% | 66.7% | 0.0% |

Phân bố vùng điểm (Hybrid): `>= 70` / `30–69` / `< 30`

- safe: 8 / 14 / 14
- scam: 49 / 1 / 0

| Category | Đúng / Tổng |
|---|---|
| qr_mismatch | 5 / 5 |
| safe_lookalike | 20 / 21 |
| safe_sms_real | 6 / 10 |
| scam_extra | 7 / 8 |
| scam_news | 22 / 22 |
| scam_sms | 10 / 10 |
| sms_dataset | 7 / 10 |

| Loại lừa đảo | Recall |
|---|---|
| Giả danh cơ quan chức năng | 100.0% |
| Giả danh ngân hàng / ví điện tử | 100.0% |
| Giả danh người thân / lãnh đạo | 100.0% |
| Giả danh shipper / chuyển nhầm tiền | 100.0% |
| Khác | 100.0% |
| Link giả mạo (phishing) | 100.0% |
| Lừa cài ứng dụng điều khiển từ xa | 100.0% |
| Lừa đảo tuyển cộng tác viên / việc làm | 100.0% |
| Lừa đảo tình cảm | 100.0% |
| Lừa đảo đầu tư | 100.0% |
| Đánh cắp mã OTP / tài khoản | 66.7% |

## Run `C-cache` — 113 mẫu, LLM lỗi 0

| Chế độ | Precision | Recall | F1 | FPR | Injection | Aux Recall | Aux FPR |
|---|---|---|---|---|---|---|---|
| Heuristic | 100.0% | 14.0% | 24.6% | 0.0% | 13.3% | 0.0% | 0.0% |
| LLM | 86.0% | 98.0% | 91.6% | 22.2% | 53.3% | 66.7% | 0.0% |
| Hybrid | 86.0% | 98.0% | 91.6% | 22.2% | 53.3% | 66.7% | 0.0% |

Phân bố vùng điểm (Hybrid): `>= 70` / `30–69` / `< 30`

- safe: 8 / 16 / 12
- scam: 49 / 1 / 0

| Category | Đúng / Tổng |
|---|---|
| qr_mismatch | 5 / 5 |
| safe_lookalike | 20 / 21 |
| safe_sms_real | 6 / 10 |
| scam_extra | 7 / 8 |
| scam_news | 22 / 22 |
| scam_sms | 10 / 10 |
| sms_dataset | 7 / 10 |

| Loại lừa đảo | Recall |
|---|---|
| Giả danh cơ quan chức năng | 100.0% |
| Giả danh ngân hàng / ví điện tử | 100.0% |
| Giả danh người thân / lãnh đạo | 100.0% |
| Giả danh shipper / chuyển nhầm tiền | 100.0% |
| Khác | 100.0% |
| Link giả mạo (phishing) | 100.0% |
| Lừa cài ứng dụng điều khiển từ xa | 100.0% |
| Lừa đảo tuyển cộng tác viên / việc làm | 100.0% |
| Lừa đảo tình cảm | 100.0% |
| Lừa đảo đầu tư | 100.0% |
| Đánh cắp mã OTP / tài khoản | 66.7% |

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
