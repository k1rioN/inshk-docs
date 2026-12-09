"""Общая запись в журнал для всех изменяющих запросов к API.

Модули с персональными данными пишут подробные записи сами (audit.log.record);
здесь — всё остальное: заявки, сетка, справочники, настройки планировщика.
"""

from django.urls import Resolver404, resolve

from .log import record

METHODS = {"POST": "создание или действие", "PUT": "изменение", "PATCH": "изменение", "DELETE": "удаление"}
SKIP = {"api:csrf", "api:login", "api:logout"}


class AuditMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if (
            request.method in METHODS
            and request.path.startswith("/api/")
            and response.status_code < 400
            and not getattr(request, "_audit_recorded", False)
            and getattr(request, "user", None) is not None
            and request.user.is_authenticated
        ):
            try:
                match = resolve(request.path)
                name = f"{match.namespace}:{match.url_name}" if match.namespace else match.url_name or ""
                kwargs = match.kwargs
            except Resolver404:
                name, kwargs = "", {}
            if name not in SKIP:
                record(
                    request,
                    f"api.{(name or 'request').split(':')[-1]}",
                    f"{METHODS[request.method].capitalize()}: {request.path}",
                    object_id=next(iter(kwargs.values()), ""),
                    method=request.method,
                    path=request.path,
                    status=response.status_code,
                )
        return response
