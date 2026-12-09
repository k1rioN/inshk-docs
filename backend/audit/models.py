from django.conf import settings
from django.db import models


class Entry(models.Model):
    """Запись журнала: кто, когда и что сделал. Записи только добавляются."""

    created_at = models.DateTimeField("когда", auto_now_add=True, db_index=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, models.SET_NULL, null=True, blank=True, related_name="+", verbose_name="пользователь"
    )
    # Снимок логина: запись остаётся читаемой, даже если пользователя удалят.
    username = models.CharField("логин", max_length=150, blank=True)
    action = models.CharField("действие", max_length=60, db_index=True)
    summary = models.CharField("что сделано", max_length=300)
    object_type = models.CharField("объект", max_length=60, blank=True)
    object_id = models.CharField("id объекта", max_length=64, blank=True)
    data = models.JSONField("подробности", default=dict, blank=True)
    ip = models.GenericIPAddressField("IP", null=True, blank=True)
    # Действие с персональными данными: поиск ФИО по ID, выгрузки, импорт.
    pdn = models.BooleanField("с персональными данными", default=False, db_index=True)

    class Meta:
        db_table = "audit_entry"
        verbose_name = "запись журнала"
        verbose_name_plural = "журнал действий"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.created_at:%d.%m.%Y %H:%M} {self.username}: {self.summary}"
