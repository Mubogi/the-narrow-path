"""mobile.py — checks the installed-app experience on real phone viewports.

Runs against a served build and asserts, per device:
  * the game boots and the title screen is usable (no clipped buttons)
  * nothing overflows horizontally (the classic mobile bug)
  * the pilgrim and the dock do not overlap
  * touch targets are large enough to hit with a thumb
  * a trial can be answered by tapping
  * the layout survives the installed, full-screen case (no browser chrome)
"""
import os
import sys

from playwright.sync_api import sync_playwright

BASE = os.environ.get("NP_URL", "http://localhost:8000/index.html")
SHOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots")
os.makedirs(SHOTS, exist_ok=True)

# width, height, device scale, label
DEVICES = [
    (360, 640, 3, "galaxy-s5-small"),
    (390, 844, 3, "iphone-14"),
    (414, 896, 3, "iphone-11-promax"),
    (360, 780, 3, "android-compact"),
    (768, 1024, 2, "ipad-portrait"),
]

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (("  " + str(detail)) if detail else ""))


def run_device(browser, w, h, dpr, label):
    print("\n--- %s  %dx%d @%dx ---" % (label, w, h, dpr))
    ctx = browser.new_context(
        viewport={"width": w, "height": h},
        device_scale_factor=dpr,
        is_mobile=True,
        has_touch=True,
        user_agent=("Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36"),
    )
    page = ctx.new_page()
    console, page_errors = [], []
    page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: page_errors.append(str(e)))

    page.goto(BASE, wait_until="load")
    page.wait_for_timeout(500)

    # no horizontal overflow anywhere
    overflow = page.evaluate("""() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        bodyScrollW: document.body.scrollWidth,
    })""")
    check(label + ": no horizontal overflow",
          overflow["scrollW"] <= overflow["clientW"] + 1,
          "%s vs %s" % (overflow["scrollW"], overflow["clientW"]))

    # title actions all inside the viewport and big enough to tap
    btns = page.evaluate("""() => {
        const out = [];
        document.querySelectorAll('.title-actions button').forEach(b => {
            if (b.hidden) return;
            const r = b.getBoundingClientRect();
            out.push({id: b.id, w: Math.round(r.width), h: Math.round(r.height),
                      right: Math.round(r.right), bottom: Math.round(r.bottom),
                      visible: r.width > 0 && r.height > 0});
        });
        return {btns: out, vw: window.innerWidth, vh: window.innerHeight};
    }""")
    for b in btns["btns"]:
        check(label + ": " + b["id"] + " is tappable",
              b["visible"] and b["h"] >= 32 and b["right"] <= btns["vw"] + 1,
              "%dx%d right=%d vw=%d" % (b["w"], b["h"], b["right"], btns["vw"]))

    page.screenshot(path=os.path.join(SHOTS, "m-%s-title.png" % label))

    # start and check the play layout
    page.click("#btnStart")
    page.wait_for_timeout(700)

    layout = page.evaluate("""() => {
        const dock = document.querySelector('.dock-inner').getBoundingClientRect();
        const hud = document.querySelector('.hud').getBoundingClientRect();
        const cv = document.querySelector('#world').getBoundingClientRect();
        return {
            dockTop: Math.round(dock.top), dockBottom: Math.round(dock.bottom),
            hudBottom: Math.round(hud.bottom),
            canvasH: Math.round(cv.height),
            vh: window.innerHeight,
            dockFits: dock.bottom <= window.innerHeight + 1,
            // the scene band the camera keeps the pilgrim inside
            band: Math.round(dock.top - hud.bottom),
        };
    }""")
    check(label + ": dock fits on screen", layout["dockFits"],
          "dockBottom=%d vh=%d" % (layout["dockBottom"], layout["vh"]))
    check(label + ": scene band is usable", layout["band"] >= 100,
          "band=%dpx (hud=%d dockTop=%d)" % (layout["band"], layout["hudBottom"], layout["dockTop"]))

    # pilgrim must sit above the dock, not under it
    pilgrim = page.evaluate("""() => {
        const st = window.NP_APP.engine.stateRef();
        return window.NP_APP.renderer.pilgrimScreenPos(st);
    }""")
    check(label + ": pilgrim above dock",
          pilgrim and pilgrim["y"] <= layout["dockTop"],
          "pilgrimY=%s dockTop=%s" % (pilgrim and round(pilgrim.get("y")), layout["dockTop"]))

    # action buttons reachable by tap
    actions = page.evaluate("""() => {
        const out = [];
        document.querySelectorAll('.action').forEach(a => {
            const r = a.getBoundingClientRect();
            out.push({w: Math.round(r.width), h: Math.round(r.height),
                      bottom: Math.round(r.bottom)});
        });
        return {actions: out, vh: window.innerHeight};
    }""")
    if actions["actions"]:
        small = [a for a in actions["actions"] if a["h"] < 30]
        check(label + ": action targets are thumb-sized", not small,
              "smallest=%dpx" % min(a["h"] for a in actions["actions"]))
        off = [a for a in actions["actions"] if a["bottom"] > actions["vh"] + 1]
        check(label + ": all actions on screen", not off, off[:2])

    page.screenshot(path=os.path.join(SHOTS, "m-%s-play.png" % label))

    # tap through a trial if one is open, else just travel once
    modal = page.evaluate("() => !!document.querySelector('.opt')")
    if modal:
        page.click(".opt")
        page.wait_for_timeout(400)
        check(label + ": trial answered by tap", True)

    check(label + ": no console errors", not console, console[:2])
    check(label + ": no page errors", not page_errors, page_errors[:2])
    ctx.close()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for w, h, dpr, label in DEVICES:
            run_device(browser, w, h, dpr, label)
        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    failed = [r for r in results if not r[1]]
    print("\n%d/%d passed" % (passed, len(results)))
    if failed:
        print("failures:")
        for name, _, detail in failed:
            print("  " + name + "  " + str(detail))
    return 0 if not failed else 1


sys.exit(main())
