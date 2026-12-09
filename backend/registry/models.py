"""Реестр участников (Кр. 1), идентификаторы (Кр. 4) и выданные документы (Кр. 2).

Школы и мероприятия — из справочников планировщика (planner.School, planner.Event).
"""

from django.conf import settings
from django.db import models

from planner.models import Event, School


class Participant(models.Model):
    last_name = models.CharField("фамилия", max_length=100)
    first_name = models.CharField("имя", max_length=100)
    middle_name = models.CharField("отчество", max_length=100, blank=True)
    # Правило дублей (решение команды): один человек = нормализованное ФИО + школа.
    fio_key = models.CharField("ФИО для сравнения", max_length=310, db_index=True, editable=False)
    school = models.ForeignKey(School, models.PROTECT, related_name="participants", verbose_name="школа")
    school_class = models.CharField("класс", max_length=10, blank=True)
    birth_date = models.DateField("дата рождения", null=True, blank=True)
    # Идентификаторы выдаются по запросу; повторный запрос возвращает прежние.
    login = models.CharField("логин", max_length=64, unique=True, null=True, blank=True)
    code = models.CharField("обезличенный код", max_length=16, unique=True, null=True, blank=True)
    ids_issued_at = models.DateTimeField("ID выданы", null=True, blank=True)
    # Класс в новом файле не совпал с базой — человека не дублируем, а просим оператора проверить.
    needs_review = models.BooleanField("нужна проверка", default=False)
    review_note = models.CharField("что проверить", max_length=255, blank=True)
    created_at = models.DateTimeField("создан", auto_now_add=True)
    updated_at = models.DateTimeField("изменён", auto_now=True)

    class Meta:
        db_table = "participant"
        verbose_name = "участник"
        verbose_name_plural = "участники"
        ordering = ["last_name", "first_name", "middle_name", "id"]
        constraints = [models.UniqueConstraint(fields=["fio_key", "school"], name="participant_fio_school_uniq")]

    def __str__(self):
        return self.full_name

    @property
    def full_name(self):
        return " ".join(p for p in (self.last_name, self.first_name, self.middle_name) if p)

    def save(self, *args, **kwargs):
        from .normalize import fio_key

        self.fio_key = fio_key(self.last_name, self.first_name, self.middle_name)
        super().save(*args, **kwargs)


class Participation(models.Model):
    """Участие в мероприятии: команда, тематика, результат — то, что печатается в дипломе."""

    participant = models.ForeignKey(Participant, models.CASCADE, related_name="participations", verbose_name="участник")
    event = models.ForeignKey(Event, models.CASCADE, related_name="participations", verbose_name="мероприятие")
    team = models.CharField("команда", max_length=255, blank=True)
    theme = models.CharField("тематика", max_length=255, blank=True)
    award = models.CharField("награда", max_length=100, blank=True)
    score = models.CharField("баллы", max_length=50, blank=True)
    mentor = models.CharField("наставник", max_length=255, blank=True)

    class Meta:
        db_table = "participation"
        verbose_name = "участие"
        verbose_name_plural = "участие в мероприятиях"
        ordering = ["event__date", "participant__last_name"]
        constraints = [models.UniqueConstraint(fields=["participant", "event"], name="participation_uniq")]

    def __str__(self):
        return f"{self.participant} — {self.event}"


class ImportBatch(models.Model):
    """Загрузка таблицы: сначала предпросмотр, потом применение. Хранит разобранные строки."""

    class Status(models.TextChoices):
        PREVIEW = "preview", "предпросмотр"
        APPLIED = "applied", "применён"
        CANCELLED = "cancelled", "отменён"

    created_at = models.DateTimeField("загружен", auto_now_add=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, models.SET_NULL, null=True, related_name="+", verbose_name="кто загрузил")
    file_name = models.CharField("файл", max_length=255)
    event = models.ForeignKey(Event, models.SET_NULL, null=True, blank=True, related_name="+", verbose_name="мероприятие")
    status = models.CharField("статус", max_length=10, choices=Status.choices, default=Status.PREVIEW)
    columns = models.JSONField("распознанные колонки", default=dict)
    rows = models.JSONField("строки", default=list)
    stats = models.JSONField("итог", default=dict, blank=True)
    applied_at = models.DateTimeField("применён", null=True, blank=True)

    class Meta:
        db_table = "import_batch"
        verbose_name = "импорт"
        verbose_name_plural = "импорты"
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.file_name} ({self.created_at:%d.%m.%Y %H:%M})"


class IssuedDocument(models.Model):
    """Реестр выданных дипломов и сертификатов: номер, кому, за что, кто выдал."""

    class Kind(models.TextChoices):
        WINNER = "winner", "диплом победителя"
        PRIZER = "prizer", "диплом призёра"
        PART = "part", "сертификат участника"

    number = models.CharField("номер", max_length=32, unique=True, blank=True)
    participant = models.ForeignKey(Participant, models.PROTECT, related_name="documents", verbose_name="участник")
    event = models.ForeignKey(Event, models.PROTECT, null=True, blank=True, related_name="+", verbose_name="мероприятие")
    kind = models.CharField("вид", max_length=10, choices=Kind.choices)
    template = models.CharField("шаблон", max_length=40, blank=True)
    award = models.CharField("награда", max_length=100, blank=True)
    issued_at = models.DateTimeField("выдан", auto_now_add=True)
    issued_by = models.ForeignKey(settings.AUTH_USER_MODEL, models.SET_NULL, null=True, related_name="+", verbose_name="кто выдал")

    class Meta:
        db_table = "issued_document"
        verbose_name = "выданный документ"
        verbose_name_plural = "выданные документы"
        ordering = ["-issued_at", "-id"]

    def __str__(self):
        return f"{self.number} — {self.participant}"

    def save(self, *args, **kwargs):
        super().save(*args, **kwargs)
        if not self.number:
            # Номер из первичного ключа: уникален без отдельного счётчика.
            self.number = f"ИШ-{self.issued_at:%Y}-{self.pk:06d}"
            super().save(update_fields=["number"])
