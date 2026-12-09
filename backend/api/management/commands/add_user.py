"""Создать сотрудника или поменять ему роли и пароль из командной строки.

    python manage.py add_user ivanova --role operator --name "Ирина Иванова"
    python manage.py add_user petrov --role admin --role pdn_officer

Пароль спрашивается дважды и на экран не выводится. Для существующего логина команда
заменяет роли (и пароль, если его ввести), остальное не трогает.
"""

from getpass import getpass

from django.contrib.auth import get_user_model, password_validation
from django.contrib.auth.models import Group
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError

from api.roles import ROLE_TITLES


class Command(BaseCommand):
    help = "Создаёт сотрудника с ролями (admin, operator, pdn_officer, viewer) или меняет роли существующему."

    def add_arguments(self, parser):
        parser.add_argument("username", help="логин для входа, например ivanova")
        parser.add_argument("--role", action="append", choices=list(ROLE_TITLES), required=True, help="роль; можно указать несколько раз")
        parser.add_argument("--name", default="", help="имя и фамилия, как показывать в интерфейсе")
        parser.add_argument("--keep-password", action="store_true", help="не спрашивать пароль у существующего пользователя")

    def handle(self, *args, username, role, name, keep_password, **opts):
        User = get_user_model()
        user = User.objects.filter(username=username).first()
        created = user is None
        if created:
            user = User(username=username)
        if name:
            first, _, last = name.strip().partition(" ")
            user.first_name, user.last_name = first, last

        if created or not keep_password:
            password = getpass("Пароль: ")
            if not password and not created:
                self.stdout.write("Пароль не меняю.")
            else:
                if password != getpass("Ещё раз: "):
                    raise CommandError("Пароли не совпали.")
                try:
                    password_validation.validate_password(password, user)
                except ValidationError as exc:
                    raise CommandError(" ".join(exc.messages)) from exc
                user.set_password(password)
        user.is_active = True
        user.save()

        managed = Group.objects.filter(name__in=ROLE_TITLES.values())
        user.groups.remove(*managed)
        user.groups.add(*Group.objects.filter(name__in=[ROLE_TITLES[r] for r in role]))
        titles = ", ".join(ROLE_TITLES[r] for r in role)
        self.stdout.write(self.style.SUCCESS(f"{'Создан' if created else 'Обновлён'} пользователь {username}: {titles}."))
