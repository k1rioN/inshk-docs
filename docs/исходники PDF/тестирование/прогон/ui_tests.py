"""UI-кейсы КТЗ (меню по ролям, PDF дипломов). Аргументы: папка, файл с паролем, базовый URL."""
import base64, json, subprocess, sys, time, urllib.request
from pathlib import Path
import websocket

BASE = sys.argv[3]
OUT = Path(sys.argv[1]).resolve(); OUT.mkdir(parents=True, exist_ok=True)
PASSWORD = Path(sys.argv[2]).read_text().strip()
ONLY = None
CHROME = r"C:\Program Files\Google\Chrome\Application\chrome.exe"
proc = subprocess.Popen([CHROME, "--headless=new", "--remote-debugging-port=9351", f"--user-data-dir={OUT/'_profile'}",
                         "--window-size=1440,900", "--hide-scrollbars", "about:blank"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
try:
    for _ in range(100):
        try:
            tabs = json.load(urllib.request.urlopen("http://127.0.0.1:9351/json", timeout=3))
            if tabs: break
        except Exception:
            time.sleep(0.3)
    ws = websocket.create_connection([t for t in tabs if t["type"] == "page"][0]["webSocketDebuggerUrl"], timeout=60)
    n = [0]; logs = []
    def cmd(method, **params):
        n[0] += 1; ws.send(json.dumps({"id": n[0], "method": method, "params": params}))
        while True:
            m = json.loads(ws.recv())
            if m.get("method") == "Runtime.exceptionThrown":
                logs.append(m["params"]["exceptionDetails"].get("exception", {}).get("description", "exception")[:200])
            if m.get("method") == "Runtime.consoleAPICalled" and m["params"]["type"] == "error":
                logs.append(" ".join(str(a.get("value", a.get("description", ""))) for a in m["params"]["args"])[:200])
            if m.get("id") == n[0]: return m.get("result", m)
    def js(expr):
        r = cmd("Runtime.evaluate", expression=expr, awaitPromise=True)
        if "exceptionDetails" in r: logs.append("js: " + expr[:80] + " -> " + r["exceptionDetails"].get("exception", {}).get("description", "")[:120])
        return r.get("result", {}).get("value")
    def size(w=1440, h=900):
        cmd("Emulation.setDeviceMetricsOverride", width=w, height=h, deviceScaleFactor=1.5, mobile=w < 768)
    def shot(name, wait=1.0):
        if ONLY and name not in ONLY: return
        time.sleep(wait)
        (OUT / f"{name}.jpg").write_bytes(base64.b64decode(cmd("Page.captureScreenshot", format="jpeg", quality=90)["data"]))
        print("shot", name, flush=True)
    def go(path, wait=2.0):
        cmd("Page.navigate", url=BASE + path); time.sleep(wait)
    def click_text(sel, text):
        return js(f"(() => {{ const el=[...document.querySelectorAll({json.dumps(sel)})].find(e=>e.textContent.trim().includes({json.dumps(text)})); if(!el) return false; el.click(); return true }})()")
    def set_select(idx, value):
        js(f"(() => {{ const s=document.querySelectorAll('select')[{idx}]; Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,{json.dumps(value)}); s.dispatchEvent(new Event('change',{{bubbles:true}})) }})()")
    def type_into(selector, text):
        js(f"document.querySelector({json.dumps(selector)}).focus()"); cmd("Input.insertText", text=text)
    def login(user):
        cmd("Network.clearBrowserCookies")
        go("/login", 1.5)
        type_into("#username", user); type_into("#password", PASSWORD)
        js("document.querySelector('form').requestSubmit()"); time.sleep(2.5)

    cmd("Page.enable"); cmd("Runtime.enable"); cmd("DOM.enable"); cmd("Network.enable")
    size()
    out = {}
    NAV = "[...document.querySelectorAll('aside a, nav a')].map(a=>a.textContent.trim()).filter(Boolean)"
    for user in ("viewer", "pdn", "operator", "admin"):
        login(user)
        out["menu_" + user] = js(NAV)
        shot("ui_menu_" + user, 0.3)
    login("viewer")
    go("/requests", 2.5)
    out["viewer_requests_text"] = js("document.querySelector('main') ? document.querySelector('main').innerText.slice(0,300) : document.body.innerText.slice(0,300)")
    shot("ui_viewer_requests", 0.3)
    login("admin")
    dl = OUT / "downloads"; dl.mkdir(exist_ok=True)
    for f in dl.glob("*"): f.unlink()
    cmd("Browser.setDownloadBehavior", behavior="allow", downloadPath=str(dl))
    out["docs_before"] = js("fetch('/api/v1/registry/documents/').then(r=>r.json()).then(d=>d.count)")
    go("/certs", 2.5)
    v = js("(() => { const s=document.querySelector('main select'); const o=[...s.options].find(o=>o.text.includes('День инженера')); return o && o.value })()")
    js("(() => { const s=document.querySelector('main select'); Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(s,%s); s.dispatchEvent(new Event('change',{bubbles:true})) })()" % json.dumps(v))
    time.sleep(4)
    out["selected_text"] = js("(() => { const m=document.body.innerText.match(/Выбрано[^\n]*/); return m && m[0] })()")
    shot("ui_certs_ready", 0.3)
    out["clicked"] = click_text("button", "Скачать единый PDF")
    for _ in range(120):
        files = [f for f in dl.glob("*.pdf")]
        if files and not list(dl.glob("*.crdownload")):
            break
        time.sleep(0.5)
    time.sleep(2)
    files = list(dl.glob("*.pdf"))
    out["pdf"] = str(files[0]) if files else None
    out["docs_after"] = js("fetch('/api/v1/registry/documents/').then(r=>r.json()).then(d=>d.count)")
    out["toast"] = js("[...document.querySelectorAll('[data-sonner-toast]')].map(t=>t.innerText).join(' | ')")
    shot("ui_certs_done", 0.3)
    out["console_errors"] = logs[:10]
    (OUT / "ui_results.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(out, ensure_ascii=False, indent=1))
    ws.close()
finally:
    proc.terminate()
