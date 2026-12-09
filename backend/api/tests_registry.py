"""Критерии устава 1–4, роли и журнал действий."""

import datetime
import re
import unittest
from unittest import mock

from django.contrib.auth.models import Group, User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import IntegrityError, connection, transaction
from django.test import TestCase
from django.test.client import Client

from audit.models import Entry
from planner.models import Building, Event, Lesson, MasterClass, Request, RequestDay, Room, RoomWindow, School
from registry.identifiers import base_login
from registry.models import IssuedDocument, Participant, Participation
from registry.normalize import norm_class, school_key, split_fio

from .roles import ADMIN, OPERATOR, PDN_OFFICER, ROLE_TITLES, VIEWER

API = "/api/v1"
CSV = (
    "ФИО;Школа;Класс;Статус_награда;Команда\n"
    "Иванов Иван Иванович;Школа № 27;5а;Победитель;Альфа\n"
    "петров  пётр;школа №27;5 Б;Участник;Бета\n"
    "Иванов Иван Иванович;ШКОЛА №27;5А;;\n"  # повтор строки 2
    ";Школа № 27;5а;;\n"  # нет ФИО
    "Сидорова Анна;Лицей 1580;10-а;Призёр;Гамма\n"
)


def user(name, role):
    u = User.objects.create_user(name, password="pass-12345-x")
    u.groups.add(Group.objects.get(name=ROLE_TITLES[role]))
    return u


class Base(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.op = user("op", OPERATOR)
        self.event = Event.objects.create(
            title="Образовательные бои", date=datetime.date(2026, 12, 15), time_from=datetime.time(10), time_to=datetime.time(15)
        )

    def login(self, u=None):
        self.client.force_login(u or self.op)
        self.client.get(f"{API}/auth/csrf/")

    def token(self):
        return self.client.cookies["csrftoken"].value

    def post(self, url, data=None, **kw):
        return self.client.post(f"{API}{url}", data or {}, content_type="application/json", HTTP_X_CSRFTOKEN=self.token(), **kw)

    def patch(self, url, data):
        return self.client.patch(f"{API}{url}", data, content_type="application/json", HTTP_X_CSRFTOKEN=self.token())

    def get(self, url, **params):
        return self.client.get(f"{API}{url}", params)

    def upload(self, content=CSV, name="list.csv", event=True):
        data = {"file": SimpleUploadedFile(name, content.encode("utf-8"))}
        if event:
            data["event_id"] = self.event.pk
        return self.client.post(f"{API}/registry/imports/", data, HTTP_X_CSRFTOKEN=self.token())

    def import_file(self, content=CSV):
        r = self.upload(content)
        self.assertEqual(r.status_code, 201, r.content)
        applied = self.post(f"/registry/imports/{r.json()['batch']['id']}/apply/")
        self.assertEqual(applied.status_code, 200, applied.content)
        return r.json(), applied.json()


class NormalizeTests(TestCase):
    def test_school_and_class(self):
        self.assertEqual(school_key("ГБОУ «Школа № 1535»"), school_key("гбоу школа №1535"))
        self.assertEqual(norm_class("10 а"), "10А")
        self.assertEqual(norm_class("10-A класс"), "10А")
        self.assertEqual(norm_class(""), "")
        self.assertIsNone(norm_class("сорок"))
        self.assertEqual(split_fio("  петрова-водкина   анна "), ("Петрова-Водкина", "Анна", ""))

    def test_login_matches_school_logins(self):
        # Тот же алгоритм, что в сервисе school-logins.
        self.assertEqual(base_login("Иванов", "Иван", "Иванович"), "ivanov.ii")
        self.assertEqual(base_login("Ёлкин", "Пётр", ""), "elkin.p")
        self.assertEqual(base_login("Щукина", "Юлия", "Ярославовна"), "schukina.yy")
        self.assertEqual(base_login("Петрова-Водкина", "Анна", ""), "petrovavodkina.a")


class ImportTests(Base):
    """Кр. 1: импорт без дублей; повторный импорт того же файла — 0 новых записей."""

    def test_preview_does_not_touch_db(self):
        self.login()
        r = self.upload()
        self.assertEqual(r.status_code, 201, r.content)
        stats = r.json()["stats"]
        self.assertEqual((stats["new"], stats["duplicate"], stats["error"], stats["total"]), (3, 1, 1, 5))
        self.assertEqual(stats["new_schools"], 2)
        self.assertEqual(Participant.objects.count(), 0)
        statuses = [row["status"] for row in r.json()["rows"]]
        self.assertEqual(statuses, ["new", "new", "duplicate", "error", "new"])

    def test_apply_then_reimport_gives_zero_new(self):
        self.login()
        _, first = self.import_file()
        self.assertEqual(first["created"], 3)
        self.assertEqual(first["schools_created"], 2)
        self.assertEqual(Participation.objects.filter(event=self.event).count(), 3)
        p = Participant.objects.get(last_name="Петров")
        self.assertEqual((p.first_name, p.school_class, p.school.name), ("Пётр", "5Б", "Школа № 27"))

        preview, again = self.import_file()
        self.assertEqual(preview["stats"]["new"], 0)
        self.assertEqual(preview["stats"]["existing"], 3)
        self.assertEqual(again["created"], 0)
        self.assertEqual(Participant.objects.count(), 3)
        self.assertEqual(School.objects.count(), 2)

    def test_school_from_catalog_is_matched(self):
        School.objects.create(name="Школа № 27")
        self.login()
        r = self.upload()
        self.assertEqual(r.json()["stats"]["new_schools"], 1)  # только лицей

    def test_class_change_is_flagged_not_duplicated(self):
        self.login()
        self.import_file()
        preview, applied = self.import_file("ФИО;Школа;Класс\nИванов Иван Иванович;Школа № 27;6А\n")
        self.assertEqual(preview["rows"][0]["status"], "review")
        self.assertEqual(applied["created"], 0)
        p = Participant.objects.get(last_name="Иванов")
        self.assertTrue(p.needs_review)
        self.assertEqual(p.school_class, "5А")
        # Оператор проверил — отметка снимается.
        r = self.patch(f"/registry/participants/{p.pk}/", {"school_class": "6а", "needs_review": False})
        self.assertEqual(r.status_code, 200, r.content)
        p.refresh_from_db()
        self.assertEqual((p.school_class, p.needs_review, p.review_note), ("6А", False, ""))

    def test_apply_twice_is_rejected(self):
        self.login()
        r = self.upload()
        url = f"/registry/imports/{r.json()['batch']['id']}/apply/"
        self.assertEqual(self.post(url).status_code, 200)
        self.assertEqual(self.post(url).status_code, 409)

    def test_bad_file(self):
        self.login()
        r = self.upload("Имя;Возраст\nВася;10\n")
        self.assertEqual(r.status_code, 400)
        self.assertIn("ФИО", r.json()["detail"])

    def test_xlsx(self):
        import io

        from openpyxl import Workbook

        wb = Workbook()
        ws = wb.active
        ws.append(["Список участников"])
        ws.append(["Фамилия", "Имя", "Отчество", "Школа", "Класс", "Дата рождения"])
        ws.append(["Кузнецова", "Мария", "Олеговна", "Школа № 57", "7в", datetime.datetime(2013, 4, 2)])
        buf = io.BytesIO()
        wb.save(buf)
        self.login()
        r = self.client.post(
            f"{API}/registry/imports/", {"file": SimpleUploadedFile("list.xlsx", buf.getvalue())}, HTTP_X_CSRFTOKEN=self.token()
        )
        self.assertEqual(r.status_code, 201, r.content)
        row = r.json()["rows"][0]
        self.assertEqual((row["last_name"], row["school_class"], row["birth_date"]), ("Кузнецова", "7В", "2013-04-02"))

    def test_viewer_cannot_import(self):
        self.login(user("v", VIEWER))
        self.assertEqual(self.upload().status_code, 403)


class IdentifierTests(Base):
    """Кр. 4: логин + обезличенный код; повторный запрос — прежние значения; поиск ФИО — только уполномоченный и с журналом."""

    def setUp(self):
        super().setUp()
        self.login()
        self.import_file()

    def test_issue_is_idempotent(self):
        r = self.post("/registry/identifiers/issue/", {"event_id": self.event.pk})
        self.assertEqual(r.json(), {"issued": 3, "total": 3})
        before = dict(Participant.objects.values_list("login", "code"))
        self.assertIn("ivanov.ii", before)
        self.assertTrue(all(re.fullmatch(r"ES-[2-9A-HJKMNP-Z]{5}", c) for c in before.values()))

        again = self.post("/registry/identifiers/issue/", {"all_missing": True})
        self.assertEqual(again.json()["issued"], 0)
        self.assertEqual(dict(Participant.objects.values_list("login", "code")), before)

    def test_namesake_gets_suffix(self):
        self.import_file("ФИО;Школа;Класс\nИванов Илья Игоревич;Школа № 99;8А\n")
        self.post("/registry/identifiers/issue/", {"all_missing": True})
        self.assertEqual(sorted(Participant.objects.filter(last_name="Иванов").values_list("login", flat=True)), ["ivanov.ii", "ivanov.ii2"])

    def test_lookup_only_for_pdn_officer_and_logged(self):
        self.post("/registry/identifiers/issue/", {"all_missing": True})
        code = Participant.objects.get(last_name="Сидорова").code
        self.assertEqual(self.post("/registry/identifiers/lookup/", {"value": code, "reason": "проверка результата"}).status_code, 403)

        self.login(user("pdn", PDN_OFFICER))
        self.assertEqual(self.post("/registry/identifiers/lookup/", {"value": code, "reason": ""}).status_code, 400)
        r = self.post("/registry/identifiers/lookup/", {"value": code.lower(), "reason": "Запрос родителя о дипломе"})
        self.assertEqual(r.status_code, 200, r.content)
        self.assertEqual(r.json()["full_name"], "Сидорова Анна")
        entry = Entry.objects.filter(action="ids.lookup").latest("id")
        self.assertEqual((entry.username, entry.pdn, entry.data["reason"]), ("pdn", True, "Запрос родителя о дипломе"))
        # Подробная запись модуля не дублируется общей записью middleware.
        self.assertFalse(Entry.objects.filter(action__startswith="api.").filter(summary__contains="/registry/").exists())

    def test_results_have_no_names(self):
        self.post("/registry/identifiers/issue/", {"all_missing": True})
        self.login(user("v", VIEWER))
        r = self.get("/registry/results/", event=self.event.pk)
        self.assertEqual(r.status_code, 200)
        self.assertEqual(len(r.json()), 3)
        text = r.content.decode()
        for name in ("Иванов", "Петров", "Сидорова", "ivanov"):
            self.assertNotIn(name, text)
        self.assertEqual(self.get("/registry/participants/").status_code, 403)
        x = self.get("/registry/results/xlsx/", event=self.event.pk)
        self.assertEqual(x.status_code, 200)
        self.assertTrue(Entry.objects.filter(action="results.export").exists())


class DocumentTests(Base):
    """Кр. 2: дипломы из базы по мероприятию и реестр выданных документов."""

    def test_certs_source_and_registry(self):
        self.login()
        self.import_file()
        src = self.get(f"/registry/events/{self.event.pk}/certs/").json()
        self.assertEqual(src["rows"][0][:3], ["ФИО", "Команда", "Школа"])
        self.assertEqual(len(src["rows"]) - 1, len(src["participant_ids"]))
        self.assertEqual(src["rows"][1][-1], "15.12.2026")
        items = [{"participant_id": pid, "kind": "part", "template": "blue-part"} for pid in src["participant_ids"]]
        r = self.post("/registry/documents/", {"event_id": self.event.pk, "items": items})
        self.assertEqual(r.status_code, 201, r.content)
        numbers = [x["number"] for x in r.json()]
        self.assertEqual(len(set(numbers)), 3)
        self.assertTrue(all(re.fullmatch(r"ИШ-\d{4}-\d{6}", n) for n in numbers))
        listing = self.get("/registry/documents/", q=numbers[0]).json()
        self.assertEqual(listing["count"], 1)
        # Участника с выданным документом удалить нельзя.
        pid = src["participant_ids"][0]
        resp = self.client.delete(f"{API}/registry/participants/{pid}/", HTTP_X_CSRFTOKEN=self.token())
        self.assertEqual(resp.status_code, 409)
        self.assertEqual(IssuedDocument.objects.count(), 3)
        self.assertTrue(Entry.objects.filter(action="documents.issue", pdn=True).exists())


class AdminTests(Base):
    def test_users_and_roles(self):
        self.login()
        self.assertEqual(self.get("/users/").status_code, 403)
        admin = user("boss", ADMIN)
        self.login(admin)
        r = self.post("/users/", {"username": "pdn2", "password": "Strong-pass-2026", "first_name": "Ольга", "roles": [PDN_OFFICER]})
        self.assertEqual(r.status_code, 201, r.content)
        self.assertEqual(r.json()["roles"], [PDN_OFFICER])
        weak = self.post("/users/", {"username": "x", "password": "123"})
        self.assertEqual(weak.status_code, 400)
        uid = r.json()["id"]
        r = self.patch(f"/users/{uid}/", {"roles": [VIEWER], "is_active": False})
        self.assertEqual((r.json()["roles"], r.json()["is_active"]), ([VIEWER], False))
        self.assertEqual(self.patch(f"/users/{admin.pk}/", {"roles": [OPERATOR]}).status_code, 400)
        self.assertTrue(Entry.objects.filter(action="user.roles").exists())

    def test_audit_logs_planner_changes_and_logins(self):
        token = (self.client.get(f"{API}/auth/csrf/"), self.client.cookies["csrftoken"].value)[1]
        self.client.post(f"{API}/auth/login/", {"username": "op", "password": "wrong"}, content_type="application/json", HTTP_X_CSRFTOKEN=token)
        self.assertTrue(Entry.objects.filter(action="auth.login_failed", username="op").exists())
        self.login()
        self.post("/planner/distribute/")
        entry = Entry.objects.filter(action__startswith="api.").latest("id")
        self.assertEqual((entry.username, entry.data["path"]), ("op", "/api/v1/planner/distribute/"))
        self.assertEqual(self.get("/audit/").status_code, 403)
        self.login(user("pdn", PDN_OFFICER))
        page = self.get("/audit/", pdn="1").json()
        self.assertTrue(all(e["pdn"] for e in page["results"]))


@unittest.skipUnless(connection.vendor == "postgresql", "ограничение есть только в PostgreSQL")
class RoomOverlapConstraintTests(Base):
    """Кр. 3: две записи не займут одну аудиторию — даже в обход проверок в коде."""

    def setUp(self):
        super().setUp()
        self.room = Room.objects.create(building=Building.objects.get(code="В"), number="101", capacity=30)
        RoomWindow.objects.create(room=self.room, date=self.event.date, time_from=datetime.time(9), time_to=datetime.time(17))
        self.mc = MasterClass.objects.create(title="Химия", duration_min=60)
        self.mc2 = MasterClass.objects.create(title="Физика", duration_min=60)
        school = School.objects.create(name="Школа № 1")
        req = Request.objects.create(
            school=school, school_name="Школа № 1", classes_text="9а", participants=10, contact_name="И",
            contact_position="учитель", phone="1", status=Request.Status.ACCEPTED,
        )
        RequestDay.objects.create(request=req, date=self.event.date, time_from=datetime.time(9), time_to=datetime.time(17))
        self.a = Lesson.objects.create(request=req, master_class=self.mc)
        self.b = Lesson.objects.create(request=req, master_class=self.mc2)
        self.start = datetime.datetime.combine(self.event.date, datetime.time(10))

    def place(self, lesson, minutes=0):
        lesson.room = self.room
        lesson.start_at = self.start + datetime.timedelta(minutes=minutes)
        lesson.end_at = lesson.start_at + datetime.timedelta(minutes=60)
        lesson.save()

    def test_db_rejects_overlap(self):
        self.place(self.a)
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.place(self.b, minutes=30)
        self.place(self.b, minutes=60)  # стык — можно

    def test_api_returns_409_on_race(self):
        self.place(self.a)
        self.login()
        # Имитация гонки: проверка в коде «не увидела» соседа, но база не пустила.
        from planner.rules import CheckResult

        with mock.patch("planner.services.check_placement", return_value=CheckResult([], [])):
            r = self.post(f"/planner/lessons/{self.b.pk}/place/", {"room_id": self.room.pk, "date": self.event.date.isoformat(), "start": "10:30"})
        self.assertEqual(r.status_code, 409, r.content)
        self.assertIn("занял", r.json()["detail"])
