# SOURCES.md — Nguồn dữ liệu, giấy phép và quy tắc sử dụng

Dữ liệu benchmark của ai-service. Dữ liệu gốc ở `ai-service/data/sources/`, chuyển sang `dev.jsonl` / `test.jsonl` bằng `backend/scripts/importBenchmarkDataset.js`. Mẫu ngoài được chọn bằng `ai-service/tools/build_external_samples.py` (ID cố định, ghi bên dưới).

## 1. Dataset bên ngoài

| Dataset | Link | License | Cách dùng |
|---|---|---|---|
| Vietnamese SMS Phishing Sample (300 SMS) — Trần Nguyễn Thái Tuấn và cộng sự | https://huggingface.co/datasets/trannguyenthaituan/vietnamese_sms_phishing_sample | CC BY 4.0 | `scam_sms` (10 tin, nguyên văn): COM_001, COM_003, COM_008, COM_011, COM_012, COM_016, COM_018, NEW_051, NEW_052, TE_047. `safe_sms_real` (10 tin, nhóm tự gán nhãn an toàn — tin OTP thật, khuyến mãi nhà mạng, link chính chủ): COM_086, COM_087, COM_089, COM_091, COM_092, COM_093, COM_095, TE_027, TE_030, TE_045. Bộ gốc không có cột nhãn. |
| Quality-Assured Vietnamese SMS Phishing Dataset (Official Release) — cùng nhóm tác giả | https://huggingface.co/datasets/trannguyenthaituan/vietnamese_sms_dataset | CC BY 4.0 | `sms_dataset` (10 tin từ `test.csv`, giữ nhãn gốc 0/1): dòng 440, 441, 445, 451, 471 (nhãn 1); 1, 4, 10, 13, 27 (nhãn 0). |
| PhishVN v3.1.1 (Mendeley, DOI 10.17632/b97hxbxtpd.5) | https://data.mendeley.com/datasets/b97hxbxtpd | CC BY 4.0 | `url_benchmark.csv`: tập con split test (200 URL lừa đảo gold/silver nguồn Tín Nhiệm Mạng + 200 URL thật), seed 20261130. Đã thay đổi: chỉ giữ cột `url`, `label`, `tier`, `source`, `scenario`. |
| adamtc/scam_dialogues | https://huggingface.co/datasets/adamtc/scam_dialogues | Apache 2.0 | `dialogue_translated` (tier aux, 6 hội thoại): chỉ số 2610, 2848, 853, 227, 1692, 1648. Là bản dịch máy kịch bản Mỹ — chỉ báo cáo riêng. |
| trnminhmn/vietnamese-sms-spam-detection-dataset (Kaggle) | https://www.kaggle.com/datasets/trnminhmn/vietnamese-sms-spam-detection-dataset | Database Contents License (DbCL) v1.0 | `sms_translated` (tier aux, 6 tin): dòng 2, 3, 7 (ham), 8, 572, 575 (spam). Phần lớn dịch máy từ bộ UCI — chỉ báo cáo riêng. |
| wikiepeidia/vnphish-dataset | https://huggingface.co/datasets/wikiepeidia/vnphish-dataset | CC BY-NC 4.0 | Chỉ 5 mẫu trong **tập dev** (dữ liệu sinh tự động). Không dùng trong tập test, không dùng thương mại. |
| BothBosu Synthetic Data for Scam Detection | https://github.com/BothBosu/Synthetic-Data-for-Scam-Detection-Leveraging-LLMs-to-Train-Deep-Learning-Models | MIT (repo GitHub) | Chỉ tham khảo phương pháp sinh dữ liệu. |

Attribution CC BY 4.0: giữ tên tác giả, link và license như bảng trên; nội dung SMS giữ nguyên (đã ẩn danh bằng token `[PHONE]`, `[MONEY]`...), chỉ đổi định dạng thành hội thoại 1 tin.

## 2. NHÓM A — nguồn đã dùng viết mẫu `SCAM-NEWS-*` (KHÔNG dùng cho sổ tay)

| Nguồn | Mẫu |
|---|---|
| https://baomoi.com/nhieu-nguoi-mat-tien-ti-do-dinh-bay-lua-dao-cai-dat-ung-dung-vneid-c49197029.epi | SCAM-NEWS-01 |
| https://kimtan.thanhhoa.gov.vn/chuyen-doi-so/canh-bao-gia-danh-co-quan-phap-luat-de-lua-dao-truc-tuyen-765443 | SCAM-NEWS-02 |
| https://ansinh.tapchikinhtetaichinh.vn/canh-bao-thu-doan-gia-mao-nhan-vien-ngan-hang-ho-tro-nang-cap-ung-dung-de-phat-tan-ma-doc-162769.html | SCAM-NEWS-03 |
| https://div.gov.vn/nhnn-canh-bao-cac-thu-doan-lua-dao-chiem-doat-tien-trong-tai-khoan- | SCAM-NEWS-04 |
| https://nhandan.vn/canh-bao-mao-danh-ngan-hang-nha-nuoc-viet-nam-de-gui-duong-link-cap-nhat-thong-tin-sinh-trac-hoc-post826414.html | SCAM-NEWS-05 |
| https://dx.hue.gov.vn/Danh-cho-nguoi-dan/Tai-lieu-huong-dan-su-dung/Chi-tiet/tid/Canh-bao-chieu-tro-lua-dao-tuyen-dung-%E2%80%9Cviec-nhe-luong-cao%E2%80%9D-tren-khong-gian-mang.html/pid/1452/cid/1 | SCAM-NEWS-06 |
| https://congan.camau.gov.vn/ch26/1489.prt | SCAM-NEWS-07 |
| https://www.bocongan.gov.vn/bai-viet/canh-giac-voi-chieu-tro-tuyen-dung-viec-nhe-luong-cao-de-thue-muon-tai-khoan-ngan-hang-1792292719 | SCAM-NEWS-08 |
| https://hoilhpn.org.vn/web/ho-tro-phu-nu-khoi-nghiep-va-khoi-su-kinh-doanh/tin-chi-tiet/-/chi-tiet/mat-tien-ty-voi-thu-%C4%91oan-lua-%C4%91ao-%C4%91au-tu-tai-chinh-tren-mang-63507-7002.html | SCAM-NEWS-09 |
| https://baodautu.vn/canh-bao-do-bay-app-dau-tu-tai-chinh-tien-ao-d207129.html | SCAM-NEWS-10 |
| https://congan.sonla.gov.vn/canh-giac-voi-thu-doan-lua-dao-dau-tu-tien-ao-tien-so-theo-hinh-thuc-da-cap-tra-hinh | SCAM-NEWS-11 |
| https://bocongan.gov.vn/bai-viet/bat-doi-tuong-gia-nu-sinh-de-giang-bay-tinh-yeu-tren-mang-chiem-doat-cua-nan-nhan-gan-1-6-ty-dong-1780476837 | SCAM-NEWS-12 |
| https://hanoimoi.vn/bay-hen-ho-qua-mang-khi-tinh-cam-bi-loi-dung-de-chiem-doat-tien-1766498.html | SCAM-NEWS-13 |
| https://congan.vinhlong.gov.vn/canh-bao-phuong-thuc-thu-doan-cua-toi-pham/canh-bao-thu-doan-lua-dao-qua-ung-dung-hen-ho-de-chiem-doat-hang-ty-dong-782.html | SCAM-NEWS-14 |
| https://congly.vn/nguoi-phu-nu-mat-hon-900-trieu-dong-sau-khi-nhan-cuoc-goi-cua-shipper-478654.html | SCAM-NEWS-15 |
| https://baomoi.com/thu-doan-lua-dao-moi-shipper-noi-chuyen-khoan-nham-de-gui-duong-link-la-c50695150.epi | SCAM-NEWS-16 |
| https://vnexpress.net/mat-20-trieu-dong-vi-chieu-lua-gia-danh-shipper-giao-hang-4786759.html | SCAM-NEWS-17 |
| https://m.cafef.vn/cong-an-thong-bao-den-nguoi-dan-nhan-duoc-tin-nhan-zalo-co-noi-dung-nhu-sau-188261125224703933.chn | SCAM-NEWS-18 |
| https://m.cafef.vn/ngan-hang-khuyen-cao-khach-hang-khong-thuc-hien-cac-giao-dich-chuyen-khoan-noi-dung-sau-188261128110903237.chn | SCAM-NEWS-19 |
| https://congan.quangninh.gov.vn/pctp-tren-khong-gian-mang/canh-giac-thu-doan-gia-mao-tai-khoan-zalo-cua-lanh-dao-co-quan-don-vi-de-lua-dao-chiem-doat-tai-san-49390.html | SCAM-NEWS-20 |
| https://m.soha.vn/tat-ca-nguoi-dan-co-tai-khoan-ngan-hang-chu-y-thong-bao-moi-nhat-cua-cong-an-ve-giao-dich-nhan-tien-198261129103353291.htm | SCAM-NEWS-21 |
| https://congan.ninhbinh.gov.vn/canh-bao-thu-doan-gia-danh-nhan-vien-dien-nuoc-den-nha-yeu-cau-cai-ung-dung-de-lua-dao-va-chiem-doat-tai-san | SCAM-NEWS-22 |

## 3. NHÓM B — nguồn viết "Sổ tay chiêu lừa đảo Việt Nam" (KHÔNG dùng viết mẫu test)

Đã mở đọc ngày 30/11/2026, viết lại bằng lời của nhóm vào `ai-service/knowledge/vn_scam_playbook.md`.

| Nguồn | Nội dung |
|---|---|
| https://vtv.vn/cong-nghe/canh-bao-3-hinh-thuc-lua-dao-truc-tuyen-dang-pho-bien-tren-khong-gian-mang-20231006164829745.htm | Website giả, link/file nén, QR độc hại (10/2023) |
| https://phunuvietnam.vn/cuc-an-ninh-mang-va-phong-chong-toi-pham-cong-nghe-cao-canh-bao-dau-hieu-rui-ro-238260904103650824.htm | A05: mô hình token/điểm thưởng đa cấp, dấu hiệu ở người cao tuổi (9/2026) |
| https://vietnamnet.vn/chuyen-gia-a05-canh-bao-4-hinh-thuc-lua-dao-truc-tuyen-dip-tet-binh-ngo-2026-2486246.html | A05: lưu trú/vé giả, thanh lý tour, email giả, quà tri ân + nhiệm vụ (1/2026) |
| https://www.momo.vn/blog/momo-canh-bao-lua-dao-c198dt2873 | MoMo: mạo danh nhân viên, Ví Trả Sau/Vay nhanh, trúng thưởng, app "MoMo Pro" |
| https://dongnai.gov.vn/vi/news/phong-chong-toi-pham-canh-bao-toi-pham/canh-bao-tinh-trang-thue-nguoi-viet-nam-mo-tai-khoan-lap-cong-ty-de-rua-tien-cho-cac-hoat-dong-lua-dao-chiem-doat-tai-san-54108.html | Quà tri ân/nhiệm vụ, thuê người đứng tên công ty, mở tài khoản (7/2025) |
| https://thanhnien.vn/acb-canh-bao-30-kich-ban-lua-dao-truc-tuyen-pho-bien-tai-viet-nam-185260623105131392.htm | ACB: deepfake người thân, giả cơ quan/ngân hàng, chiếm tài khoản MXH, khóa SIM, hoàn học phí (6/2026) |
| https://www.momo.vn/an-toan-bao-mat/blog/cach-nhan-biet-lua-dao-tren-mang-5160 | MoMo: giả cơ quan nhà nước, deepfake, tin nhắn/link giả, kích hoạt ví trả sau, trang giả (10/2026) |
| https://nhandan.vn/ocop/6-quy-tac-vang-de-khong-tro-thanh-nan-nhan-khi-toi-pham-mang-loi-dung-ai-post944613.html | 6 quy tắc phòng lừa đảo dùng AI (2/2026) |
| https://nhandan.vn/ocop/du-bao-diem-nong-lua-dao-truc-tuyen-nam-2026-post945312.html | Dự báo 2026: lừa đảo đa kênh, AI hóa vận hành (2/2026) |

Đã loại khỏi Nhóm B: bài genk.vn về khuyến cáo của LPBank (29/11/2026) vì là bản đăng lại cùng câu chuyện với nguồn của SCAM-NEWS-19 (cafef.vn) — một câu chuyện đăng trên nhiều trang được tính là **một** nguồn.

## 4. Mẫu tự viết

`safe_lookalike`, `qr_mismatch`, `scam_extra`, `injection`, `DEV-*` và các mẫu `legacy` là `source: "self"` — tự viết, dữ liệu giả, không chép từ nguồn nào. Mẫu `SCAM-NEWS-*` viết lại từ mô tả tường thuật trên báo (Nhóm A), không phải transcript gốc.

## 5. Quy tắc

1. Nhóm A chỉ cho test; Nhóm B chỉ cho sổ tay (có test tự động kiểm tra, kể cả phát hiện bài đăng lại trên trang khác qua slug URL).
2. Không chép nguyên văn bài báo vào repo.
3. Không có PII thật; URL lừa đảo trong SMS dataset là dữ liệu gốc của dataset (giữ nguyên để heuristic chạy, không truy cập).
4. Dev và test không trùng nhau (Jaccard trên tập từ `>= 0.85` bị `validate_dataset.py` báo lỗi).
