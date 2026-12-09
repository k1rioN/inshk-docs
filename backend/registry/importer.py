"""Импорт таблицы участников в два шага: разбор → предпросмотр → применение (Кр. 1).

Правило дублей: один человек = нормализованное ФИО + школа. Класс, отличный от базы,
не создаёт нового человека — строка помечается для проверки оператором.
Повторный импорт того же файла даёт 0 новых записей.
"""

import csv
import io

from django.db import transaction
from django.utils import timezone

from planner.models import School

from .models import ImportBatch, Participant, Participation
from .normalize import fio_key, norm_class, parse_date, school_display, school_key, spaces, split_fio

MAX_ROWS = 5000

# Заголовок колонки (без регистра, «ё», «_») → поле.
HEADERS = {
    "fio": ["фио", "ф.и.о.", "ф.и.о", "фамилия имя отчество", "участник", "ученик", "обучающийся", "имя участника"],
    "last_name": ["фамилия"],
    "first_name": ["имя"],
    "middle_name": ["отчество"],
    "school": ["школа", "оу", "образовательная организация", "учебное заведение", "организация", "школа участника"],
    "school_class": ["класс", "класс участника"],
    "birth_date": ["дата рождения", "др"],
    "team": ["команда", "название команды"],
    "theme": ["тематика", "направление", "трек"],
    "award": ["статус награда", "награда", "статус", "диплом"],
    "score": ["баллы", "балл", "итоговый балл", "сумма баллов"],
    "mentor": ["наставник", "руководитель", "педагог"],
}
PARTICIPATION_FIELDS = ("team", "theme", "award", "score", "mentor")


class ImportError_(Exception):
    """Файл не читается или в нём нет нужных колонок."""


def _header(value) -> str:
    return spaces(str(value or "").replace("_", " ")).lower().replace("ё", "е").rstrip(":*")


def read_table(name: str, content: bytes) -> list[list]:
    lower = name.lower()
    if lower.endswith((".xlsx", ".xlsm")):
        from openpyxl import load_workbook

        try:
            wb = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        except Exception as exc:  # битый или не-xlsx файл
            raise ImportError_("Не удалось открыть файл Excel. Сохраните его как .xlsx и загрузите снова.") from exc
        ws = wb.active
        return [list(r) for r in ws.iter_rows(values_only=True)]
    if lower.endswith((".csv", ".txt")):
        for enc in ("utf-8-sig", "cp1251"):
            try:
                text = content.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        else:
            raise ImportError_("Не удалось прочитать CSV: неизвестная кодировка.")
        try:
            dialect = csv.Sniffer().sniff(text[:4096], delimiters=";,\t")
        except csv.Error:
            dialect = csv.excel
            dialect.delimiter = ";"
        return [row for row in csv.reader(io.StringIO(text), dialect)]
    raise ImportError_("Поддерживаются файлы .xlsx и .csv.")


def detect_columns(table: list[list]) -> tuple[int, dict[str, int]]:
    """Ищет строку заголовков в первых 10 строках. Возвращает (номер строки, поле → колонка)."""
    for idx, row in enumerate(table[:10]):
        found = {}
        for col, cell in enumerate(row):
            h = _header(cell)
            for field, names in HEADERS.items():
                if field not in found and h in names:
                    found[field] = col
        has_name = "fio" in found or ("last_name" in found and "first_name" in found)
        if has_name and "school" in found:
            return idx, found
    raise ImportError_(
        "Не найдены колонки «ФИО» (или «Фамилия» и «Имя») и «Школа». Проверьте первую строку таблицы."
    )


def parse(name: str, content: bytes) -> tuple[dict, list[dict]]:
    table = read_table(name, content)
    header_idx, cols = detect_columns(table)
    rows = []
    for offset, raw in enumerate(table[header_idx + 1 :], start=header_idx + 2):
        def cell(field):
            col = cols.get(field)
            return raw[col] if col is not None and col < len(raw) else None

        if not any(spaces(v) for v in raw):
            continue
        if "fio" in cols:
            last, first, middle = split_fio(cell("fio"))
        else:
            last, first, middle = (split_fio(cell(f))[0] for f in ("last_name", "first_name", "middle_name"))
        birth = parse_date(cell("birth_date"))
        row = {
            "row": offset,
            "last_name": last,
            "first_name": first,
            "middle_name": middle,
            "school": school_display(cell("school")),
            "school_class_raw": spaces(cell("school_class")),
            "birth_date": birth.isoformat() if birth else ("bad" if birth is False else None),
        }
        for f in PARTICIPATION_FIELDS:
            row[f] = spaces(cell(f))
        rows.append(row)
        if len(rows) > MAX_ROWS:
            raise ImportError_(f"В файле больше {MAX_ROWS} строк — разделите его на части.")
    if not rows:
        raise ImportError_("В таблице нет строк с участниками.")
    return {k: v for k, v in cols.items()}, rows


def classify(rows: list[dict]) -> tuple[list[dict], dict]:
    """Сверяет строки с базой и между собой. Не меняет базу."""
    schools = {school_key(s.name): s for s in School.objects.all()}
    keys = {}
    out = []
    for r in rows:
        res = dict(r)
        res.update(status="new", message="", participant_id=None, school_id=None, school_new=False)
        klass = norm_class(r["school_class_raw"])
        res["school_class"] = klass or ""
        problems = []
        if not r["last_name"] or not r["first_name"]:
            problems.append("нужны хотя бы фамилия и имя")
        if not r["school"]:
            problems.append("не указана школа")
        if klass is None:
            problems.append(f"класс «{r['school_class_raw']}» не распознан")
        if r["birth_date"] == "bad":
            problems.append("дата рождения не распознана")
        if problems:
            res.update(status="error", message="; ".join(problems).capitalize() + ".")
            out.append(res)
            continue
        skey = school_key(r["school"])
        school = schools.get(skey)
        res["school_id"] = school.pk if school else None
        res["school_new"] = school is None
        key = (fio_key(r["last_name"], r["first_name"], r["middle_name"]), skey)
        if key in keys:
            res.update(status="duplicate", message=f"Повтор строки {keys[key]} — пропущена.")
            out.append(res)
            continue
        keys[key] = r["row"]
        existing = (
            Participant.objects.filter(fio_key=key[0], school=school).first() if school is not None else None
        )
        if existing is not None:
            res["participant_id"] = existing.pk
            if klass and existing.school_class and klass != existing.school_class:
                res.update(
                    status="review",
                    message=f"Уже есть в базе с классом {existing.school_class}, в файле — {klass}. Отмечен для проверки.",
                )
            else:
                res.update(status="existing", message="Уже есть в базе — новая запись не создаётся.")
        out.append(res)
    stats = {s: sum(1 for r in out if r["status"] == s) for s in ("new", "existing", "review", "duplicate", "error")}
    stats["total"] = len(out)
    stats["new_schools"] = len({school_key(r["school"]) for r in out if r.get("school_new") and r["status"] != "error"})
    return out, stats


@transaction.atomic
def apply(batch: ImportBatch) -> dict:
    """Применяет импорт. Строки пересверяются с базой в момент применения."""
    rows, _ = classify(batch.rows)
    created = updated = flagged = participations = new_schools = 0
    schools: dict[str, School] = {}
    for r in rows:
        if r["status"] in ("error", "duplicate"):
            continue
        skey = school_key(r["school"])
        school = schools.get(skey)
        if school is None:
            school = School.objects.filter(pk=r["school_id"]).first() if r["school_id"] else None
            if school is None:
                school = School.objects.create(name=r["school"])
                new_schools += 1
            schools[skey] = school
        participant = Participant.objects.filter(pk=r["participant_id"]).first() if r["participant_id"] else None
        if participant is None:
            participant = Participant.objects.create(
                last_name=r["last_name"],
                first_name=r["first_name"],
                middle_name=r["middle_name"],
                school=school,
                school_class=r["school_class"],
                birth_date=r["birth_date"] or None,
            )
            created += 1
        else:
            changed = []
            if r["status"] == "review":
                participant.needs_review = True
                participant.review_note = r["message"][:255]
                changed += ["needs_review", "review_note"]
                flagged += 1
            elif r["school_class"] and not participant.school_class:
                participant.school_class = r["school_class"]
                changed.append("school_class")
            if r["birth_date"] and not participant.birth_date:
                participant.birth_date = r["birth_date"]
                changed.append("birth_date")
            if changed:
                participant.save()
                updated += 1
        if batch.event_id:
            values = {f: r[f] for f in PARTICIPATION_FIELDS if r[f]}
            part, made = Participation.objects.get_or_create(participant=participant, event_id=batch.event_id, defaults=values)
            if not made and values:
                for f, v in values.items():
                    setattr(part, f, v)
                part.save()
            participations += 1
    stats = {
        "created": created,
        "updated": updated,
        "review": flagged,
        "participations": participations,
        "skipped": sum(1 for r in rows if r["status"] in ("error", "duplicate")),
        "schools_created": new_schools,
    }
    batch.status = ImportBatch.Status.APPLIED
    batch.applied_at = timezone.now()
    batch.stats = stats
    batch.save(update_fields=["status", "applied_at", "stats"])
    return stats
