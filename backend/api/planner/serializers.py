"""Схемы ответов REST-слоя планировщика (для OpenAPI и генерации клиента)."""

from rest_framework import serializers

from planner.staff_views import lesson_json

from .common import ChoiceSerializer, FormFieldSerializer


def lesson_payload(lesson):
    """lesson_json из planner + подпись аудитории и площадки для таблиц."""
    data = lesson_json(lesson)
    room = lesson.room if lesson.room_id else None
    data["room"] = room.label if room else ""
    data["site"] = room.site if room else ""
    data["allow_repeat"] = lesson.allow_repeat
    return data


class LessonSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    duration = serializers.IntegerField()
    school = serializers.CharField()
    classes = serializers.CharField()
    participants = serializers.IntegerField()
    request_id = serializers.IntegerField()
    teacher_id = serializers.IntegerField(allow_null=True)
    teacher = serializers.CharField()
    room_id = serializers.IntegerField(allow_null=True)
    room = serializers.CharField()
    site = serializers.CharField()
    start = serializers.CharField(allow_null=True)
    end = serializers.CharField(allow_null=True)
    date = serializers.CharField(allow_null=True)
    status = serializers.ChoiceField(choices=["pending", "assigned", "conflict", "repeat"])
    status_display = serializers.CharField()
    reason = serializers.CharField()
    is_manual = serializers.BooleanField()
    needs_pc = serializers.BooleanField()
    days = serializers.ListField(child=serializers.CharField())
    allow_repeat = serializers.BooleanField(help_text="Повтор мастер-класса для этой школы разрешён вручную.")


class CheckResultSerializer(serializers.Serializer):
    """Результат ручной правки: ok=false и warnings — можно повторить с force=true."""

    ok = serializers.BooleanField()
    errors = serializers.ListField(child=serializers.CharField())
    warnings = serializers.ListField(child=serializers.CharField())
    lesson = LessonSerializer(required=False)


class DistributionReportSerializer(serializers.Serializer):
    assigned = serializers.IntegerField()
    conflicts = serializers.IntegerField()
    repeats = serializers.IntegerField()


# ---------- заявки ----------

class RequestTabSerializer(serializers.Serializer):
    key = serializers.CharField()
    label = serializers.CharField()
    count = serializers.IntegerField()


class RequestListItemSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    school = serializers.CharField()
    classes = serializers.CharField()
    event = serializers.CharField()
    participants = serializers.IntegerField()
    days = serializers.ListField(child=serializers.CharField())
    status = serializers.ChoiceField(choices=["new", "accepted", "rejected"])
    status_display = serializers.CharField()
    source = serializers.CharField()
    lessons_total = serializers.IntegerField()
    lessons_assigned = serializers.IntegerField()
    lessons_problem = serializers.IntegerField()


class RequestListSerializer(serializers.Serializer):
    tabs = RequestTabSerializer(many=True)
    results = RequestListItemSerializer(many=True)


class RequestDaySerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False)
    date = serializers.DateField()
    time_from = serializers.TimeField(format="%H:%M")
    time_to = serializers.TimeField(format="%H:%M")


class RequestDetailSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    created_at = serializers.DateTimeField()
    status = serializers.ChoiceField(choices=["new", "accepted", "rejected"])
    status_display = serializers.CharField()
    source = serializers.CharField()
    source_display = serializers.CharField()
    school = serializers.CharField()
    school_id = serializers.IntegerField(allow_null=True)
    classes = serializers.CharField()
    event = serializers.CharField()
    event_id = serializers.IntegerField(allow_null=True)
    is_distributed = serializers.BooleanField()
    allow_repeat = serializers.BooleanField(help_text="Повтор разрешён на всю заявку — тогда по занятиям не переключается.")
    days = RequestDaySerializer(many=True)
    lessons = LessonSerializer(many=True)
    edit_fields = FormFieldSerializer(many=True)
    edit_values = serializers.DictField()
    accept_school_id = serializers.CharField(allow_blank=True)
    schools = ChoiceSerializer(many=True)
    addable_master_classes = ChoiceSerializer(many=True)


class RequestUpdateSerializer(serializers.Serializer):
    """Поля из edit_fields + доступные дни (для заявки без мероприятия)."""

    values = serializers.DictField()
    days = RequestDaySerializer(many=True, required=False)


class AcceptSerializer(serializers.Serializer):
    school_id = serializers.IntegerField(allow_null=True, required=False)


class AddLessonSerializer(serializers.Serializer):
    master_class_id = serializers.IntegerField()


class MessageSerializer(serializers.Serializer):
    detail = serializers.CharField()


# ---------- форма заявки (публичная и для сотрудников) ----------

class FormEventSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    date = serializers.DateField()
    time_from = serializers.TimeField(format="%H:%M")
    time_to = serializers.TimeField(format="%H:%M")
    master_class_ids = serializers.ListField(child=serializers.IntegerField())


class FormMasterClassSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    duration_min = serializers.IntegerField()


class FormSchoolSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()
    classes = serializers.ListField(child=serializers.CharField())


class RequestFormOptionsSerializer(serializers.Serializer):
    events = FormEventSerializer(many=True)
    master_classes = FormMasterClassSerializer(many=True)
    schools = FormSchoolSerializer(many=True)
    sites = ChoiceSerializer(many=True)


class RequestDayInputSerializer(serializers.Serializer):
    date = serializers.DateField()
    time_from = serializers.CharField()
    time_to = serializers.CharField()


class RequestCreateSerializer(serializers.Serializer):
    kind = serializers.ChoiceField(choices=["event", "master_classes"])
    event = serializers.IntegerField(required=False, allow_null=True)
    event_master_classes = serializers.ListField(child=serializers.IntegerField(), required=False)
    master_classes = serializers.ListField(child=serializers.IntegerField(), required=False)
    school = serializers.IntegerField(required=False, allow_null=True)
    school_name = serializers.CharField(required=False, allow_blank=True)
    classes_text = serializers.CharField(allow_blank=True)
    participants = serializers.IntegerField(allow_null=True)
    site = serializers.CharField(required=False, allow_blank=True)
    contact_name = serializers.CharField(allow_blank=True)
    contact_position = serializers.CharField(allow_blank=True)
    phone = serializers.CharField(allow_blank=True)
    email = serializers.CharField(required=False, allow_blank=True)
    comment = serializers.CharField(required=False, allow_blank=True)
    consent = serializers.BooleanField(required=False)
    accept_now = serializers.BooleanField(required=False, help_text="Только для сотрудников.")
    days = RequestDayInputSerializer(many=True, required=False)


class RequestSummarySerializer(serializers.Serializer):
    """Что видит школа после отправки — без внутренних данных."""

    id = serializers.IntegerField()
    event = serializers.CharField()
    school = serializers.CharField()
    classes = serializers.CharField()
    participants = serializers.IntegerField()
    site = serializers.CharField()
    days = serializers.ListField(child=serializers.CharField())
    master_classes = serializers.ListField(child=serializers.CharField())
    email = serializers.CharField()


# ---------- сетка ----------

class GridWindowSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    time_from = serializers.CharField()
    time_to = serializers.CharField()


class GridRoomSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    label = serializers.CharField()
    site = serializers.CharField()
    capacity = serializers.IntegerField()
    pc = serializers.IntegerField()
    windows = GridWindowSerializer(many=True)


class TeacherOptionSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class GridSerializer(serializers.Serializer):
    date = serializers.DateField()
    prev = serializers.DateField()
    next = serializers.DateField()
    window_dates = serializers.ListField(child=serializers.DateField())
    grid_step_min = serializers.IntegerField()
    rooms = GridRoomSerializer(many=True)
    lessons = LessonSerializer(many=True)
    unplaced = LessonSerializer(many=True)
    teachers = TeacherOptionSerializer(many=True)


class PlaceSerializer(serializers.Serializer):
    date = serializers.DateField()
    room_id = serializers.IntegerField()
    start = serializers.CharField(help_text="HH:MM")
    teacher_id = serializers.IntegerField(required=False, allow_null=True)
    force = serializers.BooleanField(required=False, default=False)


class TeacherChangeSerializer(serializers.Serializer):
    teacher_id = serializers.IntegerField(allow_null=True)


class WindowSerializer(serializers.Serializer):
    id = serializers.IntegerField(required=False, allow_null=True)
    room_id = serializers.IntegerField(required=False)
    date = serializers.DateField(required=False)
    time_from = serializers.CharField(required=False, help_text="HH:MM")
    time_to = serializers.CharField(required=False, help_text="HH:MM")
    delete = serializers.BooleanField(required=False, default=False)


class WindowResultSerializer(serializers.Serializer):
    released = serializers.IntegerField(help_text="Сколько занятий перестали помещаться и получили «конфликт».")


# ---------- обзор ----------

class OverviewSerializer(serializers.Serializer):
    date = serializers.DateField(help_text="Ближайший день с занятиями или окнами, начиная с сегодня.")
    new_requests = serializers.IntegerField()
    problems = serializers.IntegerField()
    lessons_on_date = serializers.IntegerField()
    rooms_on_date = serializers.IntegerField()
    unplaced = serializers.IntegerField()
    attention = LessonSerializer(many=True)
    upcoming = LessonSerializer(many=True)


# ---------- настройки, отчёты, справочники ----------

class SettingsSerializer(serializers.Serializer):
    fields = FormFieldSerializer(many=True)
    values = serializers.DictField()


class SettingsUpdateSerializer(serializers.Serializer):
    values = serializers.DictField()


class ReportSerializer(serializers.Serializer):
    kind = serializers.CharField()
    title = serializers.CharField()
    columns = serializers.ListField(child=serializers.CharField())
    rows = serializers.ListField(child=serializers.ListField(child=serializers.CharField()))
    schools = ChoiceSerializer(many=True)
    teachers = ChoiceSerializer(many=True)


class CatalogSectionSerializer(serializers.Serializer):
    kind = serializers.CharField()
    title = serializers.CharField()
    count = serializers.IntegerField()


class CatalogRowSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    cells = serializers.ListField(child=serializers.CharField())


class CatalogListSerializer(serializers.Serializer):
    kind = serializers.CharField()
    title = serializers.CharField()
    headers = serializers.ListField(child=serializers.CharField())
    rows = CatalogRowSerializer(many=True)


class CatalogInlineSerializer(serializers.Serializer):
    title = serializers.CharField()
    fields = FormFieldSerializer(many=True)
    rows = serializers.ListField(child=serializers.DictField())


class CatalogItemSerializer(serializers.Serializer):
    kind = serializers.CharField()
    title = serializers.CharField(help_text="Название справочника.")
    id = serializers.IntegerField(allow_null=True)
    label = serializers.CharField(help_text="Как запись называется в интерфейсе; пусто для новой.")
    fields = FormFieldSerializer(many=True)
    values = serializers.DictField()
    inline = CatalogInlineSerializer(allow_null=True, help_text="Окна аудитории или классы школы; null — у новой записи.")


class CatalogSaveSerializer(serializers.Serializer):
    values = serializers.DictField()
    inline = serializers.ListField(child=serializers.DictField(), required=False)


class CatalogSavedSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    label = serializers.CharField()
