"""Администрирование: пользователи и роли, журнал действий."""

from django.contrib.auth.models import Group, User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from drf_spectacular.utils import OpenApiParameter, extend_schema
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from audit.log import record
from audit.models import Entry

from .permissions import AdminOnly, AuditAccess
from .planner.common import DetailSerializer
from .roles import ADMIN, ROLE_TITLES, user_roles

ROLE_CHOICES = list(ROLE_TITLES)


class UserSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    username = serializers.CharField()
    first_name = serializers.CharField()
    last_name = serializers.CharField()
    full_name = serializers.CharField()
    roles = serializers.ListField(child=serializers.ChoiceField(choices=ROLE_CHOICES))
    is_active = serializers.BooleanField()
    is_superuser = serializers.BooleanField()
    last_login = serializers.DateTimeField(allow_null=True)


class UserWriteSerializer(serializers.Serializer):
    username = serializers.RegexField(r"^[\w.@+-]+$", max_length=150, required=False, error_messages={"invalid": "Латиница, цифры и . @ + - _"})
    first_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    last_name = serializers.CharField(max_length=150, required=False, allow_blank=True)
    password = serializers.CharField(max_length=128, required=False, trim_whitespace=False, write_only=True)
    roles = serializers.ListField(child=serializers.ChoiceField(choices=ROLE_CHOICES), required=False)
    is_active = serializers.BooleanField(required=False)


class RoleSerializer(serializers.Serializer):
    code = serializers.CharField()
    title = serializers.CharField()


class UsersPayloadSerializer(serializers.Serializer):
    users = UserSerializer(many=True)
    roles = RoleSerializer(many=True)


def user_data(u):
    return {
        "id": u.id, "username": u.username, "first_name": u.first_name, "last_name": u.last_name,
        "full_name": u.get_full_name() or u.username, "roles": user_roles(u), "is_active": u.is_active,
        "is_superuser": u.is_superuser, "last_login": u.last_login,
    }


def _set_roles(user, roles):
    groups = Group.objects.filter(name__in=[ROLE_TITLES[r] for r in roles])
    managed = Group.objects.filter(name__in=ROLE_TITLES.values())
    user.groups.remove(*managed)
    user.groups.add(*groups)


def _check_password(password, user):
    try:
        validate_password(password, user)
    except DjangoValidationError as exc:
        raise serializers.ValidationError({"password": list(exc.messages)}) from exc


class UserListView(APIView):
    permission_classes = [AdminOnly]

    @extend_schema(tags=["admin"], responses=UsersPayloadSerializer, description="Пользователи и справочник ролей.")
    def get(self, request):
        users = User.objects.prefetch_related("groups").order_by("-is_active", "last_name", "username")
        return Response(
            {"users": [user_data(u) for u in users], "roles": [{"code": c, "title": t} for c, t in ROLE_TITLES.items()]}
        )

    @extend_schema(tags=["admin"], request=UserWriteSerializer, responses={201: UserSerializer, 400: DetailSerializer})
    def post(self, request):
        body = UserWriteSerializer(data=request.data)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        if not data.get("username") or not data.get("password"):
            raise serializers.ValidationError({"username": ["Укажите логин и пароль."]} if not data.get("username") else {"password": ["Укажите пароль."]})
        if User.objects.filter(username__iexact=data["username"]).exists():
            raise serializers.ValidationError({"username": ["Такой логин уже есть."]})
        user = User(username=data["username"], first_name=data.get("first_name", ""), last_name=data.get("last_name", ""))
        _check_password(data["password"], user)
        with transaction.atomic():
            user.set_password(data["password"])
            user.save()
            _set_roles(user, data.get("roles", []))
        record(request, "user.create", f"Создан пользователь {user.username}", obj=user, roles=data.get("roles", []))
        return Response(user_data(user), status=status.HTTP_201_CREATED)


class UserDetailView(APIView):
    permission_classes = [AdminOnly]

    @extend_schema(tags=["admin"], request=UserWriteSerializer, responses={200: UserSerializer, 400: DetailSerializer})
    def patch(self, request, pk):
        user = get_object_or_404(User, pk=pk)
        body = UserWriteSerializer(data=request.data, partial=True)
        body.is_valid(raise_exception=True)
        data = body.validated_data
        if user.pk == request.user.pk and (data.get("is_active") is False or ("roles" in data and ADMIN not in data["roles"] and not user.is_superuser)):
            return Response({"detail": "Нельзя отключить себя или снять с себя роль администратора."}, status=status.HTTP_400_BAD_REQUEST)
        changes = []
        with transaction.atomic():
            for f in ("first_name", "last_name", "is_active"):
                if f in data and getattr(user, f) != data[f]:
                    setattr(user, f, data[f])
                    changes.append(f)
            if data.get("password"):
                _check_password(data["password"], user)
                user.set_password(data["password"])
                changes.append("password")
            user.save()
            if "roles" in data and set(data["roles"]) != set(user_roles(user)):
                before = user_roles(user)
                _set_roles(user, data["roles"])
                changes.append("roles")
                record(request, "user.roles", f"Роли {user.username}: {', '.join(before) or '—'} → {', '.join(data['roles']) or '—'}", obj=user, before=before, after=data["roles"])
        if changes and changes != ["roles"]:
            record(request, "user.update", f"Изменён пользователь {user.username}", obj=user, fields=[c for c in changes if c != "roles"])
        user.refresh_from_db()
        return Response(user_data(user))


class AuditEntrySerializer(serializers.ModelSerializer):
    class Meta:
        model = Entry
        fields = ["id", "created_at", "username", "action", "summary", "object_type", "object_id", "data", "ip", "pdn"]


class AuditPageSerializer(serializers.Serializer):
    count = serializers.IntegerField()
    results = AuditEntrySerializer(many=True)


class AuditListView(APIView):
    permission_classes = [AuditAccess]

    @extend_schema(
        tags=["admin"],
        parameters=[
            OpenApiParameter("q", str, description="Поиск по описанию, логину, id объекта"),
            OpenApiParameter("pdn", bool, description="Только действия с персональными данными"),
            OpenApiParameter("action", str, description="Префикс действия: ids, import, user, api…"),
            OpenApiParameter("limit", int),
            OpenApiParameter("offset", int),
        ],
        responses=AuditPageSerializer,
        description="Журнал действий, новые сверху.",
    )
    def get(self, request):
        qs = Entry.objects.all()
        p = request.query_params
        if p.get("pdn") in ("1", "true"):
            qs = qs.filter(pdn=True)
        if p.get("action"):
            qs = qs.filter(action__startswith=p["action"])
        if p.get("q"):
            q = p["q"].strip()
            qs = qs.filter(Q(summary__icontains=q) | Q(username__icontains=q) | Q(object_id=q))
        try:
            limit = min(max(int(p.get("limit", 50)), 1), 200)
            offset = max(int(p.get("offset", 0)), 0)
        except ValueError:
            limit, offset = 50, 0
        return Response({"count": qs.count(), "results": AuditEntrySerializer(qs[offset : offset + limit], many=True).data})
