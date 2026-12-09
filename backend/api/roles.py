"""Роли платформы (устав, раздел «Роли»). Храним как группы Django.

Код роли — стабильный идентификатор для фронтенда; название — для людей.
Суперпользователь получает все роли автоматически.
"""

ADMIN = "admin"
OPERATOR = "operator"
PDN_OFFICER = "pdn_officer"
VIEWER = "viewer"

ROLE_TITLES = {
    ADMIN: "Администратор",
    OPERATOR: "Оператор",
    PDN_OFFICER: "Уполномоченный по ПДн",
    VIEWER: "Наблюдатель",
}

GROUP_NAMES = {code: title for code, title in ROLE_TITLES.items()}


def user_roles(user) -> list[str]:
    if not user.is_authenticated:
        return []
    if user.is_superuser:
        return list(ROLE_TITLES)
    names = set(user.groups.values_list("name", flat=True))
    return [code for code, title in ROLE_TITLES.items() if title in names]


def has_role(user, *roles: str) -> bool:
    return bool(set(roles) & set(user_roles(user)))
