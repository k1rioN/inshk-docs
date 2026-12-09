"""REST-слой планировщика: права, формы через JSON, ручная правка расписания."""

import datetime

from django.contrib.auth.models import Group, User
from django.test import TestCase
from django.test.client import Client

from planner.models import (
    Building,
    Event,
    Lesson,
    MasterClass,
    Request,
    Room,
    RoomWindow,
    ScheduleSettings,
    School,
    Teacher,
)

from .roles import OPERATOR, ROLE_TITLES, VIEWER

D = datetime.date.today() + datetime.timedelta(days=10)
API = "/api/v1"


class Base(TestCase):
    def setUp(self):
        self.client = Client(enforce_csrf_checks=True)
        self.op = User.objects.create_user("op", password="pass-12345-x")
        self.op.groups.add(Group.objects.get(name=ROLE_TITLES[OPERATOR]))
        self.building = Building.objects.get(code="В")
        self.room = Room.objects.create(building=self.building, number="509", capacity=30, pc_count=0, board_chalk=True)
        RoomWindow.objects.create(room=self.room, date=D, time_from=datetime.time(9), time_to=datetime.time(17))
        self.teacher = Teacher.objects.create(full_name="Петров П. П.")
        self.mc = MasterClass.objects.create(title="Химия", duration_min=60, teacher=self.teacher)
        self.mc2 = MasterClass.objects.create(title="Роботы", duration_min=90, needs_pc=True)

    def login(self, user=None):
        self.client.force_login(user or self.op)
        self.client.get(f"{API}/auth/csrf/")

    def token(self):
        return self.client.cookies["csrftoken"].value

    def post(self, url, data=None):
        return self.client.post(f"{API}{url}", data or {}, content_type="application/json", HTTP_X_CSRFTOKEN=self.token())

    def put(self, url, data):
        return self.client.put(f"{API}{url}", data, content_type="application/json", HTTP_X_CSRFTOKEN=self.token())

    def patch(self, url, data):
        return self.client.patch(f"{API}{url}", data, content_type="application/json", HTTP_X_CSRFTOKEN=self.token())

    def get(self, url, **params):
        return self.client.get(f"{API}{url}", params)

    def staff_request(self, **extra):
        payload = {
            "kind": "master_classes",
            "master_classes": [self.mc.pk],
            "school_name": "Школа № 57",
            "classes_text": "9а, 9б",
            "participants": 20,
            "contact_name": "Иванова",
            "contact_position": "классный руководитель",
            "phone": "+7 900 000-00-00",
            "days": [{"date": D.isoformat(), "time_from": "09:00", "time_to": "17:00"}],
            "accept_now": True,
        }
        payload.update(extra)
        return self.post("/planner/requests/", payload)


class PermissionTests(Base):
    def test_anonymous_rejected_viewer_read_only(self):
        self.assertEqual(self.get("/planner/requests/").status_code, 403)
        viewer = User.objects.create_user("v", password="pass-12345-x")
        viewer.groups.add(Group.objects.get(name=ROLE_TITLES[VIEWER]))
        self.login(viewer)
        # Наблюдатель читает только итоговое расписание (устав, роли): заявки с контактами школ,
        # сетка и справочники ему закрыты, менять он ничего не может.
        self.assertEqual(self.get("/planner/reports/day/", date=D.isoformat()).status_code, 200)
        self.assertEqual(self.get("/planner/reports/day/xlsx/", date=D.isoformat()).status_code, 200)
        for path in ("/planner/requests/", "/planner/grid/", "/planner/overview/", "/planner/catalog/"):
            self.assertEqual(self.get(path).status_code, 403, path)
        self.assertEqual(self.post("/planner/distribute/").status_code, 403)

    def test_public_form_is_open(self):
        r = self.get("/public/request-form/")
        self.assertEqual(r.status_code, 200)
        self.assertEqual([m["title"] for m in r.json()["master_classes"]], ["Роботы", "Химия"])


class RequestTests(Base):
    def test_create_accept_now_adds_school(self):
        self.login()
        r = self.staff_request()
        self.assertEqual(r.status_code, 201, r.content)
        body = r.json()
        self.assertEqual(body["status"], "accepted")
        self.assertTrue(School.objects.filter(name="Школа № 57").exists())
        self.assertEqual([l["title"] for l in body["lessons"]], ["Химия"])
        self.assertEqual(len(body["days"]), 1)

    def test_create_validation_errors_come_from_django_form(self):
        self.login()
        r = self.staff_request(master_classes=[], days=[])
        self.assertEqual(r.status_code, 400)
        errors = r.json()["form"]
        self.assertIn("master_classes", errors["fields"])
        self.assertIn("Укажите хотя бы один доступный день.", errors["non_field"])

    def test_list_tabs_and_search(self):
        self.login()
        self.staff_request()
        self.staff_request(school_name="Лицей 1580", accept_now=False)
        r = self.get("/planner/requests/", status="all", q="Лицей")
        self.assertEqual([x["school"] for x in r.json()["results"]], ["Лицей 1580"])
        tabs = {t["key"]: t["count"] for t in r.json()["tabs"]}
        self.assertEqual(tabs, {"new": 1, "accepted": 1, "rejected": 0, "all": 2})

    def test_edit_days_add_and_remove(self):
        self.login()
        req = self.staff_request(accept_now=False).json()
        day_id = req["days"][0]["id"]
        values = dict(req["edit_values"], participants=25)
        r = self.patch(
            f"/planner/requests/{req['id']}/",
            {"values": values, "days": [{"date": (D + datetime.timedelta(days=1)).isoformat(), "time_from": "10:00", "time_to": "12:00"}]},
        )
        self.assertEqual(r.status_code, 200, r.content)
        body = r.json()
        self.assertEqual(body["edit_values"]["participants"], 25)
        self.assertEqual([d["time_from"] for d in body["days"]], ["10:00"])
        self.assertNotEqual(body["days"][0]["id"], day_id)

    def test_accept_distribute_reject(self):
        self.login()
        req = self.staff_request(accept_now=False).json()
        r = self.post(f"/planner/requests/{req['id']}/distribute/")
        self.assertEqual(r.status_code, 400)
        self.post(f"/planner/requests/{req['id']}/accept/", {"school_id": None})
        r = self.post(f"/planner/requests/{req['id']}/distribute/")
        self.assertEqual(r.json()["lessons"][0]["status"], "assigned")
        self.assertEqual(r.json()["lessons"][0]["room"], "В-509")
        r = self.post(f"/planner/requests/{req['id']}/reject/")
        self.assertEqual(r.json()["status"], "rejected")
        self.assertEqual(r.json()["lessons"][0]["status"], "pending")

    def test_add_and_delete_lesson(self):
        self.login()
        req = self.staff_request().json()
        r = self.post(f"/planner/requests/{req['id']}/lessons/", {"master_class_id": self.mc2.pk})
        self.assertEqual(len(r.json()["lessons"]), 2)
        self.assertEqual(self.post(f"/planner/requests/{req['id']}/lessons/", {"master_class_id": self.mc2.pk}).status_code, 400)
        lesson_id = next(l["id"] for l in r.json()["lessons"] if l["title"] == "Роботы")
        r = self.client.delete(f"{API}/planner/lessons/{lesson_id}/", HTTP_X_CSRFTOKEN=self.token())
        self.assertEqual(r.status_code, 204)


class PublicFormTests(Base):
    def setUp(self):
        super().setUp()
        self.event = Event.objects.create(title="День инженера", date=D, time_from=datetime.time(10), time_to=datetime.time(15))
        self.event.master_classes.add(self.mc)

    def payload(self, **extra):
        data = {
            "kind": "event",
            "event": self.event.pk,
            "event_master_classes": [self.mc.pk],
            "school_name": "Школа № 1535",
            "classes_text": "9а",
            "participants": 15,
            "contact_name": "Соколова",
            "contact_position": "завуч",
            "phone": "1",
            "consent": True,
        }
        data.update(extra)
        return data

    def test_requires_csrf_and_consent(self):
        r = self.client.post(f"{API}/public/requests/", self.payload(), content_type="application/json")
        self.assertEqual(r.status_code, 403)
        self.client.get(f"{API}/auth/csrf/")
        r = self.post("/public/requests/", self.payload(consent=False))
        self.assertEqual(r.status_code, 400)
        self.assertIn("consent", r.json()["form"]["fields"])

    def test_submit_and_view_only_own(self):
        self.client.get(f"{API}/auth/csrf/")
        r = self.post("/public/requests/", self.payload(accept_now=True))
        self.assertEqual(r.status_code, 201, r.content)
        pk = r.json()["id"]
        self.assertEqual(Request.objects.get(pk=pk).status, "new")
        self.assertEqual(Request.objects.get(pk=pk).source, "form")
        self.assertEqual(self.get(f"/public/requests/{pk}/").json()["master_classes"], ["Химия"])
        other = Client()
        self.assertEqual(other.get(f"{API}/public/requests/{pk}/").status_code, 404)


class GridTests(Base):
    def setUp(self):
        super().setUp()
        self.login()
        self.req = self.staff_request().json()
        self.lesson_id = self.req["lessons"][0]["id"]

    def test_grid_shows_rooms_windows_unplaced(self):
        r = self.get("/planner/grid/", date=D.isoformat())
        body = r.json()
        self.assertEqual(body["rooms"][0]["windows"][0]["time_from"], "09:00")
        self.assertEqual([l["id"] for l in body["unplaced"]], [self.lesson_id])

    def test_place_warning_needs_force(self):
        # Время вне доступного дня заявки — мягкое правило.
        other = D + datetime.timedelta(days=1)
        RoomWindow.objects.create(room=self.room, date=other, time_from=datetime.time(9), time_to=datetime.time(17))
        body = {"date": other.isoformat(), "room_id": self.room.pk, "start": "10:00"}
        r = self.post(f"/planner/lessons/{self.lesson_id}/place/", body).json()
        self.assertFalse(r["ok"])
        self.assertTrue(r["warnings"])
        r = self.post(f"/planner/lessons/{self.lesson_id}/place/", {**body, "force": True}).json()
        self.assertTrue(r["ok"])
        self.assertEqual(r["lesson"]["start"], "10:00")

    def test_place_outside_window_is_error(self):
        body = {"date": D.isoformat(), "room_id": self.room.pk, "start": "16:30", "force": True}
        r = self.post(f"/planner/lessons/{self.lesson_id}/place/", body).json()
        self.assertFalse(r["ok"])
        self.assertTrue(r["errors"])

    def test_shrinking_window_releases_lesson(self):
        self.post(f"/planner/lessons/{self.lesson_id}/place/", {"date": D.isoformat(), "room_id": self.room.pk, "start": "15:00"})
        window = RoomWindow.objects.get(room=self.room, date=D)
        r = self.post("/planner/windows/", {"id": window.pk, "time_from": "09:00", "time_to": "12:00"})
        self.assertEqual(r.json(), {"released": 1})
        self.assertEqual(Lesson.objects.get(pk=self.lesson_id).status, "conflict")

    def test_teacher_change_and_unplace(self):
        t2 = Teacher.objects.create(full_name="Сидоров")
        r = self.post(f"/planner/lessons/{self.lesson_id}/teacher/", {"teacher_id": t2.pk}).json()
        self.assertEqual(r["lesson"]["teacher"], "Сидоров")
        self.post(f"/planner/lessons/{self.lesson_id}/place/", {"date": D.isoformat(), "room_id": self.room.pk, "start": "10:00"})
        self.post(f"/planner/lessons/{self.lesson_id}/unplace/")
        self.assertIsNone(Lesson.objects.get(pk=self.lesson_id).room_id)

    def test_overview(self):
        self.post("/planner/distribute/")
        r = self.get("/planner/overview/").json()
        self.assertEqual(r["lessons_on_date"], 1)
        self.assertEqual(r["date"], D.isoformat())
        self.assertEqual(r["upcoming"][0]["room"], "В-509")


class CatalogSettingsReportTests(Base):
    def setUp(self):
        super().setUp()
        self.login()

    def test_room_create_then_windows_inline(self):
        item = self.get("/planner/catalog/room/new/").json()
        self.assertIn("building", [f["name"] for f in item["fields"]])
        self.assertIsNone(item["inline"])
        values = {"building": str(self.building.pk), "number": "210", "capacity": 24, "pc_count": 12, "board_marker": True}
        r = self.post("/planner/catalog/room/", {"values": values})
        self.assertEqual(r.status_code, 201, r.content)
        pk = r.json()["id"]
        item = self.get(f"/planner/catalog/room/{pk}/").json()
        self.assertEqual(item["values"]["board_marker"], True)
        self.assertEqual([f["name"] for f in item["inline"]["fields"]], ["date", "time_from", "time_to"])
        rows = [{"date": D.isoformat(), "time_from": "10:00", "time_to": "14:00"}]
        r = self.put(f"/planner/catalog/room/{pk}/", {"values": item["values"], "inline": rows})
        self.assertEqual(r.status_code, 200, r.content)
        item = self.get(f"/planner/catalog/room/{pk}/").json()
        self.assertEqual(item["inline"]["rows"][0]["time_from"], "10:00")
        # Пустой список — окно удаляется.
        self.put(f"/planner/catalog/room/{pk}/", {"values": item["values"], "inline": []})
        self.assertFalse(RoomWindow.objects.filter(room_id=pk).exists())

    def test_inline_validation_error(self):
        rows = [{"date": D.isoformat(), "time_from": "14:00", "time_to": "10:00"}]
        item = self.get(f"/planner/catalog/room/{self.room.pk}/").json()
        r = self.put(f"/planner/catalog/room/{self.room.pk}/", {"values": item["values"], "inline": item["inline"]["rows"] + rows})
        self.assertEqual(r.status_code, 400)
        self.assertTrue(any(r.json()["inline"]["rows"]))

    def test_delete_protected(self):
        self.staff_request()
        r = self.client.delete(f"{API}/planner/catalog/master_class/{self.mc.pk}/", HTTP_X_CSRFTOKEN=self.token())
        self.assertEqual(r.status_code, 409)

    def test_list_search(self):
        r = self.get("/planner/catalog/master_class/", q="Хим").json()
        self.assertEqual([row["cells"][0] for row in r["rows"]], ["Химия"])
        self.assertIn("room", [s["kind"] for s in self.get("/planner/catalog/").json()])

    def test_settings_roundtrip(self):
        s = self.get("/planner/settings/").json()
        values = dict(s["values"], grid_step_min=15)
        self.assertEqual(self.put("/planner/settings/", {"values": values}).status_code, 200)
        self.assertEqual(ScheduleSettings.load().grid_step_min, 15)
        r = self.put("/planner/settings/", {"values": dict(values, grid_step_min=0)})
        self.assertEqual(r.status_code, 400)

    def test_reports_and_templates(self):
        self.staff_request()
        self.post("/planner/distribute/")
        r = self.get("/planner/reports/day/", date=D.isoformat()).json()
        self.assertEqual(r["rows"][0][1], "В-509")
        x = self.get("/planner/reports/day/xlsx/", date=D.isoformat())
        self.assertEqual(x.status_code, 200)
        self.assertTrue(x.content.startswith(b"PK"))
        self.assertEqual(self.get("/planner/reports/nope/").status_code, 404)
        self.assertTrue(self.get("/planner/certs/template.csv").content.startswith(b"\xef\xbb\xbf"))
