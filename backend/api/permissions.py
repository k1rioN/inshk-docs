"""Права по ролям (устав, раздел «Роли»).

admin — всё; operator — работа с заявками, участниками, ID и документами;
pdn_officer — просмотр участников, поиск ФИО по ID, журнал; viewer — только чтение
расписания и обезличенных результатов.
"""

from rest_framework.permissions import SAFE_METHODS, BasePermission

from .roles import ADMIN, OPERATOR, PDN_OFFICER, VIEWER, has_role


class _Roles(BasePermission):
    read: tuple[str, ...] = ()
    write: tuple[str, ...] = ()
    message = "Недостаточно прав для этого действия."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        roles = self.read + self.write if request.method in SAFE_METHODS else self.write
        return has_role(user, *roles)


class ParticipantsAccess(_Roles):
    read = (PDN_OFFICER,)
    write = (ADMIN, OPERATOR)


class OperatorsOnly(_Roles):
    write = (ADMIN, OPERATOR)
    read = ()


class LookupAccess(_Roles):
    """Поиск ФИО по идентификатору — только уполномоченный по ПДн."""

    message = "Искать ФИО по идентификатору может только уполномоченный по персональным данным."
    write = (PDN_OFFICER,)


class ResultsAccess(_Roles):
    read = (ADMIN, OPERATOR, PDN_OFFICER, VIEWER)


class AuditAccess(_Roles):
    read = (ADMIN, PDN_OFFICER)


class AdminOnly(_Roles):
    read = (ADMIN,)
    write = (ADMIN,)
