"""edge_cases.py — the failure modes that usually slip through:
losing endings, continue-from-save, keyboard play, modal dismissal, restart.
"""
import os
import time, json
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/index.html"
results = {}
problems = []


def check(name, cond, detail=""):
    results[name] = {"pass": bool(cond), "detail": detail}
    if not cond:
        problems.append(name + " " + str(detail))


with sync_playwright() as p:
    b = p.chromium.launch()

    # ---------- 1. Lose by lukewarmness ----------
    page = b.new_page(viewport={"width": 1280, "height": 800})
    errs = []
    page.on("pageerror", lambda e: errs.append(str(e)))
    page.on("console", lambda m: errs.append(m.text) if m.type == "error" else None)
    page.goto(URL, wait_until="networkidle")
    page.click("#btnStart")
    time.sleep(0.8)
    page.evaluate("() => { NP_APP.engine.stateRef().meters.compromise = 100 }")
    page.evaluate("() => NP_APP.engine.travel()")
    time.sleep(0.8)
    st = page.evaluate("() => ({status:NP_APP.engine.stateRef().runStatus, ending:NP_APP.engine.stateRef().endingId})")
    check("lukewarm ending fires", st["status"] == "ended" and st["ending"] == "lukewarm", st)
    end_visible = page.is_visible("#modalRoot")
    title = page.inner_text("#modalBody .end-title") if end_visible else ""
    check("end screen shown", end_visible and len(title) > 5, title)

    # ---------- 2. Restart from the end screen ----------
    if page.is_visible("#modalBody [data-again]"):
        page.click("#modalBody [data-again]")
        time.sleep(0.8)
        st2 = page.evaluate("() => ({status:NP_APP.engine.stateRef().runStatus, node:NP_APP.engine.stateRef().nodeIndex, comp:NP_APP.engine.stateRef().meters.compromise})")
        check("restart resets run", st2["status"] == "playing" and st2["node"] == 0 and st2["comp"] == 0, st2)
    else:
        check("restart resets run", False, "no again button")

    # ---------- 3. Keyboard-only play ----------
    page.keyboard.press("1")  # focus action shortcut should not break
    time.sleep(0.2)
    page.evaluate("() => { const s = NP_APP.engine.stateRef(); s.nodeIndex = 5; s.visited.push(5); NP_APP.ui.renderAll(s); }")
    time.sleep(0.3)
    # Walk with Space until a trial appears.
    got_trial = False
    for _ in range(20):
        page.keyboard.press(" ")
        time.sleep(0.45)
        if page.is_visible("#modalBody .opt"):
            got_trial = True
            break
    check("keyboard space reaches a trial", got_trial, "")
    if got_trial:
        before = page.evaluate("() => NP_APP.engine.stateRef().stats.trialsRight + NP_APP.engine.stateRef().stats.trialsWrong")
        page.keyboard.press("1")
        time.sleep(0.5)
        after = page.evaluate("() => NP_APP.engine.stateRef().stats.trialsRight + NP_APP.engine.stateRef().stats.trialsWrong")
        check("keyboard 1 answers trial", after == before + 1, (before, after))
        page.keyboard.press(" ")
        time.sleep(0.4)

    # ---------- 4. Dismissing a trial must not soft-lock ----------
    page.evaluate("""() => {
      const s = NP_APP.engine.stateRef();
      s.nodeIndex = 9; s.visited.push(9); s.runStatus='playing'; s.endingId=null;
      NP_APP.ui.renderAll(s);
    }""")
    time.sleep(0.3)
    page.evaluate("() => NP_APP.engine.travel()")   # arrives at 10 (altar, no trial)
    time.sleep(0.5)
    page.evaluate("""() => {
      const s = NP_APP.engine.stateRef();
      s.nodeIndex = 11; s.visited.push(11);
      NP_APP.ui.renderAll(s);
    }""")
    time.sleep(0.3)
    page.evaluate("() => NP_APP.engine.travel()")   # node 12 = halfTruth trial
    time.sleep(0.8)
    had_modal = page.is_visible("#modalBody .opt")
    page.evaluate("() => document.getElementById('modalClose').click()")
    time.sleep(0.7)
    reopened = page.is_visible("#modalBody .opt")
    check("closing a trial reopens it", had_modal and reopened, (had_modal, reopened))
    # Answer it and confirm the road opens again.
    if reopened:
        page.click("#modalBody .opt")
        time.sleep(0.4)
        if page.is_visible("#modalBody [data-close]"):
            page.click("#modalBody [data-close]")
            time.sleep(0.4)
    travel_enabled = page.evaluate("() => !document.getElementById('btnTravel').disabled")
    check("road open after trial", travel_enabled, travel_enabled)

    # ---------- 5. Continue from a save ----------
    page.evaluate("() => { NP_APP.engine.stateRef().nodeIndex = 20; NP_APP.engine.saveNow(); }")
    time.sleep(0.3)
    page.reload(wait_until="networkidle")
    time.sleep(0.8)
    cont_visible = page.is_visible("#btnContinue")
    check("continue button offered", cont_visible, cont_visible)
    if cont_visible:
        page.click("#btnContinue")
        time.sleep(1.0)
        node = page.evaluate("() => NP_APP.engine.stateRef().nodeIndex")
        check("continue restores milestone", node == 20, node)

    # ---------- 6. Pause freezes the clock ----------
    page.evaluate("() => { NP_APP.engine.setPaused(false); }")
    oil0 = page.evaluate("() => NP_APP.engine.stateRef().meters.oil")
    page.keyboard.press("p")
    time.sleep(1.4)
    oil1 = page.evaluate("() => NP_APP.engine.stateRef().meters.oil")
    page.keyboard.press("Escape")
    time.sleep(0.3)
    check("pause halts oil drain", abs(oil0 - oil1) < 0.4, (round(oil0, 2), round(oil1, 2)))

    # ---------- 7. Speed control doubles drain ----------
    page.evaluate("() => { const s=NP_APP.engine.stateRef(); s.meters.oil=80; s.paused=false; NP_APP.engine.setSpeed(2); }")
    o0 = page.evaluate("() => NP_APP.engine.stateRef().meters.oil")
    time.sleep(2.0)
    o1 = page.evaluate("() => NP_APP.engine.stateRef().meters.oil")
    page.evaluate("() => NP_APP.engine.setSpeed(1)")
    check("2x drains faster than idle", (o0 - o1) > 0.8, round(o0 - o1, 2))

    check("no runtime errors", len(errs) == 0, errs[:5])
    page.close()

    # ---------- 8. Small-screen usability ----------
    m = b.new_page(viewport={"width": 360, "height": 640})
    m.goto(URL, wait_until="networkidle")
    m.click("#btnStart")
    time.sleep(1.0)
    overflow = m.evaluate("""() => {
      const d = document.documentElement;
      return { x: d.scrollWidth - d.clientWidth, y: d.scrollHeight - d.clientHeight };
    }""")
    check("no horizontal overflow on mobile", overflow["x"] <= 1, overflow)
    # Dock must not cover the pilgrim.
    m.eval_on_selector("#dock", "e => e.getBoundingClientRect().top")
    pil = m.evaluate("""() => {
      const st = NP_APP.engine.stateRef();
      const p = NP_APP.renderer.nodeWorld(st.nodeIndex);
      const s = NP_APP.renderer.toScreen(p.x, p.y);
      const dock = document.querySelector('.dock-inner').getBoundingClientRect();
      return { y: s.y, dockTop: dock.top, x: s.x };
    }""")
    check("pilgrim visible on mobile", pil["y"] < pil["dockTop"], pil)
    m.close()
    b.close()

print(json.dumps(results, indent=2))
print("\n" + ("ALL PASS" if not problems else "FAILURES: " + json.dumps(problems, indent=2)))
