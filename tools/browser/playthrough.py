"""playthrough.py — drives the real page through a complete run and asserts on
behaviour. Captures console errors, page errors and failed requests.
"""
import os, sys, json, time
from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/index.html"
errors, page_errors, failed = [], [], []


SHOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots")
os.makedirs(SHOTS, exist_ok=True)


def shot(page, name):
    page.screenshot(path=os.path.join(SHOTS, name + ".png"))


def run():
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--autoplay-policy=no-user-gesture-required"])
        page = b.new_page(viewport={"width": 1440, "height": 900})
        page.on("console", lambda m: errors.append(f"{m.type}: {m.text}") if m.type in ("error", "warning") else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("requestfailed", lambda r: failed.append(f"{r.url} {r.failure}"))

        page.goto(URL, wait_until="networkidle")
        time.sleep(0.8)
        shot(page, "01_title")

        page.click("#btnStart")
        time.sleep(0.9)
        shot(page, "02_start")

        # Play the run: choose the first "good" option we can, spend focus, travel.
        steps = 0
        while steps < 260:
            steps += 1
            state = page.evaluate("() => { const s = NP_APP.engine.stateRef(); return s ? {status:s.runStatus, node:s.nodeIndex, oil:s.meters.oil} : null }")
            if not state:
                break
            if state["status"] != "playing":
                break

            # Modal open? Answer it.
            if page.is_visible("#modalRoot"):
                opts = page.query_selector_all("#modalBody .opt:not([disabled])")
                if opts:
                    opts[0].click()
                    time.sleep(0.25)
                    cont = page.query_selector("#modalBody [data-close]")
                    if cont:
                        cont.click()
                        time.sleep(0.25)
                    continue
                cont = page.query_selector("#modalBody [data-close], #modalBody [data-resume], #modalBody [data-again]")
                if cont:
                    cont.click()
                    time.sleep(0.25)
                    continue
                # Help/journal style modal: close it.
                if page.is_visible("#modalClose"):
                    page.click("#modalClose")
                    time.sleep(0.2)
                continue

            # Spend focus on the first enabled action.
            acts = page.query_selector_all("#actionGrid .action:not([disabled])")
            if acts:
                acts[0].click()
                time.sleep(0.12)
                continue

            travel = page.query_selector("#btnTravel")
            if travel and travel.is_enabled():
                travel.click()
                time.sleep(0.35)
            else:
                # Blocked with no modal and no action: report and stop.
                errors.append("DEADLOCK: no modal, no action, travel disabled at node " + str(state["node"]))
                break

        final = page.evaluate("() => { const s = NP_APP.engine.stateRef(); return {status:s.runStatus, ending:s.endingId, node:s.nodeIndex, meters:s.meters, stats:s.stats} }")
        time.sleep(0.8)
        shot(page, "03_end")

        # Exercise the secondary screens.
        page.evaluate("() => { NP_APP.ui.closeModal(true); }")
        time.sleep(0.3)
        page.evaluate("() => NP_APP.ui.showJournal(NP_APP.engine.stateRef())")
        time.sleep(0.5)
        shot(page, "04_journal")
        page.evaluate("() => NP_APP.ui.closeModal(true)")

        page.evaluate("() => NP_APP.ui.showHelp()")
        time.sleep(0.5)
        shot(page, "05_help")
        page.evaluate("() => NP_APP.ui.closeModal(true)")

        # Save/load round trip.
        saved = page.evaluate("() => NP_APP.engine.saveNow()")
        reloaded = page.evaluate("() => { const s = NP_STATE.load(); return s ? {node:s.nodeIndex, oil:Math.round(s.meters.oil)} : null }")

        # Responsive check.
        page.set_viewport_size({"width": 390, "height": 844})
        time.sleep(0.6)
        shot(page, "06_mobile")
        page.set_viewport_size({"width": 1440, "height": 900})
        time.sleep(0.3)

        b.close()

        print(json.dumps({
            "final": final,
            "steps": steps,
            "saveOk": saved,
            "reload": reloaded,
            "console": errors[:20],
            "pageErrors": page_errors[:10],
            "failedRequests": failed[:10],
        }, indent=2))


run()
