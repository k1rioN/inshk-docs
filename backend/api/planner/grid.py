"""Сетка дня, ручная постановка занятий, окна аудиторий и обзор.

Повторяет planner/staff_views.py (schedule_grid и api_*), но через DRF и с OpenAPI.
"""

import datetime

from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from planner.models import Lesson, Request, Room, RoomWindow, ScheduleSettings, Teacher
from planner.rules import CheckResult, DayState
from planner.services import place_lesson

from .common import DetailSerializer, IsPlannerStaff, parse_date
from .serializers import (
    CheckResultSerializer,
    GridSerializer,
    OverviewSerializer,
    PlaceSerializer,
    TeacherChangeSerializer,
    WindowResultSerializer,
    WindowSerializer,
    lesson_payload,
)

TAGS = ["planner"]
LESSON_RELATED = ("master_class", "teacher", "request__school", "room__building")


def _lessons(qs):
    return qs.select_related(*LESSON_RELATED).prefetch_related("request__classes", "request__days")


def default_date():
    first = RoomWindow.objects.filter(date__gte=datetime.date.today()).order_by("date").first()
    return first.date if first else datetime.date.today()


class GridView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(
        tags=TAGS,
        parameters=[OpenApiParameter("date", datetime.date, description="По умолчанию — ближайший день с окнами аудиторий.")],
        responses=GridSerializer,
    )
    def get(self, request):
        date = parse_date(request.query_params.get("date")) or default_date()
        windows = {}
        for w in RoomWindow.objects.filter(date=date):
            windows.setdefault(w.room_id, []).append(
                {"id": w.pk, "time_from": f"{w.time_from:%H:%M}", "time_to": f"{w.time_to:%H:%M}"}
            )
        placed = _lessons(Lesson.objects.filter(start_at__date=date, room__isnull=False))
        unplaced = _lessons(
            Lesson.objects.filter(room__isnull=True, request__status=Request.Status.ACCEPTED)
        ).order_by("request__created_at", "id")
        window_dates = (
            RoomWindow.objects.filter(date__gte=date - datetime.timedelta(days=60))
            .values_list("date", flat=True)
            .distinct()
            .order_by("date")[:60]
        )
        return Response(
            {
                "date": date,
                "prev": date - datetime.timedelta(days=1),
                "next": date + datetime.timedelta(days=1),
                "window_dates": list(window_dates),
                "grid_step_min": ScheduleSettings.load().grid_step_min,
                "rooms": [
                    {
                        "id": r.pk,
                        "label": r.label,
                        "site": r.site,
                        "capacity": r.capacity,
                        "pc": r.pc_count,
                        "windows": windows.get(r.pk, []),
                    }
                    for r in Room.objects.select_related("building")
                ],
                "lessons": [lesson_payload(l) for l in placed],
                "unplaced": [lesson_payload(l) for l in unplaced],
                "teachers": [{"id": t.pk, "name": t.full_name} for t in Teacher.objects.all()],
            }
        )


def _check(result, lesson, applied):
    lesson = _lessons(Lesson.objects.filter(pk=lesson.pk)).get()
    return Response(
        {"ok": applied, "errors": result.errors, "warnings": result.warnings, "lesson": lesson_payload(lesson)}
    )


class LessonPlaceView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(
        tags=TAGS,
        request=PlaceSerializer,
        responses={200: CheckResultSerializer, 400: DetailSerializer},
        description=(
            "Поставить или перенести занятие. Жёсткие правила нарушить нельзя (errors). "
            "На мягкие (warnings) ответ ok=false — повторите с force=true после подтверждения."
        ),
    )
    def post(self, request, pk):
        lesson = get_object_or_404(Lesson.objects.select_related("master_class", "request"), pk=pk)
        body = PlaceSerializer(data=request.data)
        if not body.is_valid():
            return Response({"detail": "Неверная дата, аудитория или время."}, status=status.HTTP_400_BAD_REQUEST)
        data = body.validated_data
        room = get_object_or_404(Room.objects.select_related("building"), pk=data["room_id"])
        try:
            start_time = datetime.time.fromisoformat(data["start"])
        except ValueError:
            return Response({"detail": "Неверное время."}, status=status.HTTP_400_BAD_REQUEST)
        start = datetime.datetime.combine(data["date"], start_time)
        teacher = data["teacher_id"] if "teacher_id" in request.data else ...
        force = data.get("force", False)
        result = place_lesson(lesson, room, start, teacher, force=force)
        applied = not result.errors and (not result.warnings or force)
        return _check(result, lesson, applied)


class LessonTeacherView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, request=TeacherChangeSerializer, responses=CheckResultSerializer, description="Сменить преподавателя занятия.")
    def post(self, request, pk):
        lesson = get_object_or_404(Lesson.objects.select_related("master_class", "request"), pk=pk)
        body = TeacherChangeSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        teacher_id = body.validated_data["teacher_id"]
        if not lesson.is_placed:
            lesson.teacher_id = teacher_id
            lesson.save()
            return _check(CheckResult([], []), lesson, True)
        state = DayState.load(lesson.start_at.date(), exclude_lesson_ids=[lesson.pk])
        result = CheckResult(state.teacher_violations(teacher_id, lesson.pk, lesson.start_at, lesson.end_at), [])
        if not result.errors:
            lesson.teacher_id = teacher_id
            lesson.is_manual = True
            lesson.save()
        return _check(result, lesson, not result.errors)


class WindowView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(
        tags=TAGS,
        request=WindowSerializer,
        responses={200: WindowResultSerializer, 400: DetailSerializer},
        description=(
            "Создать (без id), сдвинуть (id + время) или удалить (id + delete) окно аудитории. "
            "Занятия, которые перестали помещаться, получают «конфликт»."
        ),
    )
    def post(self, request):
        body = WindowSerializer(data=request.data)
        if not body.is_valid():
            return Response({"detail": "Проверьте дату и время."}, status=status.HTTP_400_BAD_REQUEST)
        data = body.validated_data
        window = get_object_or_404(RoomWindow, pk=data["id"]) if data.get("id") else None
        before = set(Lesson.objects.filter(status=Lesson.Status.CONFLICT).values_list("pk", flat=True))
        if data.get("delete"):
            if window is None:
                return Response({"detail": "Окно не найдено."}, status=status.HTTP_400_BAD_REQUEST)
            window.delete()
        else:
            try:
                time_from = datetime.time.fromisoformat(data.get("time_from", ""))
                time_to = datetime.time.fromisoformat(data.get("time_to", ""))
            except ValueError:
                return Response({"detail": "Неверное время."}, status=status.HTTP_400_BAD_REQUEST)
            if time_from >= time_to:
                return Response({"detail": "Время «с» должно быть раньше времени «по»."}, status=status.HTTP_400_BAD_REQUEST)
            if window is None:
                if not data.get("date") or not data.get("room_id"):
                    return Response({"detail": "Укажите аудиторию и дату."}, status=status.HTTP_400_BAD_REQUEST)
                window = RoomWindow(room=get_object_or_404(Room, pk=data["room_id"]), date=data["date"])
            window.time_from, window.time_to = time_from, time_to
            window.save()
        released = Lesson.objects.filter(status=Lesson.Status.CONFLICT).exclude(pk__in=before).count()
        return Response({"released": released})


class OverviewView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, responses=OverviewSerializer, description="Сводка для главной: заявки, проблемы, ближайший день.")
    def get(self, request):
        today = datetime.date.today()
        next_lesson = (
            Lesson.objects.filter(status=Lesson.Status.ASSIGNED, start_at__date__gte=today).order_by("start_at").first()
        )
        date = next_lesson.start_at.date() if next_lesson else default_date()
        on_date = Lesson.objects.filter(status=Lesson.Status.ASSIGNED, start_at__date=date)
        problems = Lesson.objects.filter(
            request__status=Request.Status.ACCEPTED,
            status__in=[Lesson.Status.CONFLICT, Lesson.Status.REPEAT],
        )
        unplaced = Lesson.objects.filter(
            request__status=Request.Status.ACCEPTED, room__isnull=True
        ).exclude(Q(status=Lesson.Status.CONFLICT) | Q(status=Lesson.Status.REPEAT))
        return Response(
            {
                "date": date,
                "new_requests": Request.objects.filter(status=Request.Status.NEW).count(),
                "problems": problems.count(),
                "lessons_on_date": on_date.count(),
                "rooms_on_date": on_date.values("room").distinct().count(),
                "unplaced": unplaced.count(),
                "attention": [lesson_payload(l) for l in _lessons(problems).order_by("request__created_at", "id")[:5]],
                "upcoming": [lesson_payload(l) for l in _lessons(on_date).order_by("start_at")[:8]],
            }
        )
