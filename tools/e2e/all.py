# Roda todos os testes de navegador em sequência. Uso: python3 tools/e2e/all.py
import os, subprocess, sys, time
HERE = os.path.dirname(os.path.abspath(__file__))
TESTS = ["kit", "nav", "save", "worker", "bracket", "inicio", "torneios", "calendario", "gestao", "mundo", "ferramentas", "editor", "semana0", "busy", "single", "backup", "consistencia", "torneio", "escudos", "regras", "cenario", "franquia", "academia"]
fails = []
for t in TESTS:
    t0 = time.time(); r = subprocess.run([sys.executable, "-u", os.path.join(HERE, t + ".py")], capture_output=True, text=True, timeout=900)
    out = [l for l in r.stdout.splitlines() if l.startswith(("  ok:", "FAIL", "PASS"))]
    ok = r.returncode == 0 and out and out[-1] == "PASS"
    print(f"{'ok  ' if ok else 'FAIL'} {t:12s} {time.time() - t0:5.0f} s  {sum(1 for l in out if l.startswith('  ok:'))} verificações")
    if not ok: fails.append(t); print("\n".join(l for l in (r.stdout + r.stderr).splitlines()[-6:]))
print("e2e:", "tudo passou" if not fails else "falharam " + ", ".join(fails))
sys.exit(1 if fails else 0)
