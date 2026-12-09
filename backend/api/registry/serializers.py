from rest_framework import serializers

from planner.models import Event, School
from registry.models import ImportBatch, IssuedDocument, Participant, Participation
from registry.normalize import norm_class, spaces


class RefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    name = serializers.CharField()


class EventRefSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    date = serializers.DateField()


class ParticipationSerializer(serializers.ModelSerializer):
    event = serializers.SerializerMethodField()

    class Meta:
        model = Participation
        fields = ["id", "event", "team", "theme", "award", "score", "mentor"]

    def get_event(self, obj) -> dict:
        return EventRefSerializer({"id": obj.event_id, "title": obj.event.title, "date": obj.event.date}).data


class DocumentSerializer(serializers.ModelSerializer):
    participant_name = serializers.CharField(source="participant.full_name")
    school = serializers.CharField(source="participant.school.name")
    event = serializers.SerializerMethodField()
    kind_label = serializers.CharField(source="get_kind_display")
    issued_by = serializers.SerializerMethodField()

    class Meta:
        model = IssuedDocument
        fields = ["id", "number", "participant", "participant_name", "school", "event", "kind", "kind_label", "template", "award", "issued_at", "issued_by"]

    def get_event(self, obj) -> dict | None:
        if obj.event_id is None:
            return None
        return EventRefSerializer({"id": obj.event_id, "title": obj.event.title, "date": obj.event.date}).data

    def get_issued_by(self, obj) -> str:
        return obj.issued_by.get_full_name() or obj.issued_by.username if obj.issued_by else ""


class ParticipantSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(read_only=True)
    school = serializers.SerializerMethodField()
    events = serializers.IntegerField(read_only=True, source="events_count", default=0)
    documents = serializers.IntegerField(read_only=True, source="documents_count", default=0)

    class Meta:
        model = Participant
        fields = [
            "id", "last_name", "first_name", "middle_name", "full_name", "school", "school_class", "birth_date",
            "login", "code", "ids_issued_at", "needs_review", "review_note", "events", "documents", "created_at",
        ]

    def get_school(self, obj) -> dict:
        return RefSerializer({"id": obj.school_id, "name": obj.school.name}).data


class ParticipantDetailSerializer(ParticipantSerializer):
    participations = ParticipationSerializer(many=True, read_only=True)
    issued_documents = DocumentSerializer(many=True, read_only=True, source="documents")

    class Meta(ParticipantSerializer.Meta):
        fields = ParticipantSerializer.Meta.fields + ["participations", "issued_documents"]


class ParticipantUpdateSerializer(serializers.ModelSerializer):
    school_id = serializers.PrimaryKeyRelatedField(queryset=School.objects.all(), source="school", required=False)

    class Meta:
        model = Participant
        fields = ["last_name", "first_name", "middle_name", "school_id", "school_class", "birth_date", "needs_review"]
        extra_kwargs = {"needs_review": {"help_text": "false — оператор проверил строку, отметка снимается."}}

    def validate_last_name(self, v):
        v = spaces(v)
        if not v:
            raise serializers.ValidationError("Укажите фамилию.")
        return v

    def validate_first_name(self, v):
        v = spaces(v)
        if not v:
            raise serializers.ValidationError("Укажите имя.")
        return v

    def validate_middle_name(self, v):
        return spaces(v)

    def validate_school_class(self, v):
        klass = norm_class(v)
        if klass is None:
            raise serializers.ValidationError("Класс вида «10А» или «7».")
        return klass

    def validate(self, attrs):
        if attrs.get("needs_review") is False:
            attrs["review_note"] = ""
        return attrs

    def update(self, instance, validated_data):
        review_note = validated_data.pop("review_note", None)
        if review_note is not None:
            instance.review_note = review_note
        return super().update(instance, validated_data)


class ParticipantPageSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    results = ParticipantSerializer(many=True)


class ImportRowSerializer(serializers.Serializer):
    row = serializers.IntegerField()
    last_name = serializers.CharField(allow_blank=True)
    first_name = serializers.CharField(allow_blank=True)
    middle_name = serializers.CharField(allow_blank=True)
    school = serializers.CharField(allow_blank=True)
    school_class = serializers.CharField(allow_blank=True)
    school_class_raw = serializers.CharField(allow_blank=True)
    birth_date = serializers.CharField(allow_null=True)
    team = serializers.CharField(allow_blank=True)
    theme = serializers.CharField(allow_blank=True)
    award = serializers.CharField(allow_blank=True)
    score = serializers.CharField(allow_blank=True)
    mentor = serializers.CharField(allow_blank=True)
    status = serializers.ChoiceField(choices=["new", "existing", "review", "duplicate", "error"])
    message = serializers.CharField(allow_blank=True)
    participant_id = serializers.IntegerField(allow_null=True)
    school_new = serializers.BooleanField()


class ImportStatsSerializer(serializers.Serializer):
    total = serializers.IntegerField()
    new = serializers.IntegerField()
    existing = serializers.IntegerField()
    review = serializers.IntegerField()
    duplicate = serializers.IntegerField()
    error = serializers.IntegerField()
    new_schools = serializers.IntegerField()


class ImportAppliedSerializer(serializers.Serializer):
    created = serializers.IntegerField()
    updated = serializers.IntegerField()
    review = serializers.IntegerField()
    participations = serializers.IntegerField()
    skipped = serializers.IntegerField()
    schools_created = serializers.IntegerField()


class ImportBatchSerializer(serializers.ModelSerializer):
    event = serializers.SerializerMethodField()
    created_by = serializers.SerializerMethodField()

    class Meta:
        model = ImportBatch
        fields = ["id", "file_name", "created_at", "created_by", "status", "event", "stats", "applied_at"]

    def get_event(self, obj) -> dict | None:
        return EventRefSerializer({"id": obj.event_id, "title": obj.event.title, "date": obj.event.date}).data if obj.event_id else None

    def get_created_by(self, obj) -> str:
        return (obj.created_by.get_full_name() or obj.created_by.username) if obj.created_by else ""


class ImportPreviewSerializer(serializers.Serializer):
    batch = ImportBatchSerializer()
    columns = serializers.ListField(child=serializers.CharField())
    stats = ImportStatsSerializer()
    rows = ImportRowSerializer(many=True)


class ImportUploadSerializer(serializers.Serializer):
    file = serializers.FileField()
    event_id = serializers.PrimaryKeyRelatedField(queryset=Event.objects.all(), required=False, allow_null=True)


class IssueSerializer(serializers.Serializer):
    participant_ids = serializers.ListField(child=serializers.IntegerField(), required=False)
    event_id = serializers.IntegerField(required=False)
    all_missing = serializers.BooleanField(default=False, help_text="Выдать всем, у кого ещё нет ID.")


class IssueResultSerializer(serializers.Serializer):
    issued = serializers.IntegerField()
    total = serializers.IntegerField()


class LookupSerializer(serializers.Serializer):
    value = serializers.CharField(max_length=64, help_text="Обезличенный код ES-XXXXX или логин.")
    reason = serializers.CharField(max_length=300, help_text="Зачем нужен ФИО — пишется в журнал.")

    def validate_reason(self, v):
        v = spaces(v)
        if len(v) < 5:
            raise serializers.ValidationError("Опишите причину запроса — она попадёт в журнал.")
        return v


class LookupResultSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    full_name = serializers.CharField()
    school = serializers.CharField()
    school_class = serializers.CharField()
    birth_date = serializers.DateField(allow_null=True)
    login = serializers.CharField()
    code = serializers.CharField()


class ResultRowSerializer(serializers.Serializer):
    code = serializers.CharField()
    school = serializers.CharField()
    school_class = serializers.CharField()
    event = serializers.CharField()
    event_date = serializers.DateField()
    team = serializers.CharField()
    theme = serializers.CharField()
    award = serializers.CharField()
    score = serializers.CharField()


class EventSummarySerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    date = serializers.DateField()
    participants = serializers.IntegerField()
    with_ids = serializers.IntegerField()
    documents = serializers.IntegerField()


class CertsSourceSerializer(serializers.Serializer):
    event = EventRefSerializer()
    rows = serializers.ListField(child=serializers.ListField(child=serializers.CharField(allow_blank=True)), help_text="Таблица в формате модуля дипломов: заголовок + строки.")
    participant_ids = serializers.ListField(child=serializers.IntegerField(), help_text="id участника для каждой строки данных.")


class DocumentItemSerializer(serializers.Serializer):
    participant_id = serializers.IntegerField()
    kind = serializers.ChoiceField(choices=IssuedDocument.Kind.choices)
    template = serializers.CharField(max_length=40, allow_blank=True, default="")
    award = serializers.CharField(max_length=100, allow_blank=True, default="")


class DocumentIssueSerializer(serializers.Serializer):
    event_id = serializers.IntegerField(required=False, allow_null=True)
    items = DocumentItemSerializer(many=True)

    def validate_items(self, v):
        if not v:
            raise serializers.ValidationError("Нет документов для записи.")
        if len(v) > 2000:
            raise serializers.ValidationError("Не больше 2000 документов за раз.")
        return v


class IssuedNumberSerializer(serializers.Serializer):
    participant_id = serializers.IntegerField()
    number = serializers.CharField()


class DocumentPageSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    results = DocumentSerializer(many=True)
