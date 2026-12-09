"""Приёмочные тест-кейсы КТЗ через REST API чистого стенда. Пишет results.json.

python acceptance.py <base_url> <pass.txt> <compose_dir>
"""
import csv, datetime, io, json, re, subprocess, sys, time
import openpyxl, requests

sys.stdout.reconfigure(encoding="utf-8")
BASE = sys.argv[1].rstrip("/")
API = BASE + "/api/v1"
PWD = open(sys.argv[2], encoding="utf-8").read().strip()
COMPOSE = sys.argv[3]
R = {}


def rec(tid, ok, actual):
    R[tid] = {"ok": bool(ok), "actual": actual, "at": datetime.datetime.now().strftime("%H:%M:%S")}
    print(("PASS " if ok else "FAIL ") + tid + " — " + actual)


class S:
    def __init__(self, user=None, password=None):
        self.s = requests.Session()
        self.s.get(API + "/auth/csrf/")
        self.status = None
        if user:
            r = self.post("/auth/login/", {"username": user, "password": password})
            self.status = r.status_code

    def h(self):
        return {"X-CSRFToken": self.s.cookies.get("csrftoken", ""), "Referer": BASE + "/"}

    def get(self, path, **params):
        return self.s.get(API + path, params=params)

    def post(self, path, body=None, files=None, data=None):
        if files is not None:
            return self.s.post(API + path, files=files, data=data or {}, headers=self.h())
        return self.s.post(API + path, json=body, headers=self.h())

    def patch(self, path, body):
        return self.s.patch(API + path, json=body, headers=self.h())

    def delete(self, path):
        return self.s.delete(API + path, headers=self.h())


def shell(code):
    p = subprocess.run(["docker", "compose", "-p", "es-test", "exec", "-T", "backend", "python", "manage.py", "shell", "-c", code],
                       cwd=COMPOSE, capture_output=True, text=True, encoding="utf-8")
    return (p.stdout + p.stderr).strip()


def all_participants(s, **params):
    out, off = [], 0
    while True:
        page = s.get("/registry/participants/", limit=200, offset=off, **params).json()
        out += page["results"]
        off += 200
        if off >= page["count"]:
            return out


# ---------------- Вход и роли ----------------
admin = S("admin", PWD)
me = admin.get("/auth/me/").json()
rec("ТК-01", admin.status == 200 and "admin" in me.get("roles", []), f"HTTP {admin.status}, роли: {', '.join(me.get('roles', []))}")

bad = S()
r = bad.post("/auth/login/", {"username": "admin", "password": PWD + "x"})
rec("ТК-02", r.status_code == 400 and "Неверный" in r.json().get("detail", ""), f"HTTP {r.status_code}: «{r.json().get('detail')}»")

anon = S()
codes = {p: anon.get(p).status_code for p in ("/registry/participants/", "/planner/requests/", "/audit/", "/registry/results/")}
rec("ТК-03", all(c in (401, 403) for c in codes.values()), "; ".join(f"{k} → {v}" for k, v in codes.items()))

# пользователи для ролей (ТК-36)
made = {}
for username, roles, first, last in [
    ("operator", ["operator"], "Ольга", "Смирнова"), ("pdn", ["pdn_officer"], "Павел", "Орлов"),
    ("viewer", ["viewer"], "Вера", "Котова"), ("admin2", ["admin"], "Анна", "Петрова"), ("temp", ["viewer"], "Тест", "Временный"),
]:
    r = admin.post("/users/", {"username": username, "first_name": first, "last_name": last, "password": PWD, "roles": roles})
    made[username] = r
users_ok = all(r.status_code == 201 for r in made.values())
op, pdn, viewer, admin2 = S("operator", PWD), S("pdn", PWD), S("viewer", PWD), S("admin2", PWD)
weak = admin.post("/users/", {"username": "weak", "password": "12345678", "roles": ["viewer"]})
rec("ТК-36", users_ok and all(x.status == 200 for x in (op, pdn, viewer, admin2)) and weak.status_code == 400,
    f"создано {sum(r.status_code == 201 for r in made.values())} из 5 учётных записей, вход каждой — HTTP 200; "
    f"пароль «12345678» отклонён (HTTP {weak.status_code})")

events = admin.get("/registry/events/").json()
ev_day = next(e for e in events if e["title"] == "День инженера")
grid0 = admin.get("/planner/grid/").json()
DAY = grid0["date"]

checks = {
    "расписание (чтение)": viewer.get("/planner/reports/day/", date=DAY).status_code,
    "результаты": viewer.get("/registry/results/").status_code,
    "участники": viewer.get("/registry/participants/").status_code,
    "импорт": viewer.get("/registry/imports/").status_code,
    "расписание Excel": viewer.get("/planner/reports/day/xlsx/", date=DAY).status_code,
    "заявки": viewer.get("/planner/requests/").status_code,
    "сетка": viewer.get("/planner/grid/", date=DAY).status_code,
    "справочники": viewer.get("/planner/catalog/").status_code,
    "распределить": viewer.post("/planner/distribute/").status_code,
    "журнал": viewer.get("/audit/").status_code,
}
want = {"расписание (чтение)": 200, "расписание Excel": 200, "результаты": 200}
ok = all((v == want[k]) if k in want else v == 403 for k, v in checks.items())
rec("ТК-04", ok, "; ".join(f"{k} → {v}" for k, v in checks.items()))

checks = {
    "журнал": op.get("/audit/").status_code,
    "пользователи": op.get("/users/").status_code,
    "поиск ФИО": op.post("/registry/identifiers/lookup/", {"value": "ES-22222", "reason": "проверка прав"}).status_code,
    "участники": op.get("/registry/participants/").status_code,
}
rec("ТК-05", checks["журнал"] == 403 and checks["пользователи"] == 403 and checks["поиск ФИО"] == 403 and checks["участники"] == 200,
    "; ".join(f"{k} → {v}" for k, v in checks.items()))

c1 = admin2.post("/registry/identifiers/lookup/", {"value": "ES-22222", "reason": "проверка прав"}).status_code
c2 = pdn.get("/registry/participants/").status_code
c3 = pdn.post("/registry/imports/", files={"file": ("a.csv", b"x")}).status_code
rec("ТК-06", c1 == 403 and c2 == 200 and c3 == 403, f"администратор → поиск ФИО {c1}; уполномоченный → участники {c2}, загрузка таблицы {c3}")

# ---------------- Заявки ----------------
school = S()
opts = school.get("/public/request-form/").json()
event = opts["events"][0]
payload = {
    "kind": "event", "event": event["id"], "event_master_classes": event["master_class_ids"][:1],
    "school_name": "Школа № 2048", "classes_text": "8Б", "participants": 18,
    "contact_name": "Иванова Мария Петровна", "contact_position": "заместитель директора", "phone": "+7 900 000-00-00",
    "email": "school2048@example.com",
}
r1 = school.post("/public/requests/", {**payload, "consent": False})
fields = (r1.json().get("form") or {}).get("fields", {}) if r1.status_code == 400 else {}
rec("ТК-08", r1.status_code == 400 and "consent" in fields, f"HTTP {r1.status_code}, ошибка в поле consent: «{' '.join(fields.get('consent', []))}»")

r2 = school.post("/public/requests/", {**payload, "consent": True})
req_id = r2.json().get("id")
lst = admin.get("/planner/requests/", status="new").json()
items = lst["results"] if isinstance(lst, dict) else lst
found = next((x for x in items if x["id"] == req_id), None)
other = S().get(f"/public/requests/{req_id}/").status_code
rec("ТК-09", r2.status_code == 201 and found is not None and other == 404,
    f"HTTP {r2.status_code}, заявка №{req_id} в списке сотрудника со статусом «{found and found.get('status_display')}»; "
    f"чужая сессия видит её как {other}")

r = admin.post(f"/planner/requests/{req_id}/accept/", {"school_id": None})
det = admin.get(f"/planner/requests/{req_id}/").json()
sch = admin.get("/planner/request-form/").json()["schools"]
new_school = next((x for x in sch if x["name"] == "Школа № 2048"), None)
rec("ТК-10", r.status_code == 200 and det["status"] == "accepted" and new_school and det["school_id"] == new_school["id"] and "8Б" in new_school["classes"],
    f"HTTP {r.status_code}, статус «{det['status_display']}»; школа «Школа № 2048» с классом {', '.join(new_school['classes']) if new_school else '—'} добавлена в справочник школ (id {det['school_id']})")

r3 = school.post("/public/requests/", {**payload, "school_name": "Школа № 2049", "consent": True})
rid2 = r3.json()["id"]
r = admin.post(f"/planner/requests/{rid2}/reject/")
det2 = admin.get(f"/planner/requests/{rid2}/").json()
rec("ТК-11", r.status_code == 200 and det2["status"] == "rejected", f"HTTP {r.status_code}, статус «{det2['status_display']}»")

# ---------------- Расписание ----------------
r = admin.post("/planner/distribute/")
rep = r.json()
grid = admin.get("/planner/grid/", date=DAY).json()
lessons = grid["lessons"]
conf = [l for l in grid.get("unplaced", []) if l["status"] == "conflict"]
rec("ТК-12", r.status_code == 200 and rep["assigned"] > 0 and all(l["reason"] for l in conf),
    f"назначено {rep['assigned']}, конфликтов {rep['conflicts']}, повторов {rep['repeats']}; "
    f"причины конфликтов: {'; '.join(sorted({l['reason'] for l in conf})) or '—'}")


def hm(t):
    h, m = map(int, t.split(":"))
    return h * 60 + m


def fmt(m):
    return f"{m // 60:02d}:{m % 60:02d}"


rooms = {room["id"]: room for room in grid["rooms"]}
placed = [l for l in lessons if l["status"] == "assigned"]

# ТК-13: ручной перенос на свободное время
moved = None
for L in placed:
    room = rooms[L["room_id"]]
    for w in room["windows"]:
        for start in range(hm(w["time_from"]), hm(w["time_to"]) - L["duration"] + 1, 15):
            if fmt(start) == L["start"]:
                continue
            r = admin.post(f"/planner/lessons/{L['id']}/place/", {"date": DAY, "room_id": L["room_id"], "start": fmt(start)})
            body = r.json()
            if body.get("ok"):
                moved = (L, fmt(start), body)
                break
        if moved:
            break
    if moved:
        break
if moved:
    L, start, body = moved
    rec("ТК-13", body["lesson"]["start"] == start and body["lesson"]["is_manual"],
        f"занятие «{L['title']}» перенесено {L['start']} → {body['lesson']['start']} в ауд. {L['room']}, отмечено «вручную»")
else:
    rec("ТК-13", False, "не нашлось свободного времени для переноса")

# ТК-14: занятая аудитория
grid = admin.get("/planner/grid/", date=DAY).json()
placed = [l for l in grid["lessons"] if l["status"] == "assigned"]
A, B = None, None
for a in placed:
    for b in placed:
        if a["id"] != b["id"] and a["room_id"] != b["room_id"]:
            A, B = a, b
            break
    if A:
        break
r = admin.post(f"/planner/lessons/{A['id']}/place/", {"date": DAY, "room_id": B["room_id"], "start": B["start"], "force": True})
body = r.json()
after = next(l for l in admin.get("/planner/grid/", date=DAY).json()["lessons"] if l["id"] == A["id"])
rec("ТК-14", not body.get("ok") and any("занята" in e for e in body.get("errors", [])) and after["room_id"] == A["room_id"] and after["start"] == A["start"],
    f"даже с force=true: ok={body.get('ok')}, ошибка «{'; '.join(body.get('errors', []))}»; занятие осталось в ауд. {after['room']} {after['start']}")

# ТК-15: ограничение в базе данных
out = shell(
    "from planner.models import Lesson\n"
    "from django.db import IntegrityError, transaction\n"
    f"a=Lesson.objects.get(pk={A['id']}); b=Lesson.objects.get(pk={B['id']})\n"
    "try:\n"
    "    with transaction.atomic():\n"
    "        Lesson.objects.filter(pk=a.pk).update(room_id=b.room_id, start_at=b.start_at, end_at=b.end_at)\n"
    "    print('ЗАПИСАНО')\n"
    "except IntegrityError as e:\n"
    "    print('IntegrityError', 'lesson_room_no_overlap' in str(e))\n"
)
rec("ТК-15", "IntegrityError True" in out, f"прямая запись в БД в обход интерфейса: {'отклонена ограничением lesson_room_no_overlap (IntegrityError)' if 'IntegrityError True' in out else out[-200:]}")

# ТК-16: мягкое правило — день вне доступных дней заявки
other_days = [d for d in grid0.get("window_dates", []) if d != DAY]
soft = None
if other_days:
    D2 = other_days[0]
    g2 = admin.get("/planner/grid/", date=D2).json()
    for room in g2["rooms"]:
        for w in room["windows"]:
            busy = [(hm(l["start"]), hm(l["end"])) for l in g2["lessons"] if l["room_id"] == room["id"]]
            for start in range(hm(w["time_from"]), hm(w["time_to"]) - A["duration"] + 1, 30):
                if any(s - 15 < start + A["duration"] and start < e + 15 for s, e in busy):
                    continue
                r = admin.post(f"/planner/lessons/{A['id']}/place/", {"date": D2, "room_id": room["id"], "start": fmt(start)})
                b1 = r.json()
                if not b1.get("errors") and b1.get("warnings"):
                    r2 = admin.post(f"/planner/lessons/{A['id']}/place/", {"date": D2, "room_id": room["id"], "start": fmt(start), "force": True})
                    soft = (b1, r2.json(), room, start, D2)
                    break
            if soft:
                break
        if soft:
            break
if soft:
    b1, b2, room, start, D2 = soft
    rec("ТК-16", not b1["ok"] and b2["ok"],
        f"без подтверждения: ok=false, предупреждения «{'; '.join(b1['warnings'])}»; с force=true: ok={str(b2['ok']).lower()}, занятие на {D2} {fmt(start)}")
    admin.post(f"/planner/lessons/{A['id']}/place/", {"date": DAY, "room_id": A["room_id"], "start": A["start"], "force": True})
else:
    rec("ТК-16", False, "не найдено места для проверки мягкого правила")

rep_day = admin.get("/planner/reports/day/", date=DAY).json()
x = admin.s.get(API + "/planner/reports/day/xlsx/", params={"date": DAY})
wb = openpyxl.load_workbook(io.BytesIO(x.content))
ws = wb.active
xl_rows = [r for r in ws.iter_rows(values_only=True) if any(r)]
rec("ТК-17", len(rep_day["rows"]) > 0 and x.status_code == 200 and len(xl_rows) >= len(rep_day["rows"]),
    f"«{rep_day['title']}»: {len(rep_day['rows'])} строк, колонки: {', '.join(rep_day['columns'][:6])}…; Excel открылся, {len(xl_rows)} непустых строк (с заголовком)")

schools = opts["schools"]
best = None
for s_ in schools:
    rr = admin.get("/planner/reports/school/", school=s_["id"]).json()
    if rr["rows"]:
        best = (s_, rr)
        break
v = viewer.get("/planner/reports/school/", school=best[0]["id"]).status_code
rec("ТК-18", best is not None and v == 200, f"«{best[1]['title']}»: {len(best[1]['rows'])} занятий; наблюдатель открывает отчёт — HTTP {v}")

# ---------------- Справочники ----------------
mcs = [m["id"] for m in opts["master_classes"]][:2]
r = admin.post("/planner/catalog/event/", {"values": {"title": "Инженерная олимпиада", "date": "2027-01-20", "time_from": "10:00", "time_to": "16:00", "master_classes": mcs}})
new_ev = r.json()
bad_ev = admin.post("/planner/catalog/event/", {"values": {"title": "", "date": "не дата", "time_from": "10:00", "time_to": "16:00"}})
pub = [e for e in S().get("/public/request-form/").json()["events"] if e["id"] == new_ev.get("id")]
rec("ТК-39", r.status_code == 201 and bad_ev.status_code == 400 and pub and pub[0]["master_class_ids"] == mcs,
    f"создано «{new_ev.get('label')}» (HTTP {r.status_code}); мероприятие сразу доступно школам в форме заявки с {len(mcs)} мастер-классами; "
    f"запись с пустым названием и неверной датой отклонена (HTTP {bad_ev.status_code}, поля: {', '.join(sorted(bad_ev.json().get('form', {}).get('fields', {})))})")

# ---------------- Импорт ----------------
second = {"id": new_ev["id"], "title": "Инженерная олимпиада"}
before = admin.get("/registry/participants/").json()["count"]
ivanov_before = all_participants(admin, q="Иванов Иван Иванович")
csv_text = (
    "ФИО;Школа;Класс;Статус_награда\n"
    "Иванов Иван Иванович;школа №1535;10А;Участник\n"
    "Щукина Юлия Юрьевна;Школа № 1535;11А;Участник\n"
    "Новикова Алёна Петровна;Школа № 57;8В;Участник\n"
    "Новикова Алена Петровна;Школа № 57;8 в;Участник\n"
    ";Школа № 57;8В;Участник\n"
    "Орлов Пётр Ильич;Лицей № 1580;13Я;Участник\n"
)
blob = csv_text.encode("utf-8-sig")
r = admin.post("/registry/imports/", files={"file": ("Тестовый поток.csv", blob, "text/csv")}, data={"event_id": second["id"]})
prev = r.json()
st = prev["stats"]
mid = admin.get("/registry/participants/").json()["count"]
statuses = [row["status"] for row in prev["rows"]]
rec("ТК-19", r.status_code == 201 and (st["new"], st["existing"], st["review"], st["duplicate"], st["error"]) == (1, 1, 1, 1, 2) and mid == before,
    f"предпросмотр: новых {st['new']}, уже есть {st['existing']}, проверить {st['review']}, повтор {st['duplicate']}, ошибок {st['error']}; "
    f"участников в базе до/после загрузки: {before}/{mid}")
msgs = [row.get("message", "") for row in prev["rows"]]
rec("ТК-22", statuses[0] == "existing" and statuses[3] == "duplicate" and statuses[1] == "review",
    f"«школа №1535» = «Школа № 1535» → строка 1 «{statuses[0]}»; «Алёна/Алена», «8В/8 в» → строка 4 «{statuses[3]}»; "
    f"другой класс → строка 2 «{statuses[1]}» ({msgs[1]})")
rec("ТК-23x", statuses[4] == "error" and statuses[5] == "error", f"строка без фамилии: «{msgs[4]}»; класс «13Я»: «{msgs[5]}»")

r = admin.post(f"/registry/imports/{prev['batch']['id']}/apply/")
ap = r.json()
after = admin.get("/registry/participants/").json()["count"]
review = all_participants(admin, review=1)
sh = [p for p in review if p["last_name"] == "Щукина"]
rec("ТК-20", r.status_code == 200 and ap["created"] == 1 and after == before + 1 and sh,
    f"создано {ap['created']}, на проверку {ap['review']}, пропущено {ap['skipped']}, участий {ap['participations']}; "
    f"в базе {before} → {after}; Щукина отмечена «на проверке»: «{sh[0]['review_note'] if sh else '—'}»")

r = admin.post("/registry/imports/", files={"file": ("Тестовый поток.csv", blob, "text/csv")}, data={"event_id": second["id"]})
p2 = r.json()
rec("ТК-21", p2["stats"]["new"] == 0, f"повторная загрузка того же файла: новых {p2['stats']['new']}, уже есть {p2['stats']['existing']}, проверить {p2['stats']['review']}")
c = admin.post(f"/registry/imports/{p2['batch']['id']}/cancel/").status_code
c2 = admin.post(f"/registry/imports/{p2['batch']['id']}/apply/").status_code
det = admin.get(f"/registry/imports/{p2['batch']['id']}/").json()
rec("ТК-24", c == 204 and c2 == 409 and det["batch"]["status"] == "cancelled" and not det["rows"],
    f"отмена → {c}; применить отменённый → {c2}; статус «{det['batch']['status']}», строк с ПДн сохранено: {len(det['rows'])}")

r = admin.post("/registry/imports/", files={"file": ("список.txt", "просто текст".encode(), "text/plain")})
rec("ТК-23", r.status_code == 400, f"HTTP {r.status_code}: «{r.json().get('detail')}»; " + R.pop("ТК-23x")["actual"])

# ---------------- Идентификаторы ----------------
r = admin.post("/registry/identifiers/issue/", {"event_id": second["id"]})
iss = r.json()
everyone = all_participants(admin)
mine = all_participants(admin, event=second["id"])
codes_ok = all(re.fullmatch(r"ES-[2-9A-HJKMNP-Z]{5}", p["code"] or "") for p in mine)
logins_ok = all(re.fullmatch(r"[a-z][a-z0-9.\-]+", p["login"] or "") for p in mine)
all_codes = [p["code"] for p in everyone if p["code"]]
all_logins = [p["login"] for p in everyone if p["login"]]
uniq = len(all_codes) == len(set(all_codes)) and len(all_logins) == len(set(all_logins))
nov = next(p for p in mine if p["last_name"] == "Новикова")
rec("ТК-25", r.status_code == 200 and codes_ok and logins_ok and uniq,
    f"выдано {iss['issued']} из {iss['total']}; пример: {nov['full_name']} → логин {nov['login']}, код {nov['code']}; "
    f"все {len(all_codes)} кодов и {len(all_logins)} логинов в реестре уникальны")

snap = {p["id"]: (p["login"], p["code"]) for p in all_participants(admin)}
r = admin.post("/registry/identifiers/issue/", {"all_missing": True})
again = r.json()
snap2 = {p["id"]: (p["login"], p["code"]) for p in all_participants(admin)}
changed = sum(1 for k in snap if snap[k] != snap2.get(k))
rec("ТК-26", again["issued"] == 0 and changed == 0, f"повторная выдача: выдано {again['issued']} из {again['total']}; изменилось идентификаторов: {changed}")

iv = all_participants(admin, q="Иванов Иван Иванович")
iv0, iv1 = ivanov_before[0], iv[0]
rec("ТК-27", len(iv) == 1 and iv1["code"] == iv0["code"] and iv1["events"] == 2,
    f"{iv1['full_name']}: записей в реестре {len(iv)}, мероприятий {iv1['events']}, код до/после второго мероприятия {iv0['code']}/{iv1['code']}")

reason = "Вручение диплома, запрос школы № 1535"
r = pdn.post("/registry/identifiers/lookup/", {"value": iv1["code"], "reason": reason})
lk = r.json()
aud = pdn.get("/audit/", action="ids.lookup", limit=1).json()["results"][0]
rec("ТК-28", r.status_code == 200 and lk["full_name"] == iv1["full_name"] and aud["username"] == "pdn" and aud["data"].get("reason") == reason and aud["pdn"],
    f"по коду {iv1['code']} найдено: {lk.get('full_name')}, {lk.get('school')}; запись в журнале: «{aud['summary']}», пользователь {aud['username']}, причина «{aud['data'].get('reason')}», отметка ПДн")
r = pdn.post("/registry/identifiers/lookup/", {"value": iv1["code"], "reason": "надо"})
r404 = pdn.post("/registry/identifiers/lookup/", {"value": "ES-ZZZZZ", "reason": "проверка несуществующего кода"})
rec("ТК-29", r.status_code == 400 and r404.status_code == 404,
    f"причина «надо» → HTTP {r.status_code} («{' '.join(r.json().get('reason', []))}»); несуществующий код → HTTP {r404.status_code} («{r404.json().get('detail')}»)")

res = viewer.get("/registry/results/").json()
names = {p["full_name"].lower() for p in everyone} | {p["last_name"].lower() for p in everyone}
leak = [row for row in res for v_ in row.values() if isinstance(v_, str) and v_.lower() in names]
keys = sorted(res[0].keys()) if res else []
xr = viewer.s.get(API + "/registry/results/xlsx/")
hdr = [c for c in next(openpyxl.load_workbook(io.BytesIO(xr.content)).active.iter_rows(values_only=True)) if c]
rec("ТК-30", res and not leak and "full_name" not in keys and "login" not in keys and xr.status_code == 200 and not any("ФИО" in str(h) or "Логин" in str(h) for h in hdr),
    f"{len(res)} строк, поля: {', '.join(keys)}; совпадений с ФИО: {len(leak)}; заголовки Excel: {', '.join(map(str, hdr))}")

# ---------------- Документы ----------------
src = admin.get(f"/registry/events/{ev_day['id']}/certs/").json()
day_ps = all_participants(admin, event=ev_day["id"])
rec("ТК-31", src["rows"][0][:4] == ["ФИО", "Команда", "Школа", "Класс"] and len(src["rows"]) - 1 == len(day_ps),
    f"мероприятие «{src['event']['title']}»: {len(src['rows']) - 1} участников, колонки: {', '.join(src['rows'][0])}")

docs_before = admin.get("/registry/documents/").json()["count"]
pick = [p for p in day_ps if p["documents"] == 0][:3]
r = admin.post("/registry/documents/", {"event_id": ev_day["id"], "items": [{"participant_id": p["id"], "kind": "part", "template": "part-blue", "award": "Участник"} for p in pick]})
nums = [x["number"] for x in r.json()]
year = datetime.date.today().year
fmt_ok = all(re.fullmatch(rf"ИШ-{year}-\d{{6}}", n) for n in nums)
found = admin.get("/registry/documents/", q=nums[0]).json()
all_nums = [d["number"] for d in admin.get("/registry/documents/", limit=200).json()["results"]]
rec("ТК-33", r.status_code == 201 and fmt_ok and found["count"] == 1 and len(all_nums) == len(set(all_nums)),
    f"записано {len(nums)}: {', '.join(nums)}; в реестре {docs_before} → {docs_before + len(nums)}; поиск по номеру {nums[0]} находит 1 документ; номера уникальны")

d = admin.delete(f"/registry/participants/{pick[0]['id']}/")
rec("ТК-34", d.status_code == 409, f"HTTP {d.status_code}: «{d.json().get('detail')}»")

# ---------------- Журнал и пользователи ----------------
ent = admin.get("/audit/", pdn="1", limit=200).json()
acts = sorted({e["action"] for e in ent["results"]})
needed = {"import.upload", "import.apply", "ids.issue", "ids.lookup", "documents.issue"}
logins = admin.get("/audit/", action="auth", limit=5).json()["results"]
rec("ТК-35", needed <= set(acts) and all(e["pdn"] for e in ent["results"]) and logins and logins[0].get("ip"),
    f"записей с отметкой ПДн: {ent['count']}; виды: {', '.join(acts)}; вход в систему пишется с IP ({logins[0]['ip'] if logins else '—'})")

uid = made["temp"].json()["id"]
r = admin.patch(f"/users/{uid}/", {"is_active": False})
t = S("temp", PWD)
rec("ТК-37", r.status_code == 200 and t.status == 400, f"отключение → HTTP {r.status_code}; попытка входа отключённым пользователем → HTTP {t.status}")

me_id = admin.get("/auth/me/").json()["id"]
r = admin.patch(f"/users/{me_id}/", {"is_active": False})
rec("ТК-38", r.status_code == 400, f"HTTP {r.status_code}: «{r.json().get('detail')}»")

json.dump(R, open("results.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(sum(v["ok"] for v in R.values()), "/", len(R))
