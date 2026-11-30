# Benchmark tầng URL — PhishVN (CC BY 4.0, tập con split test)

- Recall URL lừa đảo (có ít nhất 1 flag): 9.0% (18/200)
- Tỷ lệ URL thật bị gắn flag: 0.5% (1/200)
- Chỉ heuristic `linkAnalyzer`, không dùng Safe Browsing; hệ thống thật còn có Blacklist và LLM.

| Scenario | Recall |
|---|---|
| bank | 4.2% (1/24) |
| delivery | 0.0% (0/5) |
| ecommerce | 0.0% (0/14) |
| gaming | 0.0% (0/3) |
| gov | 71.4% (5/7) |
| other | 8.3% (12/144) |
| social | 0.0% (0/3) |

| Flag | URL lừa đảo | URL thật |
|---|---|---|
| suspicious_tld | 11 | 0 |
| typosquatting | 7 | 1 |
