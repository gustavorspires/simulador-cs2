# Utilitários dos testes de navegador: servidor estático da raiz do projeto e Chrome headless.
import asyncio, functools, http.server, os, socketserver, sys, threading
from playwright.async_api import async_playwright
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
class _Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
def serve():
    h = functools.partial(_Quiet, directory=ROOT)
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", 0), h); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{srv.server_address[1]}/"
class Fail(Exception): pass
def check(cond, msg):
    if not cond: raise Fail(msg)
    print("  ok:", msg)
async def page(p, width=1360, height=1000, url=None):
    b = await p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    ctx = await b.new_context(viewport={"width": width, "height": height}, accept_downloads=True)
    pg = await ctx.new_page(); pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    pg.on("console", lambda m: pg.errors.append(m.text) if m.type == "error" and "fonts" not in m.text and "ERR_" not in m.text else None)
    pg.browser_ = b
    return pg
async def fresh(pg, base, hashpath=""):
    await pg.goto(base + hashpath); await pg.wait_for_timeout(300)
    await pg.evaluate("()=>{if(typeof cancelSaves==='function')cancelSaves();localStorage.clear()}"); await pg.reload()
    await pg.wait_for_function("()=>window.__cs !== undefined", timeout=15000)
async def ready(pg):
    await pg.wait_for_function("()=>window.__cs !== undefined", timeout=15000)
def run(main):
    base = serve()
    async def wrap():
        async with async_playwright() as p:
            try: await main(p, base); print("PASS"); return 0
            except Fail as e: print("FAIL:", e); return 1
    sys.exit(asyncio.run(wrap()))
# Mede quanto uma rota leva para desenhar (route() é síncrono; replaceState não dispara hashchange).
async def timed(pg, path):
    return await pg.evaluate("p=>{history.replaceState(null,'','#'+p); const t=performance.now(); route(); return performance.now()-t}", path)
