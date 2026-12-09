"""Общие куски REST-слоя планировщика: права, мост JSON → Django-формы, описание полей."""

import datetime

from django import forms
from django.utils.datastructures import MultiValueDict
from rest_framework import serializers
from rest_framework.permissions import SAFE_METHODS, BasePermission

from ..roles import ADMIN, OPERATOR, VIEWER, user_roles

PLANNER_ROLES = {ADMIN, OPERATOR}


class IsPlannerStaff(BasePermission):
    """Заявки, сетка, справочники и дипломы — администратор и оператор.

    Наблюдателю сюда нельзя даже на чтение: в заявках контакты школ (ПДн).
    """

    message = "Раздел доступен администратору и оператору."

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        return bool(PLANNER_ROLES & set(user_roles(request.user)))


class ScheduleReadAccess(IsPlannerStaff):
    """Итоговое расписание: наблюдатель может только читать (устав, роли)."""

    def has_permission(self, request, view):
        if not (request.user and request.user.is_authenticated):
            return False
        if request.method in SAFE_METHODS and VIEWER in user_roles(request.user):
            return True
        return super().has_permission(request, view)


# ---------- JSON → данные формы ----------

def _scalar(value):
    if value is None:
        return ""
    if isinstance(value, bool):
        return "on" if value else ""
    if isinstance(value, datetime.time):
        return value.strftime("%H:%M")
    if isinstance(value, datetime.date):
        return value.isoformat()
    return str(value)


def form_data(payload, form_class=None):
    """Превращает JSON-объект в данные, которые понимает Django-форма.

    Списки → несколько значений (ModelMultipleChoiceField), True → "on",
    False/None → поле не передано (так браузер отправляет неотмеченный чекбокс).
    """
    data = MultiValueDict()
    for key, value in (payload or {}).items():
        if isinstance(value, list):
            data.setlist(key, [_scalar(v) for v in value])
        elif value is False or value is None:
            continue
        else:
            data[key] = _scalar(value)
    return data


def formset_data(rows, prefix, initial_forms=0, fields=None):
    """Строки [{...}] → данные formset с management-формой.

    Строка с id — существующая запись (inline formset), с "DELETE": true — удаление.
    """
    rows = rows or []
    data = MultiValueDict(
        {
            f"{prefix}-TOTAL_FORMS": [str(len(rows))],
            f"{prefix}-INITIAL_FORMS": [str(initial_forms)],
            f"{prefix}-MIN_NUM_FORMS": ["0"],
            f"{prefix}-MAX_NUM_FORMS": ["1000"],
        }
    )
    for i, row in enumerate(rows):
        for key, value in row.items():
            if fields is not None and key not in fields and key not in ("id", "DELETE"):
                continue
            if value is False or value is None:
                continue
            data[f"{prefix}-{i}-{key}"] = _scalar(value)
    return data


def _plain(obj, field):
    value = getattr(obj, field)
    if isinstance(value, datetime.time):
        return value.strftime("%H:%M")
    return value


def inline_rows(queryset, fields):
    """Строки inline-таблицы в JSON: [{id, поле: значение}]."""
    return [{"id": obj.pk, **{f: _scalar(_plain(obj, f)) for f in fields}} for obj in queryset]


def inline_formset_payload(existing, rows, prefix, fields):
    """Данные inline-формсета из полного списка строк, присланного фронтом.

    Строка с id — правка существующей записи; записи, которых нет в списке, удаляются;
    строки без id — новые. Существующие идут первыми и в порядке queryset, как ждёт Django.
    """
    by_id = {row["id"]: row for row in rows if row.get("id")}
    initial = []
    for obj in existing:
        row = by_id.get(obj.pk)
        if row is None:
            row = {"id": obj.pk, **{f: _plain(obj, f) for f in fields}, "DELETE": True}
        initial.append({**row, "id": obj.pk})
    new = [row for row in rows if not row.get("id")]
    return formset_data(initial + new, prefix, initial_forms=len(initial), fields=fields)


# ---------- ошибки ----------

def form_errors(form):
    errors = {k: [str(m) for m in v] for k, v in form.errors.items() if k != "__all__"}
    return {"fields": errors, "non_field": [str(m) for m in form.non_field_errors()]}


def formset_errors(formset):
    rows = [{k: [str(m) for m in v] for k, v in f.errors.items()} for f in formset.forms]
    return {"rows": rows, "non_form": [str(m) for m in formset.non_form_errors()]}


class FieldErrorsSerializer(serializers.Serializer):
    fields = serializers.DictField(child=serializers.ListField(child=serializers.CharField()))
    non_field = serializers.ListField(child=serializers.CharField())


class RowErrorsSerializer(serializers.Serializer):
    rows = serializers.ListField(child=serializers.DictField(child=serializers.ListField(child=serializers.CharField())))
    non_form = serializers.ListField(child=serializers.CharField())


class ValidationErrorSerializer(serializers.Serializer):
    """Ответ 400 для форм: ошибки полей, ошибки формы и (если есть) строк вложенной таблицы."""

    detail = serializers.CharField()
    form = FieldErrorsSerializer()
    inline = RowErrorsSerializer(required=False)


class DetailSerializer(serializers.Serializer):
    detail = serializers.CharField()


# ---------- описание полей Django-формы для фронта ----------

def _field_type(field):
    widget = field.widget
    if isinstance(field, forms.BooleanField):
        return "checkbox"
    if isinstance(field, forms.ModelMultipleChoiceField | forms.MultipleChoiceField):
        return "multiselect"
    if isinstance(field, forms.ModelChoiceField | forms.ChoiceField):
        return "select"
    if isinstance(field, forms.IntegerField):
        return "number"
    if isinstance(field, forms.DateField):
        return "date"
    if isinstance(field, forms.TimeField):
        return "time"
    if isinstance(widget, forms.Textarea):
        return "textarea"
    if isinstance(field, forms.EmailField):
        return "email"
    return "text"


def _choices(field):
    if not hasattr(field, "choices"):
        return []
    out = []
    for value, label in field.choices:
        value = getattr(value, "value", value)  # ModelChoiceIteratorValue
        if value in ("", None):
            continue
        out.append({"value": str(value), "label": str(label)})
    return out


def describe_form(form):
    """Поля формы в порядке объявления: имя, подпись, тип, обязательность, подсказка, варианты."""
    out = []
    for name, field in form.fields.items():
        if isinstance(field.widget, forms.HiddenInput):
            continue
        out.append(
            {
                "name": name,
                "label": str(field.label or name),
                "type": _field_type(field),
                "required": bool(field.required),
                "help": str(field.help_text or ""),
                "choices": _choices(field),
                "empty_label": str(getattr(field, "empty_label", "") or ""),
            }
        )
    return out


def form_values(form):
    """Начальные значения полей формы в JSON-виде."""
    out = {}
    for name, field in form.fields.items():
        value = form.initial.get(name, field.initial)
        if callable(value):
            value = value()
        if hasattr(value, "all") and callable(value.all):
            value = list(value.all())
        if isinstance(value, list | tuple):
            out[name] = [str(getattr(v, "pk", v)) for v in value]
        elif hasattr(value, "pk"):
            out[name] = str(value.pk)
        elif isinstance(value, bool):
            out[name] = value
        elif value is None:
            out[name] = [] if _field_type(field) == "multiselect" else ("" if _field_type(field) != "checkbox" else False)
        else:
            out[name] = _scalar(value) if not isinstance(value, int) else value
    return out


class ChoiceSerializer(serializers.Serializer):
    value = serializers.CharField()
    label = serializers.CharField()


class FormFieldSerializer(serializers.Serializer):
    name = serializers.CharField()
    label = serializers.CharField()
    type = serializers.ChoiceField(
        choices=["text", "textarea", "email", "number", "date", "time", "checkbox", "select", "multiselect"]
    )
    required = serializers.BooleanField()
    help = serializers.CharField()
    choices = ChoiceSerializer(many=True)
    empty_label = serializers.CharField()


def parse_date(value, default=None):
    try:
        return datetime.date.fromisoformat(value)
    except (TypeError, ValueError):
        return default
