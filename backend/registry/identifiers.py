"""Идентификаторы участника (Кр. 4).

Логин — алгоритм сервиса school-logins без изменений: транслит фамилии + инициалы,
при совпадении — числовой суффикс (ivanov.ii, ivanov.ii2). Логин содержит фамилию,
поэтому для обезличенных выгрузок — отдельный случайный код ES-XXXXX.
"""

import secrets

from django.db import transaction
from django.db.models import Q
from django.utils import timezone

TRANSLIT = {
    "а": "a", "б": "b", "в": "v", "г": "g", "д": "d", "е": "e", "ё": "e", "ж": "zh", "з": "z",
    "и": "i", "й": "y", "к": "k", "л": "l", "м": "m", "н": "n", "о": "o", "п": "p", "р": "r",
    "с": "s", "т": "t", "у": "u", "ф": "f", "х": "h", "ц": "c", "ч": "ch", "ш": "sh", "щ": "sch",
    "ъ": "", "ы": "y", "ь": "", "э": "e", "ю": "yu", "я": "ya",
}
# Без 0/O, 1/I/L — код читают вслух и переписывают с бумаги.
CODE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
CODE_LENGTH = 5


def translit(text: str) -> str:
    out = []
    for ch in text or "":
        mapped = TRANSLIT.get(ch.lower())
        if mapped is None:
            out.append(ch if ch.isascii() and ch.isalnum() else "")
        else:
            out.append(mapped)
    return "".join(out)


def base_login(last: str, first: str, middle: str = "") -> str:
    base = "".join(c for c in translit(last).lower() if "a" <= c <= "z") or "user"
    initials = (translit(first)[:1] + translit(middle)[:1]).lower()
    return f"{base}.{initials}" if initials else base


def new_code() -> str:
    return "ES-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(CODE_LENGTH))


@transaction.atomic
def issue(participants):
    """Выдаёт логин и код тем, у кого их нет. Возвращает число выданных."""
    from .models import Participant

    ids = [p.pk for p in participants]
    # Блокировка: два оператора одновременно не выдадут один логин.
    todo = list(
        Participant.objects.select_for_update().filter(pk__in=ids).filter(Q(login__isnull=True) | Q(code__isnull=True))
    )
    if not todo:
        return 0
    taken_logins = set(Participant.objects.exclude(login__isnull=True).values_list("login", flat=True))
    taken_codes = set(Participant.objects.exclude(code__isnull=True).values_list("code", flat=True))
    now = timezone.now()
    for p in sorted(todo, key=lambda x: x.pk):
        if not p.login:
            base = base_login(p.last_name, p.first_name, p.middle_name)
            candidate, n = base, 1
            while candidate in taken_logins:
                n += 1
                candidate = f"{base}{n}"
            p.login = candidate
            taken_logins.add(candidate)
        if not p.code:
            code = new_code()
            while code in taken_codes:
                code = new_code()
            p.code = code
            taken_codes.add(code)
        p.ids_issued_at = now
    Participant.objects.bulk_update(todo, ["login", "code", "ids_issued_at"])
    return len(todo)
