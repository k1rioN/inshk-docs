"""Справочники, настройки расписания, отчёты и шаблоны для дипломов.

Справочники описаны в planner/catalog.py (CATALOG): здесь те же формы и колонки,
но поля формы отдаются описанием (тип, подпись, варианты), а фронт рисует их сам.
"""

import datetime

from django.db import transaction
from django.db.models import ProtectedError, Q
from django.http import Http404, HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, OpenApiResponse, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from planner import reports
from planner.catalog import CATALOG
from planner.certs_export import template_csv_bytes, template_xlsx_bytes
from planner.models import ScheduleSettings, School, Teacher
from planner.staff_forms import ScheduleSettingsForm
from planner.staff_views import REPORT_TITLES

from .common import (
    DetailSerializer,
    IsPlannerStaff,
    ScheduleReadAccess,
    ValidationErrorSerializer,
    describe_form,
    form_data,
    form_errors,
    form_values,
    formset_errors,
    inline_formset_payload,
    inline_rows,
    parse_date,
)
from .serializers import (
    CatalogItemSerializer,
    CatalogListSerializer,
    CatalogSavedSerializer,
    CatalogSaveSerializer,
    CatalogSectionSerializer,
    ReportSerializer,
    SettingsSerializer,
    SettingsUpdateSerializer,
)

TAGS = ["planner"]
KIND_PARAM = OpenApiParameter("kind", str, OpenApiParameter.PATH, enum=list(CATALOG))


# ---------- настройки ----------

def _settings_payload(form):
    return {"fields": describe_form(form), "values": form_values(form)}


class ScheduleSettingsView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, responses=SettingsSerializer)
    def get(self, request):
        return Response(_settings_payload(ScheduleSettingsForm(instance=ScheduleSettings.load())))

    @extend_schema(tags=TAGS, request=SettingsUpdateSerializer, responses={200: SettingsSerializer, 400: ValidationErrorSerializer})
    def put(self, request):
        form = ScheduleSettingsForm(form_data(request.data.get("values")), instance=ScheduleSettings.load())
        if not form.is_valid():
            return Response({"detail": "Проверьте значения.", "form": form_errors(form)}, status=status.HTTP_400_BAD_REQUEST)
        form.save()
        return Response(_settings_payload(ScheduleSettingsForm(instance=ScheduleSettings.load())))


# ---------- отчёты ----------

REPORT_PARAMS = [
    OpenApiParameter("kind", str, OpenApiParameter.PATH, enum=list(REPORT_TITLES)),
    OpenApiParameter("date", datetime.date, description="Для kind=day; по умолчанию сегодня."),
    OpenApiParameter("from", datetime.date, description="Для school и teacher."),
    OpenApiParameter("to", datetime.date, description="Для school и teacher."),
    OpenApiParameter("school", int),
    OpenApiParameter("teacher", int),
]


def _report(params, kind):
    if kind not in REPORT_TITLES:
        raise Http404
    date = parse_date(params.get("date"), datetime.date.today())
    date_from, date_to = parse_date(params.get("from")), parse_date(params.get("to"))
    columns, rows, title = [], [], REPORT_TITLES[kind]
    if kind == "day":
        columns, rows = reports.by_day(date)
        title = f"Расписание на {date:%d.%m.%Y}"
    elif kind == "school" and params.get("school"):
        school = get_object_or_404(School, pk=params["school"])
        columns, rows = reports.by_school(school, date_from, date_to)
        title = f"Расписание: {school.name}"
    elif kind == "teacher" and params.get("teacher"):
        teacher = get_object_or_404(Teacher, pk=params["teacher"])
        columns, rows = reports.by_teacher(teacher, date_from, date_to)
        title = f"Расписание: {teacher.full_name}"
    return title, columns, rows


class ReportView(APIView):
    permission_classes = [ScheduleReadAccess]

    @extend_schema(tags=TAGS, parameters=REPORT_PARAMS, responses=ReportSerializer)
    def get(self, request, kind):
        title, columns, rows = _report(request.query_params, kind)
        return Response(
            {
                "kind": kind,
                "title": title,
                "columns": columns,
                "rows": [[str(v) for v in row] for row in rows],
                "schools": [{"value": str(s.pk), "label": s.name} for s in School.objects.all()],
                "teachers": [{"value": str(t.pk), "label": t.full_name} for t in Teacher.objects.all()],
            }
        )


class ReportXlsxView(APIView):
    permission_classes = [ScheduleReadAccess]

    @extend_schema(
        tags=TAGS,
        parameters=REPORT_PARAMS,
        responses={(200, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"): OpenApiTypes.BINARY},
    )
    def get(self, request, kind):
        title, columns, rows = _report(request.query_params, kind)
        response = HttpResponse(
            reports.to_xlsx(title, columns, rows),
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        response["Content-Disposition"] = f'attachment; filename="schedule-{kind}.xlsx"'
        return response


# ---------- справочники ----------

def _entry(kind):
    if kind not in CATALOG:
        raise Http404
    return CATALOG[kind]


def _inline_fields(formset):
    return [f for f in describe_form(formset.empty_form) if f["name"] not in ("id", "DELETE")]


def _item(kind, obj=None):
    entry = _entry(kind)
    form = entry.form(instance=obj)
    inline = None
    if entry.inline and obj is not None:
        formset = entry.inline(instance=obj, prefix="inline")
        fields = _inline_fields(formset)
        inline = {
            "title": entry.inline_title,
            "fields": fields,
            "rows": inline_rows(formset.get_queryset(), [f["name"] for f in fields]),
        }
    return {
        "kind": kind,
        "title": entry.title,
        "id": obj.pk if obj else None,
        "label": str(obj) if obj else "",
        "fields": describe_form(form),
        "values": form_values(form),
        "inline": inline,
    }


def _save(kind, request, obj=None):
    entry = _entry(kind)
    form = entry.form(form_data(request.data.get("values")), instance=obj)
    formset = None
    if entry.inline and obj is not None and "inline" in request.data:
        blank = entry.inline(instance=obj, prefix="inline")
        names = [f["name"] for f in _inline_fields(blank)]
        formset = entry.inline(
            inline_formset_payload(blank.get_queryset(), request.data.get("inline") or [], "inline", names),
            instance=obj,
            prefix="inline",
        )
    if not form.is_valid() or (formset is not None and not formset.is_valid()):
        body = {"detail": "Проверьте поля формы.", "form": form_errors(form)}
        if formset is not None:
            body["inline"] = formset_errors(formset)
        return Response(body, status=status.HTTP_400_BAD_REQUEST)
    try:
        with transaction.atomic():
            saved = form.save()
            if formset is not None:
                formset.save()
    except ProtectedError:
        return Response(
            {"detail": "Нельзя удалить строку: на неё ссылаются заявки или занятия."}, status=status.HTTP_409_CONFLICT
        )
    return Response({"id": saved.pk, "label": str(saved)}, status=status.HTTP_200_OK if obj else status.HTTP_201_CREATED)


class CatalogIndexView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, operation_id="planner_catalog_sections", responses=CatalogSectionSerializer(many=True))
    def get(self, request):
        return Response([{"kind": k, "title": e.title, "count": e.model.objects.count()} for k, e in CATALOG.items()])


class CatalogListView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, operation_id="planner_catalog_list", parameters=[KIND_PARAM, OpenApiParameter("q", str)], responses=CatalogListSerializer)
    def get(self, request, kind):
        entry = _entry(kind)
        qs = entry.model.objects.select_related(*entry.select_related).prefetch_related(*entry.prefetch_related)
        q = request.query_params.get("q", "").strip()
        if q and entry.search:
            cond = Q()
            for f in entry.search:
                cond |= Q(**{f"{f}__icontains": q})
            qs = qs.filter(cond)
        return Response(
            {
                "kind": kind,
                "title": entry.title,
                "headers": [h for h, _ in entry.columns],
                "rows": [{"id": o.pk, "cells": [str(fn(o)) for _, fn in entry.columns]} for o in qs],
            }
        )

    @extend_schema(
        tags=TAGS,
        parameters=[KIND_PARAM],
        request=CatalogSaveSerializer,
        responses={201: CatalogSavedSerializer, 400: ValidationErrorSerializer},
        description="Создать запись. Окна аудитории и классы школы добавляются после создания (PUT).",
    )
    def post(self, request, kind):
        return _save(kind, request)


class CatalogNewView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, parameters=[KIND_PARAM], responses=CatalogItemSerializer, description="Пустая форма новой записи.")
    def get(self, request, kind):
        return Response(_item(kind))


class CatalogItemView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, operation_id="planner_catalog_item", parameters=[KIND_PARAM], responses=CatalogItemSerializer)
    def get(self, request, kind, pk):
        return Response(_item(kind, get_object_or_404(_entry(kind).model, pk=pk)))

    @extend_schema(
        tags=TAGS,
        parameters=[KIND_PARAM],
        request=CatalogSaveSerializer,
        responses={200: CatalogSavedSerializer, 400: ValidationErrorSerializer, 409: DetailSerializer},
        description="inline — полный список строк вложенной таблицы: без id — новые, отсутствующие — удаляются.",
    )
    def put(self, request, kind, pk):
        return _save(kind, request, get_object_or_404(_entry(kind).model, pk=pk))

    @extend_schema(tags=TAGS, parameters=[KIND_PARAM], responses={204: None, 409: DetailSerializer})
    def delete(self, request, kind, pk):
        obj = get_object_or_404(_entry(kind).model, pk=pk)
        try:
            obj.delete()
        except ProtectedError:
            return Response(
                {"detail": f"Нельзя удалить «{obj}»: на запись ссылаются заявки или занятия."},
                status=status.HTTP_409_CONFLICT,
            )
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------- шаблоны списка участников для дипломов ----------

class CertsTemplateView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(
        tags=TAGS,
        parameters=[OpenApiParameter("fmt", str, OpenApiParameter.PATH, enum=["xlsx", "csv"])],
        responses={200: OpenApiResponse(OpenApiTypes.BINARY, description="Файл шаблона")},
    )
    def get(self, request, fmt):
        if fmt == "xlsx":
            response = HttpResponse(
                template_xlsx_bytes(),
                content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            )
        elif fmt == "csv":
            response = HttpResponse(template_csv_bytes(), content_type="text/csv; charset=utf-8")
        else:
            raise Http404
        response["Content-Disposition"] = f'attachment; filename="shablon-uchastniki.{fmt}"'
        return response
