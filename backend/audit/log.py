"""Запись в журнал действий. Используется views, импортом, выдачей ID и документов."""

from .models import Entry


def client_ip(request):
    if request is None:
        return None
    forwarded = request.META.get("HTTP_X_FORWARDED_FOR", "")
    return (forwarded.split(",")[0].strip() or request.META.get("REMOTE_ADDR")) or None


def record(request, action, summary, *, obj=None, user=None, pdn=False, **data):
    """Пишет запись и помечает запрос, чтобы общий middleware не продублировал её."""
    user = user if user is not None else getattr(request, "user", None)
    if user is not None and not user.is_authenticated:
        user = None
    entry = Entry.objects.create(
        user=user,
        username=(user.get_username() if user else data.pop("username", "")),
        action=action,
        summary=summary[:300],
        object_type=obj._meta.model_name if obj is not None else data.pop("object_type", ""),
        object_id=str(obj.pk) if obj is not None else str(data.pop("object_id", "")),
        data=data,
        ip=client_ip(request),
        pdn=pdn,
    )
    if request is not None:
        # DRF оборачивает HttpRequest; middleware видит только исходный объект.
        getattr(request, "_request", request)._audit_recorded = True
    return entry
