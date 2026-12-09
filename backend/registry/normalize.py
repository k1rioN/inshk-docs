"""Нормализация ФИО, школ и классов — основа правила дублей (Кр. 1)."""

import datetime
import re

YO = str.maketrans({"ё": "е", "Ё": "Е"})
# Латиница, похожая на кириллицу, в буквах классов: «10A» → «10А».
LOOKALIKE = str.maketrans("ABCEHKMOPTXY", "АВСЕНКМОРТХУ")


def spaces(value) -> str:
    return re.sub(r"\s+", " ", str(value or "").replace(" ", " ")).strip()


def cap(word: str) -> str:
    """«петрова-водкина» → «Петрова-Водкина»."""
    return "-".join(p[:1].upper() + p[1:].lower() for p in word.split("-"))


def split_fio(raw: str) -> tuple[str, str, str]:
    parts = spaces(raw).split(" ")
    parts = [cap(p) for p in parts if p]
    if not parts:
        return "", "", ""
    return parts[0], parts[1] if len(parts) > 1 else "", " ".join(parts[2:])


def fio_key(last: str, first: str, middle: str = "") -> str:
    return " ".join(spaces(x) for x in (last, first, middle) if spaces(x)).lower().translate(YO)


def school_key(name: str) -> str:
    """«ГБОУ Школа № 1535» и «гбоу школа №1535» — одна школа."""
    s = spaces(name).lower().translate(YO)
    s = re.sub(r"[«»\"“”„']", "", s)
    s = re.sub(r"№\s*", "№", s)
    s = re.sub(r"\bn\s*(?=\d)", "№", s)
    return spaces(s)


def school_display(name: str) -> str:
    s = spaces(name)
    return re.sub(r"№\s*", "№ ", s)


def norm_class(raw) -> str | None:
    """«10 а», «10-А», «10a класс» → «10А»; пусто → ""; не распознано → None."""
    s = spaces(raw).upper().translate(YO).translate(LOOKALIKE)
    if not s:
        return ""
    s = re.sub(r"\s*(КЛАСС|КЛ\.?)$", "", s)
    m = re.fullmatch(r"(\d{1,2})\s*[-–]?\s*([А-Я]?)", s)
    if not m or not 1 <= int(m.group(1)) <= 11:
        return None
    return f"{int(m.group(1))}{m.group(2)}"


def parse_date(value) -> datetime.date | None | bool:
    """Дата из Excel или строки «дд.мм.гггг». Пусто → None, ошибка → False."""
    if value in (None, ""):
        return None
    if isinstance(value, datetime.datetime):
        return value.date()
    if isinstance(value, datetime.date):
        return value
    s = spaces(value)
    for fmt in ("%d.%m.%Y", "%Y-%m-%d", "%d.%m.%y", "%d/%m/%Y"):
        try:
            return datetime.datetime.strptime(s, fmt).date()
        except ValueError:
            continue
    return False
