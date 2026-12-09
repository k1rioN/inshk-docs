"""Ошибки базы, которые API отдаёт понятным текстом, а не 500."""

from django.db import IntegrityError
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_handler


def handler(exc, context):
    if isinstance(exc, IntegrityError) and "lesson_room_no_overlap" in str(exc):
        # Кр. 3: два одновременных запроса не могут занять одну аудиторию — проверяет сама база.
        return Response(
            {"detail": "Аудиторию в это время только что занял другой пользователь. Обновите сетку и выберите другое время."},
            status=status.HTTP_409_CONFLICT,
        )
    return drf_handler(exc, context)
