import pathlib, subprocess, sys
import fitz

sys.stdout.reconfigure(encoding="utf-8")
D = pathlib.Path(__file__).parent
OUT = pathlib.Path(sys.argv[1])
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"

css = (D / "style.css").read_text(encoding="utf-8")
designers = (D / "designers.html").read_text(encoding="utf-8")
concept = (D / "concept_body.html").read_text(encoding="utf-8").replace("{{DESIGNERS}}", designers)

def page(title, body):
    return f"""<!doctype html><html lang="ru"><head><meta charset="utf-8"><title>{title}</title>
<style>{css}</style></head><body>{body}</body></html>"""

des_body = """
<div style="margin-bottom:6mm">
  <div style="height:2.4mm;width:30mm;background:#E61E46;margin-bottom:6mm"></div>
  <div style="font-size:9.5pt;letter-spacing:.5pt;text-transform:uppercase;color:#1E3E8D;font-weight:600;margin-bottom:2mm">Веб-платформа Инженерной школы · дизайн</div>
  <h1 style="font-size:24pt;margin-bottom:3mm">Задачи для дизайнеров</h1>
  <div class="muted">Версия 1.0 · 25.11.2026 · приложение к «Концепции веб-платформы Инженерной школы»</div>
</div>
<div class="note"><b>Что строим, в двух словах.</b> Внутреннее веб-приложение для сотрудников Инженерной школы: импорт списков участников,
выдача ID, расписание мастер-классов и выпуск сертификатов и дипломов в PDF. В центре — мероприятие.
Интерфейс из трёх уровней: <b>страницы модулей</b>, <b>карточка мероприятия из виджетов-сводок</b> и <b>пошаговый мастер</b>
«создал мероприятие → получил PDF». Роли: администратор, оператор, уполномоченный по ПДн, наблюдатель; школы подают заявки через публичную форму.</div>
<table>
<tr><th style="width:26%">Сценарий (приёмка MVP)</th><th>Что происходит</th></tr>
<tr><td><b>С1. Документы</b></td><td>загрузить таблицу участников → исправить ошибки и дубли → выдать ID → выбрать бланк → выпустить PDF</td></tr>
<tr><td><b>С2. Расписание</b></td><td>заявки школ → автоматическое распределение по аудиториям и времени → ручная правка; конфликт аудитории блокируется</td></tr>
<tr><td><b>С3. Обезличенные результаты</b></td><td>жюри работает со списком по ID → уполномоченный находит ФИО по ID → запрос записан в журнал</td></tr>
</table>
""" + designers

jobs = [
    ("Концепция веб-платформы Инженерной школы", concept, OUT / "Концепция веб-платформы Инженерной школы.pdf"),
    ("Задачи для дизайнеров", des_body, OUT / "Задачи для дизайнеров.pdf"),
]
prof = D / "chrome-profile"
for title, body, pdf in jobs:
    html = D / (pdf.stem.replace(" ", "_") + ".html")
    html.write_text(page(title, body), encoding="utf-8")
    tmp = D / "tmp.pdf"
    subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer",
                    f"--user-data-dir={prof}", f"--print-to-pdf={tmp}", html.as_uri()],
                   check=True, capture_output=True, timeout=120)
    doc = fitz.open(tmp)
    n = len(doc)
    for i, pg in enumerate(doc):
        if i == 0 and "Концепция" in title:
            continue
        r = pg.rect
        pg.insert_text((r.width - 60, r.height - 22), f"{i + 1} / {n}", fontsize=8, fontname="helv", color=(0.45, 0.45, 0.45))
    doc.set_metadata({"title": title, "author": "Команда проекта «Автоматизация бизнес-процессов Инженерной школы»"})
    doc.save(pdf, garbage=3, deflate=True)
    doc.close()
    tmp.unlink()
    print(pdf.name, n, "pages")
    prev = D / "preview" / pdf.stem.replace(" ", "_")
    prev.mkdir(parents=True, exist_ok=True)
    for i, pg in enumerate(fitz.open(pdf)):
        pg.get_pixmap(dpi=70).save(prev / f"p{i + 1:02d}.png")
