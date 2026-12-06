from datetime import date

from core.academic import period_label, semester_label, semester_number


def test_semester_starts_in_july_of_angkatan_six_months_each():
    nov_2026 = date(2026, 11, 29)
    assert semester_number(2025, nov_2026) == 3  # Jul 2025 → 16 bulan
    assert semester_number(2026, nov_2026) == 1  # Jul 2026 → 4 bulan
    assert semester_number(2024, nov_2026) == 5
    assert semester_number(2026, date(2026, 7, 1)) == 1
    assert semester_number(2025, date(2025, 12, 31)) == 1
    assert semester_number(2025, date(2026, 1, 1)) == 2
    assert semester_number(2027, nov_2026) == 1  # belum mulai kuliah → tetap semester 1
    assert semester_number(None, nov_2026) is None
    assert semester_label(2025, nov_2026) == "Semester 3"
    assert semester_label(None, nov_2026) == "Semester 3"  # fallback SEMESTER env


def test_period_label():
    assert period_label(date(2026, 11, 29)) == "Gasal 2026/2027"
    assert period_label(date(2027, 3, 1)) == "Genap 2026/2027"


def test_me_exposes_semester(client):
    me = client.get("/api/me").json()
    assert me["semesterLabel"].startswith("Semester ") and me["periodLabel"]
    # demo Nadia = angkatan 2025
    client.put("/api/profile", json={"name": "Nadia Rahma", "handle": "nadia", "angkatan": 2026})
    assert client.get("/api/me").json()["semester"] >= 1
