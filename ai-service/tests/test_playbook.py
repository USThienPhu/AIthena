import re
from pathlib import Path

from prompt_builder import PLAYBOOK_FOOTER, PLAYBOOK_HEADER, SYSTEM_PROMPT, load_playbook, system_prompt

ROOT = Path(__file__).resolve().parent.parent
FIELDS = ["- Câu nói điển hình:", "- Dấu hiệu:", "- Phân biệt với trường hợp thật:", "- Nguồn:"]


def section_urls(title):
    text = (ROOT / "data" / "SOURCES.md").read_text(encoding="utf-8")
    body = text.split(title, 1)[1].split("\n## ", 1)[0]
    return set(re.findall(r"https?://[^\s|)`]+", body))


def entries():
    return [e for e in re.split(r"\n(?=## \[PB-\d+\])", load_playbook()) if e.startswith("## [PB-")]


def test_so_tay_co_15_den_25_muc_moi_muc_du_4_truong():
    es = entries()
    assert 15 <= len(es) <= 25
    for e in es:
        for f in FIELDS:
            assert f in e, (e.splitlines()[0], f)


def test_nguon_chi_thuoc_nhom_b_khong_thuoc_nhom_a():
    group_a, group_b = section_urls("## 2. NHÓM A"), section_urls("## 3. NHÓM B")
    assert group_a and group_b and not (group_a & group_b)
    used = set(re.findall(r"https?://[^\s,;)]+", load_playbook()))
    assert used, "sổ tay phải ghi nguồn"
    assert used <= group_b, used - group_b
    assert not (used & group_a)


def test_khong_dung_luat_tuyet_doi_theo_kenh_lien_lac():
    assert "không làm việc qua" not in load_playbook().lower()


def test_system_prompt_bat_tat_so_tay():
    assert system_prompt(False) == SYSTEM_PROMPT
    on = system_prompt(True)
    assert on.startswith(SYSTEM_PROMPT)
    assert PLAYBOOK_HEADER in on and on.rstrip().endswith(PLAYBOOK_FOOTER)
    assert "[PB-01]" in on


def _slug_words(url):
    slug = url.rstrip("/").split("/")[-1]
    slug = re.sub(r"-\d{6,}.*$", "", slug)
    return {w for w in re.split(r"[-_.]", slug.lower()) if len(w) > 1 and not w.isdigit()}


def test_khong_co_bai_dang_lai_giua_nhom_a_va_nhom_b():
    group_a, group_b = section_urls("## 2. NHÓM A"), section_urls("## 3. NHÓM B")
    for a in group_a:
        for b in group_b:
            wa, wb = _slug_words(a), _slug_words(b)
            similarity = len(wa & wb) / len(wa | wb) if wa and wb else 0
            assert similarity < 0.6, f"cùng một bài đăng lại: {a} ~ {b}"
