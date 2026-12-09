"""КТЗ и протокол тестирования: HTML → PDF (headless Chrome), номера страниц (PyMuPDF).

python build.py <папка для PDF>
"""
import html, json, pathlib, shutil, subprocess, sys
import fitz

from cases import CASES, CRITERIA, SECTIONS

sys.stdout.reconfigure(encoding="utf-8")
D = pathlib.Path(__file__).parent
OUT = pathlib.Path(sys.argv[1])
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
FONT = r"C:\Windows\Fonts\segoeui.ttf"
e = html.escape

RES = json.load(open(D / "прогон" / "results.json", encoding="utf-8"))
RES.update(json.load(open(D / "прогон" / "extra.json", encoding="utf-8")))
for c in CASES:
    c["res"] = RES[c["run"]]

DATE = "09.12.2026"
BUILD = "engineering-school.zip, SHA-256 a8d4762a205bbabf…"
SEC = dict(SECTIONS)


def crit_chips(c):
    return "".join(f'<span class="kr-chip{" alt" if k == "Роли" else ""}">{e(k)}</span>' for k in c["crit"])


def cover(kicker, title, sub, meta):
    cells = "".join(f"<div><span>{e(k)}</span>{v}</div>" for k, v in meta)
    return f"""<div class="cover"><img class="logo" src="img/logo-white.png" alt="Московский Политех"><img class="loop" src="img/loop-red.svg" alt="">
<div class="kicker">{e(kicker)}</div><h1>{title}</h1><div class="sub">{e(sub)}</div><div class="meta">{cells}</div></div>"""


def head(title):
    return f'<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>{e(title)}</title><link rel="stylesheet" href="doc.css"><link rel="stylesheet" href="extra.css"></head><body>'


ENV_ROWS = [
    ("Стенд", "Локальный компьютер, Windows 11 Pro, Docker Desktop (Engine 29.1.3, Compose 2.40)"),
    ("Сервисы", "PostgreSQL 16.16 · Python 3.12 + Django 5.2 + DRF 3.18 (gunicorn) · nginx 1.29 · сервис резервного копирования"),
    ("Интерфейс", "React 19, сборка Vite 8; браузер Google Chrome 158"),
    ("Адрес", "http://localhost:8092 (порт задан при создании .env)"),
]

DATA_ROWS = [
    ("Справочники", "корпуса, 8 аудиторий с окнами на 16.12 и 18.12.2026, преподаватели, мастер-классы, мероприятие «День инженера» (16.12.2026), 5 школ"),
    ("Заявки", "5 принятых заявок школ на «День инженера»"),
    ("Участники", "11 участников «Дня инженера» с логинами и кодами, 5 выданных дипломов; импорт «Олимпиада, второй поток» в предпросмотре"),
    ("Учётные записи", "admin (суперпользователь), operator, pdn (уполномоченный по ПДн), viewer, admin2 (только «Администратор»), temp — создаются в ходе кейсов раздела 1"),
]


def ktz():
    o = [head("КТЗ — платформа Инженерной школы")]
    o.append(cover("Платформа Инженерной школы", "Комплект<br>тестовых заданий",
                   "Приёмочное тестирование веб-платформы по критериям устава проекта: сценарии, шаги и ожидаемые результаты.",
                   [("Версия", "1.0 · декабрь 2026"), ("Тест-кейсов", f"{len(CASES)} в {len(SECTIONS)} разделах"),
                    ("Основание", "Устав проекта, Приложение 2 — критерии приёмки")]))
    o.append('<div class="sec-head"><h2>1. Общие сведения</h2></div>')
    o.append("""<table class="kv">
<tr><th>Объект</th><td>Веб-платформа Инженерной школы Московского Политеха: заявки и расписание, реестр участников, идентификаторы, дипломы и сертификаты, журнал действий, роли.</td></tr>
<tr><th>Цель</th><td>Проверить, что платформа выполняет критерии приёмки 1–5 устава и требования к ролям и защите персональных данных.</td></tr>
<tr><th>Виды проверок</th><td>Функциональное приёмочное тестирование (через интерфейс и программный интерфейс REST API, которым пользуется интерфейс); проверка прав доступа; регрессионные автотесты; проверка развёртывания и резервного копирования.</td></tr>
<tr><th>Результат</th><td>Протокол тестирования с фактическим результатом каждого кейса.</td></tr>
</table>""")
    o.append("<h3>Среда тестирования</h3><table class='kv'>" + "".join(f"<tr><th>{e(a)}</th><td>{e(b)}</td></tr>" for a, b in ENV_ROWS) + "</table>")
    o.append("<h3>Тестовые данные</h3><p>Стенд разворачивается с нуля из архива по инструкции ЗАПУСК.md, демо-данные загружает команда <code>python manage.py demo_registry</code>. "
             "Персональные данные в демо-наборе вымышленные.</p><table class='kv'>" + "".join(f"<tr><th>{e(a)}</th><td>{e(b)}</td></tr>" for a, b in DATA_ROWS) + "</table>")
    o.append("""<h3>Правила прохождения</h3><ul>
<li>Кейс <b>пройден</b>, если фактический результат совпадает с ожидаемым полностью; иначе — <b>не пройден</b>, и заводится дефект.</li>
<li>Кейсы выполняются по порядку: часть из них использует данные, созданные предыдущими.</li>
<li>Платформа <b>принимается</b>, если пройдены все кейсы с приоритетом «Высокий» и нет открытых дефектов высокой важности.</li>
<li>После исправления дефекта весь комплект прогоняется повторно на новой сборке.</li></ul>""")

    o.append('<div class="pb"></div><div class="sec-head"><h2>2. Матрица трассировки</h2></div>')
    o.append("<p class='lead'>Какие кейсы подтверждают каждый критерий приёмки устава и требования к ролям.</p><table><tr><th style='width:9%'>Критерий</th><th>Формулировка</th><th style='width:30%'>Тест-кейсы</th></tr>")
    for k, text in CRITERIA.items():
        ids = ", ".join(c["id"] for c in CASES if k in c["crit"])
        o.append(f"<tr><td><b>{e(k)}</b></td><td>{e(text)}</td><td>{ids}</td></tr>")
    o.append("</table>")
    o.append("<h3>Состав комплекта</h3><table><tr><th>Раздел</th><th class='c'>Кейсов</th><th class='c'>Высокий приоритет</th><th>Номера</th></tr>")
    for key, name in SECTIONS:
        cs = [c for c in CASES if c["sec"] == key]
        o.append(f"<tr><td>{e(name)}</td><td class='c'>{len(cs)}</td><td class='c'>{sum(c['prio'] == 'Высокий' for c in cs)}</td><td>{cs[0]['id']} – {cs[-1]['id']}</td></tr>")
    o.append(f"<tr class='total'><td>Итого</td><td class='c'>{len(CASES)}</td><td class='c'>{sum(c['prio'] == 'Высокий' for c in CASES)}</td><td></td></tr></table>")

    for n, (key, name) in enumerate(SECTIONS, 3):
        o.append(f'<div class="pb"></div><div class="sec-head"><span class="n">{n}</span><h2>{e(name)}</h2></div>')
        for c in [c for c in CASES if c["sec"] == key]:
            steps = "".join(f"<li>{e(s)}</li>" for s in c["steps"])
            o.append(f"""<div class="tc"><div class="tc-h"><span class="tc-id">{c['id']}</span><span class="tc-t">{e(c['title'])}</span>{crit_chips(c)}<span class="prio {'hi' if c['prio'] == 'Высокий' else ''}">{c['prio']}</span></div>
<table class="tc-b"><tr><th>Предусловия</th><td>{e(c['pre'])}</td></tr><tr><th>Шаги</th><td><ol>{steps}</ol></td></tr>
<tr><th>Ожидаемый результат</th><td>{e(c['exp'])}</td></tr><tr><th>Проверка</th><td class="api">{e(c['api'])}</td></tr></table></div>""")
    o.append("</body></html>")
    return "\n".join(o)


def protocol():
    passed = sum(c["res"]["ok"] for c in CASES)
    o = [head("Протокол тестирования — платформа Инженерной школы")]
    o.append(cover("Платформа Инженерной школы", "Протокол<br>тестирования",
                   "Результаты приёмочного тестирования веб-платформы по комплекту тестовых заданий (КТЗ) версии 1.0.",
                   [("Дата", DATE), ("Итог", f"пройдено {passed} из {len(CASES)}"), ("Сборка", "архив engineering-school.zip от 09.12.2026")]))
    o.append('<div class="sec-head"><h2>1. Общие сведения</h2></div><table class="kv">')
    for a, b in [
        ("Объект", "Веб-платформа Инженерной школы Московского Политеха"),
        ("Основание", "Комплект тестовых заданий (КТЗ) v1.0; устав проекта, Приложение 2 — критерии приёмки 1–5"),
        ("Сборка", BUILD + " (с исправлением дефекта Д-1). Итоговый архив для передачи — SHA-256 8dadd6fa32111682…: та же сборка плюс исправление замечания З-1 в docker-compose.yml"),
        ("Дата и место", f"{DATE}, локальный стенд проектной команды"),
        ("Способ выполнения", "Кейсы ТК-01…ТК-39 (кроме ТК-07, ТК-19 и ТК-37) выполнены автоматизированным сценарием через REST API платформы — тот же интерфейс, которым пользуется веб-приложение. ТК-07 и ТК-37 — в браузере Chrome (управление через DevTools Protocol). ТК-19 — прямой записью в базу данных через Django shell. ТК-40…ТК-43 — командами сборки, развёртывания и резервного копирования."),
        ("Прогонов", "2: первый выявил дефект Д-1, второй — полный повторный прогон на исправленной сборке, развёрнутой с нуля"),
    ]:
        o.append(f"<tr><th>{e(a)}</th><td>{e(b)}</td></tr>")
    o.append("</table><h3>Среда</h3><table class='kv'>" + "".join(f"<tr><th>{e(a)}</th><td>{e(b)}</td></tr>" for a, b in ENV_ROWS) + "</table>")

    o.append("<h3>Сводка</h3>")
    o.append(f"""<div class="stats"><div><b>{len(CASES)}</b><span>кейсов выполнено</span></div><div class="ok"><b>{passed}</b><span>пройдено</span></div>
<div class="bad"><b>{len(CASES) - passed}</b><span>не пройдено</span></div><div><b>1</b><span>дефект найден и исправлен</span></div></div>""")
    o.append("<table class='keep'><tr><th>Раздел</th><th class='c'>Кейсов</th><th class='c'>Пройдено</th><th class='c'>Не пройдено</th></tr>")
    for key, name in SECTIONS:
        cs = [c for c in CASES if c["sec"] == key]
        p = sum(c["res"]["ok"] for c in cs)
        o.append(f"<tr><td>{e(name)}</td><td class='c'>{len(cs)}</td><td class='c yes'>{p}</td><td class='c'>{len(cs) - p}</td></tr>")
    o.append(f"<tr class='total'><td>Итого</td><td class='c'>{len(CASES)}</td><td class='c yes'>{passed}</td><td class='c'>{len(CASES) - passed}</td></tr></table>")

    o.append('<div class="sec-head" style="margin-top:8mm"><h2>2. Выполнение критериев приёмки</h2></div><table><tr><th style="width:9%">Критерий</th><th>Формулировка</th><th style="width:22%">Кейсы</th><th style="width:13%" class="c">Итог</th></tr>')
    for k, text in CRITERIA.items():
        cs = [c for c in CASES if k in c["crit"]]
        ok = all(c["res"]["ok"] for c in cs)
        o.append(f"<tr><td><b>{e(k)}</b></td><td>{e(text)}</td><td>{', '.join(c['id'] for c in cs)}</td><td class='c'><span class='st {'st-new' if ok else 'st-err'}'>{'выполнен' if ok else 'не выполнен'}</span></td></tr>")
    o.append("</table>")
    o.append("""<p class="muted" style="font-size:8.8pt">Критерий 5 в части «применяется в согласованных процессах» подтверждается после опытной эксплуатации у заказчика; тестирование подтверждает готовность приложения и наличие документации (руководство пользователя, ЗАПУСК.md, DEPLOY.md).</p>""")

    o.append('<div class="pb"></div><div class="sec-head"><h2>3. Результаты по кейсам</h2></div>')
    o.append("<table class='res'><tr><th style='width:8%'>№</th><th style='width:27%'>Кейс</th><th>Фактический результат</th><th style='width:11%' class='c'>Статус</th></tr>")
    for key, name in SECTIONS:
        o.append(f"<tr class='grp'><td colspan='4'>{e(name)}</td></tr>")
        for c in [c for c in CASES if c["sec"] == key]:
            st = "<span class='st st-new'>пройден</span>" if c["res"]["ok"] else "<span class='st st-err'>не пройден</span>"
            o.append(f"<tr><td><b>{c['id']}</b></td><td>{e(c['title'])}<div class='crit'>{crit_chips(c)}</div></td><td>{e(c['res']['actual'])}</td><td class='c'>{st}</td></tr>")
    o.append("</table>")

    o.append('<div class="pb"></div><div class="sec-head"><h2>4. Дефекты и замечания</h2></div>')
    o.append("""<div class="defect"><div class="tc-h"><span class="tc-id">Д-1</span><span class="tc-t">Наблюдатель получал данные заявок с контактами школ</span><span class="prio hi">Высокая</span><span class="st st-new">исправлен</span></div>
<table class="tc-b">
<tr><th>Где найден</th><td>ТК-04, прогон 1 (09.12.2026, 03:33).</td></tr>
<tr><th>Фактически</th><td>Под ролью «Наблюдатель» запрос списка заявок вернул HTTP 200 вместо 403: ФИО, должность, телефон и e-mail контактных лиц школ. Также были открыты на чтение сетка на день и справочники. В интерфейсе пункта «Заявки» у наблюдателя нет, но данные отдавал сервер.</td></tr>
<tr><th>Ожидалось</th><td>Наблюдатель читает только итоговое расписание и обезличенные результаты (устав, роли).</td></tr>
<tr><th>Причина</th><td>Общее правило доступа планировщика (IsPlannerStaff) пропускало наблюдателя на любые запросы чтения.</td></tr>
<tr><th>Исправление</th><td>Правило IsPlannerStaff оставлено только администратору и оператору; для итогового расписания и его выгрузки в Excel добавлено отдельное правило ScheduleReadAccess с чтением для наблюдателя. Файлы: backend/api/planner/common.py, backend/api/planner/misc.py. Автотест PermissionTests дополнен проверкой: заявки, сетка, сводка и справочники для наблюдателя — 403, отчёт и Excel — 200.</td></tr>
<tr><th>Повторная проверка</th><td>Прогон 2 на сборке, развёрнутой с нуля: ТК-04 пройден, все 43 кейса пройдены, автотесты 93/93.</td></tr>
</table></div>""")
    o.append("""<h3>Замечания (не дефекты)</h3><table><tr><th style="width:7%">№</th><th>Замечание</th><th style="width:38%">Рекомендация</th></tr>
<tr><td>З-1</td><td>Сервис резервного копирования делал первую копию сразу при запуске стенда — до того, как сервер применил миграции. Эта копия была пустой (863 байта); следующие, через 24 часа, — полными (ТК-43).</td><td><b>Исправлено 09.12.2026:</b> сервис backup запускается после готовности backend (docker-compose.yml, depends_on: backend — service_healthy). Проверено на стенде, развёрнутом с нуля из исправленного архива: первая копия — 92 КБ, 29 таблиц с данными.</td></tr>
<tr><td>З-2</td><td>Линтер выдаёт 16 предупреждений only-export-components: в файлах компонентов экспортируются ещё и константы.</td><td>На работу приложения не влияет; при случае вынести константы в отдельные модули.</td></tr>
</table>
<h3>Ограничения тестирования</h3><ul>
<li>Тестирование проведено на локальном стенде с вымышленными данными; нагрузочное тестирование и проверка на сервере заказчика не проводились.</li>
<li>Печать на физическом принтере не проверялась: проверен единый PDF, который печатается с теми же настройками (A4, альбомная, масштаб 100 %, без полей).</li>
<li>Интерфейс проверялся в Google Chrome; другие браузеры не проверялись.</li></ul>""")

    o.append('<div class="pb"></div><div class="sec-head"><h2>5. Заключение</h2></div>')
    o.append(f"""<p class="lead">По результатам повторного прогона пройдены все {len(CASES)} тест-кейсов КТЗ, автотесты серверной части (93 из 93) и проверки сборки интерфейса.
Единственный найденный дефект (Д-1, доступ наблюдателя к данным заявок) исправлен и перепроверен. Критерии приёмки 1–4 и требования к ролям выполнены; по критерию 5 приложение готово к опытной эксплуатации, документация передана.</p>
<p>Платформа рекомендуется к передаче заказчику для опытной эксплуатации.</p>
<p class='muted' style='font-size:8.4pt'>Исходные данные прогона (сценарии и ответы системы) сохранены в папке «исходники PDF/тестирование/прогон»: acceptance.py, ui_tests.py, results.json, extra.json, run1_defect.txt.</p>""")
    o.append("""<h3>Подтверждения из прогона</h3><div class="two">
<figure><img src="img/ui_viewer_requests.jpg"><figcaption><b>ТК-07.</b> Наблюдатель по прямой ссылке на «Заявки» — «Недостаточно прав».</figcaption></figure>
<figure><img src="img/ui_certs_done.jpg"><figcaption><b>ТК-37.</b> PDF собран, 11 документов записаны в реестр с номерами.</figcaption></figure></div>
<figure style="width:46%;margin-left:auto;margin-right:auto"><img src="img/pdf_p1.png"><figcaption><b>ТК-37.</b> Первый лист скачанного PDF: диплом победителя, ФИО в дательном падеже.</figcaption></figure>""")
    o.append("""<div class="sign"><div><span>Тестирование провёл</span><i></i><em>подпись / ФИО</em></div><div><span>Результаты принял</span><i></i><em>подпись / ФИО</em></div><div><span>Дата</span><i></i><em>09.12.2026</em></div></div>""")
    o.append("</body></html>")
    return "\n".join(o)


def render(name, content, pdf_name, footer):
    (D / f"{name}.html").write_text(content, encoding="utf-8")
    tmp = D / f"{name}.tmp.pdf"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--allow-file-access-from-files",
                    f"--user-data-dir={D / 'chrome-profile'}", f"--print-to-pdf={tmp}", (D / f"{name}.html").as_uri()],
                   check=True, capture_output=True, timeout=180)
    doc = fitz.open(tmp)
    n = len(doc)
    for i, pg in enumerate(doc):
        if i == 0:
            continue
        r = pg.rect
        pg.insert_text((45, r.height - 24), footer, fontsize=7.5, fontname="segoe", fontfile=FONT, color=(0.55, 0.55, 0.6))
        pg.insert_text((r.width - 66, r.height - 24), f"{i + 1} / {n}", fontsize=8, fontname="segoe", fontfile=FONT, color=(0.45, 0.45, 0.5))
    doc.set_metadata({"title": pdf_name, "author": "Команда проекта «Автоматизация бизнес-процессов Инженерной школы»"})
    out = OUT / f"{pdf_name}.pdf"
    doc.save(out, garbage=3, deflate=True)
    doc.close()
    tmp.unlink()
    prev = D / "preview" / name
    prev.mkdir(parents=True, exist_ok=True)
    for f in prev.glob("*.png"):
        f.unlink()
    for i, pg in enumerate(fitz.open(out)):
        pg.get_pixmap(dpi=60).save(prev / f"p{i + 1:02d}.png")
    print(out.name, n, "pages")


render("ktz", ktz(), "КТЗ — комплект тестовых заданий", "КТЗ · Платформа Инженерной школы")
render("protocol", protocol(), "Протокол тестирования", "Протокол тестирования · Платформа Инженерной школы")
shutil.rmtree(D / "chrome-profile", ignore_errors=True)
