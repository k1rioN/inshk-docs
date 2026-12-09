"""Демо-данные реестра для показа: участники, импорт на проверку, ID, выданные документы.

    python manage.py demo_registry

Сначала, если нужно, вызывает seed_demo планировщика (аудитории, мастер-классы, «День инженера»).
Повторный запуск ничего не дублирует. Только для демонстрационного стенда — не для боевой базы.
"""

from pathlib import Path

from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction

from planner.models import Event
from registry import identifiers, importer
from registry.models import ImportBatch, IssuedDocument, Participation

DEMO = Path(__file__).resolve().parents[2] / "demo"
DAY1 = "День инженера — участники.csv"
DAY2 = "Олимпиада, второй поток.csv"


def _batch(name: str, event) -> ImportBatch:
    columns, rows = importer.parse(name, (DEMO / name).read_bytes())
    return ImportBatch.objects.create(file_name=name, event=event, columns=columns, rows=rows)


class Command(BaseCommand):
    help = "Заполняет реестр участников демонстрационными данными (для показа и защиты)."

    @transaction.atomic
    def handle(self, *args, **opts):
        event = Event.objects.filter(title="День инженера").first()
        if event is None:
            call_command("seed_demo", stdout=self.stdout)
            event = Event.objects.get(title="День инженера")

        if ImportBatch.objects.filter(file_name=DAY1).exists():
            self.stdout.write("Демо-реестр уже заполнен — пропускаю.")
            return

        first = _batch(DAY1, event)
        stats = importer.apply(first)
        self.stdout.write(f"Импорт «{DAY1}»: новых {stats['created']}, пропущено {stats['skipped']}.")

        parts = list(Participation.objects.filter(event=event).select_related("participant"))
        people = [p.participant for p in parts]
        self.stdout.write(f"Выдано идентификаторов: {identifiers.issue(people)}.")

        # Дипломы победителям и призёрам — как будто их уже напечатали.
        issued = 0
        for p in parts:
            award = (p.award or "").lower()
            kind = "winner" if "побед" in award else "prizer" if "приз" in award else None
            if kind:
                IssuedDocument.objects.create(participant=p.participant, event=event, kind=kind, template="winner1" if kind == "winner" else "prizer", award=p.award)
                issued += 1
        self.stdout.write(f"В реестр документов записано: {issued}.")

        # Второй файл оставляем в предпросмотре: на нём видно ошибки, дубликаты и строки на проверку.
        _batch(DAY2, None)
        self.stdout.write(f"Импорт «{DAY2}» загружен и ждёт проверки в разделе «Импорт участников».")
        self.stdout.write(self.style.SUCCESS("Готово."))
