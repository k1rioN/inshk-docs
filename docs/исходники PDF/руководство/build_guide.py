"""HTML -> PDF через headless Chrome, номера страниц через PyMuPDF. Аргумент: куда положить PDF."""
import pathlib, subprocess, sys
import fitz

sys.stdout.reconfigure(encoding="utf-8")
D = pathlib.Path(__file__).parent
OUT = pathlib.Path(sys.argv[1])
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
tmp = D / "tmp.pdf"
FONT = r"C:\Windows\Fonts\segoeui.ttf"
subprocess.run([CHROME, "--headless=new", "--disable-gpu", "--no-pdf-header-footer", "--allow-file-access-from-files",
                f"--user-data-dir={D / 'chrome-profile'}", f"--print-to-pdf={tmp}", (D / "guide.html").as_uri()],
               check=True, capture_output=True, timeout=180)
doc = fitz.open(tmp)
n = len(doc)
for i, pg in enumerate(doc):
    if i == 0:
        continue
    r = pg.rect
    pg.insert_text((45, r.height - 24), "Руководство пользователя · Платформа Инженерной школы", fontsize=7.5, fontname="segoe", fontfile=FONT, color=(0.55, 0.55, 0.6))
    pg.insert_text((r.width - 66, r.height - 24), f"{i + 1} / {n}", fontsize=8, fontname="segoe", fontfile=FONT, color=(0.45, 0.45, 0.5))
doc.set_metadata({"title": "Руководство пользователя — платформа Инженерной школы", "author": "Команда проекта «Автоматизация бизнес-процессов Инженерной школы»"})
doc.save(OUT, garbage=3, deflate=True)
doc.close()
tmp.unlink()
print(OUT.name, n, "pages,", round(OUT.stat().st_size / 1024 / 1024, 1), "MB")
prev = D / "preview"; prev.mkdir(exist_ok=True)
for f in prev.glob("*.png"): f.unlink()
for i, pg in enumerate(fitz.open(OUT)):
    pg.get_pixmap(dpi=60).save(prev / f"p{i + 1:02d}.png")
