"""REST реестра: участники, импорт, идентификаторы, обезличенные результаты, документы."""

import io

from django.db import transaction
from django.db.models import Count, ProtectedError, Q
from django.http import HttpResponse
from django.shortcuts import get_object_or_404
from drf_spectacular.types import OpenApiTypes
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import status
from rest_framework.parsers import MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.log import record
from planner.models import Event
from registry import identifiers, importer
from registry.models import ImportBatch, IssuedDocument, Participant, Participation

from ..permissions import LookupAccess, OperatorsOnly, ParticipantsAccess, ResultsAccess
from ..planner.common import DetailSerializer
from . import serializers as s

TAGS = ["registry"]


def _page(request, qs, default=50, maximum=500):
    try:
        limit = min(max(int(request.query_params.get("limit", default)), 1), maximum)
        offset = max(int(request.query_params.get("offset", 0)), 0)
    except ValueError:
        limit, offset = default, 0
    return qs.count(), qs[offset : offset + limit]


def _participants():
    return Participant.objects.select_related("school").annotate(
        events_count=Count("participations", distinct=True), documents_count=Count("documents", distinct=True)
    )


PARTICIPANT_FILTERS = [
    OpenApiParameter("q", str, description="Поиск по ФИО, логину или коду"),
    OpenApiParameter("school", int),
    OpenApiParameter("event", int),
    OpenApiParameter("review", bool, description="Только отмеченные для проверки"),
    OpenApiParameter("ids", str, description="missing — без ID, issued — с ID"),
    OpenApiParameter("limit", int),
    OpenApiParameter("offset", int),
]


def filter_participants(qs, params):
    q = (params.get("q") or "").strip()
    if q:
        from registry.normalize import YO

        key = q.lower().translate(YO)
        qs = qs.filter(Q(fio_key__contains=key) | Q(login__icontains=q) | Q(code__iexact=q))
    if params.get("school"):
        qs = qs.filter(school_id=params["school"])
    if params.get("event"):
        qs = qs.filter(participations__event_id=params["event"])
    if params.get("review") in ("1", "true"):
        qs = qs.filter(needs_review=True)
    if params.get("ids") == "missing":
        qs = qs.filter(Q(login__isnull=True) | Q(code__isnull=True))
    elif params.get("ids") == "issued":
        qs = qs.filter(login__isnull=False, code__isnull=False)
    return qs


class ParticipantListView(APIView):
    permission_classes = [ParticipantsAccess]

    @extend_schema(tags=TAGS, operation_id="registry_participants_list", parameters=PARTICIPANT_FILTERS, responses=s.ParticipantPageSerializer, description="Реестр участников.")
    def get(self, request):
        count, items = _page(request, filter_participants(_participants(), request.query_params))
        return Response({"count": count, "results": s.ParticipantSerializer(items, many=True).data})


class ParticipantDetailView(APIView):
    permission_classes = [ParticipantsAccess]

    def _get(self, pk):
        return get_object_or_404(_participants().prefetch_related("participations__event", "documents__event"), pk=pk)

    @extend_schema(tags=TAGS, responses=s.ParticipantDetailSerializer)
    def get(self, request, pk):
        return Response(s.ParticipantDetailSerializer(self._get(pk)).data)

    @extend_schema(tags=TAGS, request=s.ParticipantUpdateSerializer, responses={200: s.ParticipantDetailSerializer, 400: DetailSerializer})
    def patch(self, request, pk):
        participant = self._get(pk)
        body = s.ParticipantUpdateSerializer(participant, data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        before = {f: str(getattr(participant, f)) for f in body.validated_data if f != "school"}
        try:
            with transaction.atomic():
                body.save()
        except Exception as exc:  # уникальность ФИО + школа
            if "participant_fio_school_uniq" in str(exc):
                return Response({"detail": "В этой школе уже есть участник с таким ФИО."}, status=status.HTTP_400_BAD_REQUEST)
            raise
        record(request, "participant.update", f"Изменён участник #{participant.pk}", obj=participant, pdn=True, fields=sorted(before))
        return Response(s.ParticipantDetailSerializer(self._get(pk)).data)

    @extend_schema(tags=TAGS, responses={204: None, 409: DetailSerializer})
    def delete(self, request, pk):
        participant = self._get(pk)
        try:
            participant.delete()
        except ProtectedError:
            return Response({"detail": "Участнику уже выданы документы — удалить нельзя."}, status=status.HTTP_409_CONFLICT)
        record(request, "participant.delete", f"Удалён участник #{pk}", object_type="participant", object_id=pk, pdn=True)
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------- Импорт ----------

def _preview(batch):
    rows, stats = importer.classify(batch.rows)
    labels = {
        "fio": "ФИО", "last_name": "Фамилия", "first_name": "Имя", "middle_name": "Отчество", "school": "Школа",
        "school_class": "Класс", "birth_date": "Дата рождения", "team": "Команда", "theme": "Тематика",
        "award": "Награда", "score": "Баллы", "mentor": "Наставник",
    }
    return {
        "batch": s.ImportBatchSerializer(batch).data,
        "columns": [labels[c] for c in batch.columns if c in labels],
        "stats": stats,
        "rows": rows,
    }


class ImportListView(APIView):
    permission_classes = [OperatorsOnly]
    parser_classes = [MultiPartParser]

    @extend_schema(tags=TAGS, operation_id="registry_imports_list", responses=s.ImportBatchSerializer(many=True), description="История загрузок (последние 50).")
    def get(self, request):
        return Response(s.ImportBatchSerializer(ImportBatch.objects.select_related("event", "created_by")[:50], many=True).data)

    @extend_schema(
        tags=TAGS,
        request={"multipart/form-data": s.ImportUploadSerializer},
        responses={201: s.ImportPreviewSerializer, 400: DetailSerializer},
        description="Шаг 1: загрузить .xlsx/.csv и получить предпросмотр. База не меняется.",
    )
    def post(self, request):
        body = s.ImportUploadSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        upload = body.validated_data["file"]
        if upload.size > 10 * 1024 * 1024:
            return Response({"detail": "Файл больше 10 МБ."}, status=status.HTTP_400_BAD_REQUEST)
        try:
            columns, rows = importer.parse(upload.name, upload.read())
        except importer.ImportError_ as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        batch = ImportBatch.objects.create(
            created_by=request.user,
            file_name=upload.name[:255],
            event=body.validated_data.get("event_id"),
            columns=columns,
            rows=rows,
        )
        data = _preview(batch)
        record(request, "import.upload", f"Загружен файл «{batch.file_name}»: {len(rows)} строк", obj=batch, pdn=True, stats=data["stats"])
        return Response(data, status=status.HTTP_201_CREATED)


class ImportDetailView(APIView):
    permission_classes = [OperatorsOnly]

    @extend_schema(tags=TAGS, responses=s.ImportPreviewSerializer, description="Предпросмотр: строки сверяются с базой заново.")
    def get(self, request, pk):
        return Response(_preview(get_object_or_404(ImportBatch.objects.select_related("event", "created_by"), pk=pk)))


class ImportApplyView(APIView):
    permission_classes = [OperatorsOnly]

    @extend_schema(tags=TAGS, request=None, responses={200: s.ImportAppliedSerializer, 409: DetailSerializer}, description="Шаг 2: применить импорт.")
    def post(self, request, pk):
        with transaction.atomic():
            batch = get_object_or_404(ImportBatch.objects.select_for_update(), pk=pk)
            if batch.status != ImportBatch.Status.PREVIEW:
                return Response({"detail": "Этот импорт уже применён или отменён."}, status=status.HTTP_409_CONFLICT)
            stats = importer.apply(batch)
        record(
            request, "import.apply",
            f"Импорт «{batch.file_name}»: новых {stats['created']}, на проверку {stats['review']}, пропущено {stats['skipped']}",
            obj=batch, pdn=True, **stats,
        )
        return Response(stats)


class ImportCancelView(APIView):
    permission_classes = [OperatorsOnly]

    @extend_schema(tags=TAGS, request=None, responses={204: None, 409: DetailSerializer})
    def post(self, request, pk):
        batch = get_object_or_404(ImportBatch, pk=pk)
        if batch.status != ImportBatch.Status.PREVIEW:
            return Response({"detail": "Этот импорт уже применён или отменён."}, status=status.HTTP_409_CONFLICT)
        batch.status = ImportBatch.Status.CANCELLED
        batch.rows = []  # ПДн из отменённой загрузки не храним
        batch.save(update_fields=["status", "rows"])
        record(request, "import.cancel", f"Импорт «{batch.file_name}» отменён", obj=batch)
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------- Идентификаторы ----------

class IssueView(APIView):
    permission_classes = [OperatorsOnly]

    @extend_schema(
        tags=TAGS,
        request=s.IssueSerializer,
        responses={200: s.IssueResultSerializer, 400: DetailSerializer},
        description="Выдать логин и код ES-XXXXX. Повторный запрос ничего не меняет — ID остаются прежними.",
    )
    def post(self, request):
        body = s.IssueSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        qs = Participant.objects.all()
        if data.get("participant_ids"):
            qs = qs.filter(pk__in=data["participant_ids"])
        elif data.get("event_id"):
            qs = qs.filter(participations__event_id=data["event_id"])
        elif not data.get("all_missing"):
            return Response({"detail": "Укажите участников, мероприятие или all_missing."}, status=status.HTTP_400_BAD_REQUEST)
        participants = list(qs.distinct())
        issued = identifiers.issue(participants)
        if issued:
            record(request, "ids.issue", f"Выданы ID: {issued} из {len(participants)}", pdn=True, issued=issued, total=len(participants))
        return Response({"issued": issued, "total": len(participants)})


class LookupView(APIView):
    permission_classes = [LookupAccess]

    @extend_schema(
        tags=TAGS,
        request=s.LookupSerializer,
        responses={200: s.LookupResultSerializer, 404: DetailSerializer},
        description="Найти ФИО по коду или логину. Только уполномоченный по ПДн; каждый запрос — в журнал с причиной.",
    )
    def post(self, request):
        body = s.LookupSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        value = body.validated_data["value"].strip()
        reason = body.validated_data["reason"]
        p = Participant.objects.select_related("school").filter(Q(code__iexact=value) | Q(login__iexact=value)).first()
        record(
            request, "ids.lookup",
            f"Поиск ФИО по ID {value}: {'найден' if p else 'не найден'}",
            obj=p, pdn=True, value=value, reason=reason, found=p is not None,
            **({} if p else {"object_type": "participant"}),
        )
        if p is None:
            return Response({"detail": "Участник с таким кодом или логином не найден."}, status=status.HTTP_404_NOT_FOUND)
        return Response(
            {
                "id": p.pk, "full_name": p.full_name, "school": p.school.name, "school_class": p.school_class,
                "birth_date": p.birth_date, "login": p.login or "", "code": p.code or "",
            }
        )


# ---------- Обезличенные результаты ----------

def _results(params):
    qs = (
        Participation.objects.select_related("participant__school", "event")
        .filter(participant__code__isnull=False)
        .order_by("event__date", "participant__school__name", "participant__code")
    )
    if params.get("event"):
        qs = qs.filter(event_id=params["event"])
    return [
        {
            "code": p.participant.code, "school": p.participant.school.name, "school_class": p.participant.school_class,
            "event": p.event.title, "event_date": p.event.date, "team": p.team, "theme": p.theme, "award": p.award, "score": p.score,
        }
        for p in qs
    ]


class ResultsView(APIView):
    permission_classes = [ResultsAccess]

    @extend_schema(tags=TAGS, parameters=[OpenApiParameter("event", int)], responses=s.ResultRowSerializer(many=True), description="Результаты по кодам, без ФИО и логинов.")
    def get(self, request):
        return Response(_results(request.query_params))


class ResultsXlsxView(APIView):
    permission_classes = [ResultsAccess]

    @extend_schema(tags=TAGS, parameters=[OpenApiParameter("event", int)], responses={(200, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"): OpenApiTypes.BINARY})
    def get(self, request):
        from openpyxl import Workbook

        rows = _results(request.query_params)
        wb = Workbook()
        ws = wb.active
        ws.title = "Результаты"
        ws.append(["Код участника", "Школа", "Класс", "Мероприятие", "Дата", "Команда", "Тематика", "Награда", "Баллы"])
        for r in rows:
            ws.append([r["code"], r["school"], r["school_class"], r["event"], r["event_date"], r["team"], r["theme"], r["award"], r["score"]])
        for col, width in zip("ABCDEFGHI", (14, 32, 8, 32, 12, 20, 24, 16, 8)):
            ws.column_dimensions[col].width = width
        buf = io.BytesIO()
        wb.save(buf)
        record(request, "results.export", f"Выгрузка обезличенных результатов: {len(rows)} строк", rows=len(rows), event=request.query_params.get("event"))
        resp = HttpResponse(buf.getvalue(), content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        resp["Content-Disposition"] = 'attachment; filename="results.xlsx"'
        return resp


# ---------- Мероприятия и документы ----------

class EventListView(APIView):
    permission_classes = [ResultsAccess]

    @extend_schema(tags=TAGS, responses=s.EventSummarySerializer(many=True), description="Мероприятия со счётчиками участников, ID и документов.")
    def get(self, request):
        events = Event.objects.annotate(
            participants=Count("participations", distinct=True),
            with_ids=Count("participations", filter=Q(participations__participant__code__isnull=False), distinct=True),
        ).order_by("-date")
        docs = dict(IssuedDocument.objects.values_list("event_id").annotate(n=Count("id")))
        return Response(
            [
                {"id": e.id, "title": e.title, "date": e.date, "participants": e.participants, "with_ids": e.with_ids, "documents": docs.get(e.id, 0)}
                for e in events
            ]
        )


CERT_HEADERS = ["ФИО", "Команда", "Школа", "Класс", "Тематика", "Баллы", "Статус_награда", "Наставник", "Дата"]


class CertsSourceView(APIView):
    permission_classes = [OperatorsOnly]

    @extend_schema(tags=TAGS, responses=s.CertsSourceSerializer, description="Участники мероприятия в формате таблицы модуля дипломов.")
    def get(self, request, pk):
        event = get_object_or_404(Event, pk=pk)
        parts = Participation.objects.filter(event=event).select_related("participant__school").order_by("participant__last_name", "participant__first_name")
        rows = [CERT_HEADERS] + [
            [
                p.participant.full_name, p.team, p.participant.school.name, p.participant.school_class, p.theme, p.score,
                p.award or "Участник", p.mentor, f"{event.date:%d.%m.%Y}",
            ]
            for p in parts
        ]
        record(request, "certs.load", f"Участники мероприятия «{event.title}» загружены для печати дипломов", obj=event, pdn=True, rows=len(rows) - 1)
        return Response(
            {
                "event": {"id": event.id, "title": event.title, "date": event.date},
                "rows": rows,
                "participant_ids": [p.participant_id for p in parts],
            }
        )


class DocumentListView(APIView):
    permission_classes = [OperatorsOnly]

    @extend_schema(
        tags=TAGS,
        parameters=[OpenApiParameter("event", int), OpenApiParameter("q", str, description="Номер документа или ФИО"), OpenApiParameter("limit", int), OpenApiParameter("offset", int)],
        responses=s.DocumentPageSerializer,
        description="Реестр выданных документов.",
    )
    def get(self, request):
        qs = IssuedDocument.objects.select_related("participant__school", "event", "issued_by")
        if request.query_params.get("event"):
            qs = qs.filter(event_id=request.query_params["event"])
        q = (request.query_params.get("q") or "").strip()
        if q:
            qs = qs.filter(Q(number__icontains=q) | Q(participant__fio_key__contains=q.lower().replace("ё", "е")))
        count, items = _page(request, qs)
        return Response({"count": count, "results": s.DocumentSerializer(items, many=True).data})

    @extend_schema(
        tags=TAGS,
        request=s.DocumentIssueSerializer,
        responses={201: s.IssuedNumberSerializer(many=True), 400: DetailSerializer},
        description="Записать напечатанные документы в реестр. Возвращает присвоенные номера.",
    )
    def post(self, request):
        body = s.DocumentIssueSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        event = get_object_or_404(Event, pk=data["event_id"]) if data.get("event_id") else None
        ids = {i["participant_id"] for i in data["items"]}
        found = set(Participant.objects.filter(pk__in=ids).values_list("pk", flat=True))
        if ids - found:
            return Response({"detail": "Часть участников не найдена в реестре."}, status=status.HTTP_400_BAD_REQUEST)
        out = []
        with transaction.atomic():
            for item in data["items"]:
                doc = IssuedDocument.objects.create(
                    participant_id=item["participant_id"], event=event, kind=item["kind"],
                    template=item["template"], award=item["award"], issued_by=request.user,
                )
                out.append({"participant_id": doc.participant_id, "number": doc.number})
        record(
            request, "documents.issue",
            f"Выдано документов: {len(out)}" + (f" — «{event.title}»" if event else ""),
            obj=event, pdn=True, count=len(out), first=out[0]["number"], last=out[-1]["number"],
        )
        return Response(out, status=status.HTTP_201_CREATED)
