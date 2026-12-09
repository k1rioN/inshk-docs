"""Заявки: список, карточка, создание (сотрудник и школа), действия над заявкой и занятиями.

Повторяет поведение planner/staff_requests.py и planner/views.py, но в JSON.
"""

from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from planner.forms import RequestDayFormSet as PublicDayFormSet
from planner.forms import RequestForm, create_request_from_form, days_from_formset, site_choices
from planner.models import Lesson, MasterClass, Request, School
from planner.scheduler import run_distribution
from planner.services import accept_request, reject_request, unplace_lesson
from planner.staff_forms import AcceptForm, AddLessonForm, RequestDayFormSet, RequestEditForm, StaffRequestForm
from planner.staff_requests import STATUS_TABS
from planner.views import SESSION_KEY

from .common import (
    DetailSerializer,
    IsPlannerStaff,
    ValidationErrorSerializer,
    describe_form,
    form_data,
    form_errors,
    form_values,
    formset_data,
    formset_errors,
    inline_formset_payload,
)
from .serializers import (
    AcceptSerializer,
    AddLessonSerializer,
    DistributionReportSerializer,
    MessageSerializer,
    RequestCreateSerializer,
    RequestDetailSerializer,
    RequestFormOptionsSerializer,
    RequestListSerializer,
    RequestSummarySerializer,
    RequestUpdateSerializer,
    lesson_payload,
)

TAGS = ["planner"]
LESSON_RELATED = ("master_class", "teacher", "request__school", "room__building")


def _days(req):
    return [str(d) for d in req.days.all()]


def _detail(req):
    req = Request.objects.select_related("school", "event").prefetch_related("days", "classes").get(pk=req.pk)
    lessons = (
        req.lessons.select_related(*LESSON_RELATED)
        .prefetch_related("request__classes", "request__days")
        .order_by("start_at", "id")
    )
    edit = RequestEditForm(instance=req)
    accept = AcceptForm(request_obj=req)
    add = AddLessonForm(request_obj=req)
    initial_school = accept.fields["school"].initial
    return {
        "id": req.pk,
        "created_at": req.created_at,
        "status": req.status,
        "status_display": req.get_status_display(),
        "source": req.source,
        "source_display": req.get_source_display(),
        "school": req.school_display,
        "school_id": req.school_id,
        "classes": req.classes_display,
        "event": str(req.event) if req.event_id else "",
        "event_id": req.event_id,
        "is_distributed": req.is_distributed,
        "allow_repeat": req.allow_repeat,
        "days": [
            {"id": d.pk, "date": d.date, "time_from": f"{d.time_from:%H:%M}", "time_to": f"{d.time_to:%H:%M}"}
            for d in req.days.all()
        ],
        "lessons": [lesson_payload(l) for l in lessons],
        "edit_fields": describe_form(edit),
        "edit_values": form_values(edit),
        "accept_school_id": str(initial_school.pk) if initial_school else "",
        "schools": [{"value": str(s.pk), "label": s.name} for s in School.objects.all()],
        "addable_master_classes": [
            {"value": str(m.pk), "label": f"{m.title} — {m.duration_min} мин"}
            for m in add.fields["master_class"].queryset
        ],
    }


def _invalid(form, inline=None, detail="Проверьте поля формы."):
    body = {"detail": detail, "form": form_errors(form)}
    if inline is not None:
        body["inline"] = formset_errors(inline)
    return Response(body, status=status.HTTP_400_BAD_REQUEST)


class RequestListView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(
        tags=TAGS,
        operation_id="planner_requests_list",
        parameters=[
            OpenApiParameter("status", str, enum=["new", "accepted", "rejected", "all"], description="По умолчанию new."),
            OpenApiParameter("q", str, description="Школа, контактное лицо или номер заявки."),
        ],
        responses=RequestListSerializer,
    )
    def get(self, request):
        state = request.query_params.get("status", "new")
        q = request.query_params.get("q", "").strip()
        qs = (
            Request.objects.select_related("school", "event")
            .prefetch_related("classes", "days")
            .annotate(
                lessons_total=Count("lessons", distinct=True),
                lessons_assigned=Count("lessons", filter=Q(lessons__status=Lesson.Status.ASSIGNED), distinct=True),
                lessons_problem=Count(
                    "lessons",
                    filter=Q(lessons__status__in=[Lesson.Status.CONFLICT, Lesson.Status.REPEAT]),
                    distinct=True,
                ),
            )
            .order_by("-created_at", "-id")
        )
        if state != "all":
            qs = qs.filter(status=state)
        if q:
            filters = Q(school__name__icontains=q) | Q(school_name__icontains=q) | Q(contact_name__icontains=q)
            if q.lstrip("№").isdigit():
                filters |= Q(pk=int(q.lstrip("№")))
            qs = qs.filter(filters)
        counts = dict(Request.objects.values_list("status").annotate(n=Count("id")))
        tabs = [
            {"key": key, "label": label, "count": counts.get(key, 0) if key != "all" else sum(counts.values())}
            for key, label in STATUS_TABS
        ]
        results = [
            {
                "id": r.pk,
                "created_at": r.created_at,
                "school": r.school_display,
                "classes": r.classes_display,
                "event": r.event.title if r.event_id else "",
                "participants": r.participants,
                "days": _days(r),
                "status": r.status,
                "status_display": r.get_status_display(),
                "source": r.source,
                "lessons_total": r.lessons_total,
                "lessons_assigned": r.lessons_assigned,
                "lessons_problem": r.lessons_problem,
            }
            for r in qs
        ]
        return Response({"tabs": tabs, "results": results})

    @extend_schema(
        tags=TAGS,
        request=RequestCreateSerializer,
        responses={201: RequestDetailSerializer, 400: ValidationErrorSerializer},
        description="Заявка от сотрудника. accept_now=true — сразу принять (школа попадёт в справочник).",
    )
    def post(self, request):
        result = _create(request.data, StaffRequestForm, Request.Source.ADMIN)
        if isinstance(result, Response):
            return result
        form, obj = result
        if form.cleaned_data.get("accept_now"):
            accept_request(obj, form.cleaned_data.get("school"))
        return Response(_detail(obj), status=status.HTTP_201_CREATED)


def _create(payload, form_class, source):
    """Создание заявки через формы planner: та же валидация, что у HTML-формы."""
    payload = dict(payload or {})
    days = payload.pop("days", None) or []
    form = form_class(form_data(payload))
    day_set = PublicDayFormSet(formset_data(days, "days"), prefix="days")
    form.is_valid()
    if payload.get("kind") == RequestForm.KIND_MASTER_CLASSES:
        if not day_set.is_valid():
            form.add_error(None, "Проверьте доступные дни.")
        elif not days_from_formset(day_set):
            form.add_error(None, "Укажите хотя бы один доступный день.")
    if form.errors:
        return _invalid(form, day_set)
    return form, create_request_from_form(form, day_set, source=source)


class RequestDetailView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, operation_id="planner_request_retrieve", responses=RequestDetailSerializer)
    def get(self, request, pk):
        return Response(_detail(get_object_or_404(Request, pk=pk)))

    @extend_schema(
        tags=TAGS,
        request=RequestUpdateSerializer,
        responses={200: RequestDetailSerializer, 400: ValidationErrorSerializer},
    )
    def patch(self, request, pk):
        obj = get_object_or_404(Request.objects.select_related("school", "event"), pk=pk)
        values = request.data.get("values") or {}
        edit = RequestEditForm(form_data(values), instance=obj)
        days = None
        if obj.event_id is None:
            days = RequestDayFormSet(
                inline_formset_payload(obj.days.all(), request.data.get("days") or [], "days",
                                       ("date", "time_from", "time_to")),
                instance=obj,
                prefix="days",
            )
        days_ok = days is None or days.is_valid()
        if not (edit.is_valid() and days_ok):
            return _invalid(edit, days)
        with transaction.atomic():
            edit.save()
            if days is not None:
                days.save()
        return Response(_detail(obj))


def _action_view(handler, request_serializer=None, description=""):
    class View(APIView):
        permission_classes = [IsPlannerStaff]

        @extend_schema(
            tags=TAGS,
            request=request_serializer,
            responses={200: RequestDetailSerializer, 400: DetailSerializer},
            description=description,
        )
        def post(self, request, pk):
            obj = get_object_or_404(Request.objects.select_related("school", "event"), pk=pk)
            error = handler(obj, request.data or {})
            if error:
                return Response({"detail": error}, status=status.HTTP_400_BAD_REQUEST)
            return Response(_detail(obj))

    View.__name__ = handler.__name__.title().replace("_", "") + "View"
    return View


def accept(obj, data):
    school = None
    if data.get("school_id"):
        school = School.objects.filter(pk=data["school_id"]).first()
        if school is None:
            return "Школа не найдена."
    if school is None and obj.school_id is None and not obj.school_name.strip():
        return "В заявке не указана школа."
    accept_request(obj, school)
    return None


def reject(obj, data):
    reject_request(obj)
    return None


def distribute(obj, data):
    if obj.status != Request.Status.ACCEPTED:
        return "Распределяются только принятые заявки."
    run_distribution(Request.objects.filter(pk=obj.pk))
    return None


def add_lesson(obj, data):
    form = AddLessonForm({"master_class": data.get("master_class_id")}, request_obj=obj)
    if not form.is_valid():
        return "Этот мастер-класс уже есть в заявке или не найден."
    Lesson.objects.create(request=obj, master_class=form.cleaned_data["master_class"])
    return None


RequestAcceptView = _action_view(accept, AcceptSerializer, "Принять. school_id — школа из справочника; пусто — найти по названию или добавить новую.")
RequestRejectView = _action_view(reject, None, "Отклонить: занятия снимаются с расписания.")
RequestDistributeView = _action_view(distribute, None, "Распределить только эту заявку.")
RequestAddLessonView = _action_view(add_lesson, AddLessonSerializer, "Добавить мастер-класс в заявку.")


class LessonView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, responses={204: None})
    def delete(self, request, pk):
        get_object_or_404(Lesson, pk=pk).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class LessonUnplaceView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, request=None, responses=MessageSerializer, description="Снять с расписания — вернётся в «ждёт».")
    def post(self, request, pk):
        lesson = get_object_or_404(Lesson, pk=pk)
        unplace_lesson(lesson)
        lesson.is_manual = False
        lesson.save()
        return Response({"detail": "Занятие снято с расписания."})


class LessonToggleRepeatView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, request=None, responses=MessageSerializer, description="Разрешить или запретить повтор мастер-класса для этого занятия.")
    def post(self, request, pk):
        lesson = get_object_or_404(Lesson, pk=pk)
        lesson.allow_repeat = not lesson.allow_repeat
        if lesson.allow_repeat and lesson.status == Lesson.Status.REPEAT:
            lesson.status = Lesson.Status.PENDING
            lesson.conflict_reason = ""
        lesson.save()
        return Response({"detail": "Повтор разрешён." if lesson.allow_repeat else "Повтор снова проверяется."})


class DistributeAllView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, request=None, responses=DistributionReportSerializer, description="Распределить все принятые заявки.")
    def post(self, request):
        report = run_distribution()
        return Response({"assigned": report.assigned, "conflicts": report.conflicts, "repeats": report.repeats})


# ---------- данные для формы заявки ----------

def form_options():
    form = RequestForm()
    events = form.fields["event"].queryset
    return {
        "events": [
            {
                "id": e.pk,
                "title": e.title,
                "date": e.date,
                "time_from": f"{e.time_from:%H:%M}",
                "time_to": f"{e.time_to:%H:%M}",
                "master_class_ids": [m.pk for m in e.master_classes.all()],
            }
            for e in events
        ],
        "master_classes": [
            {"id": m.pk, "title": m.title, "duration_min": m.duration_min} for m in MasterClass.objects.all()
        ],
        "schools": [
            {"id": s.pk, "name": s.name, "classes": [c.name for c in s.classes.all()]}
            for s in School.objects.prefetch_related("classes")
        ],
        "sites": [{"value": v, "label": label} for v, label in site_choices() if v],
    }


class RequestFormOptionsView(APIView):
    permission_classes = [IsPlannerStaff]

    @extend_schema(tags=TAGS, responses=RequestFormOptionsSerializer, description="Справочные данные для формы новой заявки.")
    def get(self, request):
        return Response(form_options())


# ---------- публичная форма для школ ----------

class PublicRequestFormOptionsView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(tags=["public"], responses=RequestFormOptionsSerializer, description="Мероприятия, мастер-классы, школы и площадки для формы школы.")
    def get(self, request):
        return Response(form_options())


def _summary(req):
    return {
        "id": req.pk,
        "event": str(req.event) if req.event_id else "",
        "school": req.school_display,
        "classes": req.classes_display,
        "participants": req.participants,
        "site": req.site,
        "days": _days(req),
        "master_classes": [l.master_class.title for l in req.lessons.select_related("master_class")],
        "email": req.email,
    }


@method_decorator(csrf_protect, name="dispatch")
class PublicRequestCreateView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(
        tags=["public"],
        request=RequestCreateSerializer,
        responses={201: RequestSummarySerializer, 400: ValidationErrorSerializer},
        description="Заявка от школы. Нужно согласие (consent=true). Отправитель видит заявку по сессии.",
    )
    def post(self, request):
        payload = dict(request.data or {})
        payload.pop("accept_now", None)
        result = _create(payload, RequestForm, Request.Source.FORM)
        if isinstance(result, Response):
            return result
        _, obj = result
        request.session[SESSION_KEY] = request.session.get(SESSION_KEY, []) + [obj.pk]
        return Response(_summary(obj), status=status.HTTP_201_CREATED)


class PublicRequestDoneView(APIView):
    permission_classes = [AllowAny]

    @extend_schema(tags=["public"], responses={200: RequestSummarySerializer, 404: DetailSerializer})
    def get(self, request, pk):
        # Содержимое заявки видит только тот, кто её отправил (по сессии), как в planner.views.request_done.
        if pk not in request.session.get(SESSION_KEY, []):
            return Response({"detail": "Заявка не найдена."}, status=status.HTTP_404_NOT_FOUND)
        return Response(_summary(get_object_or_404(Request.objects.select_related("event"), pk=pk)))
