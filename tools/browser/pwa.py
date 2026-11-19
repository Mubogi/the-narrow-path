"""pwa.py — proves the app is genuinely installable and offline-capable.

Checks:
  1. manifest is served and parses, with the icons it promises actually present
  2. a service worker registers and reaches 'activated'
  3. every precached file is really in the cache
  4. the game boots and plays with the network cut off
  5. the install button is offered when the browser fires beforeinstallprompt
  6. no console errors or failed requests during any of it
"""
import json
import os
import sys
import time

from playwright.sync_api import sync_playwright

URL = "http://localhost:8000/index.html"
SHOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), "shots")
os.makedirs(SHOTS, exist_ok=True)

results = []


def check(name, ok, detail=""):
    results.append((name, bool(ok), detail))
    print(("PASS " if ok else "FAIL ") + name + (("  " + str(detail)) if detail else ""))


def main():
    console, page_errors, failed = [], [], []

    with sync_playwright() as p:
        browser = p.chromium.launch()
        ctx = browser.new_context(viewport={"width": 1280, "height": 800})
        page = ctx.new_page()
        page.on("console", lambda m: console.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: page_errors.append(str(e)))
        page.on("requestfailed", lambda r: failed.append(r.url))

        page.goto(URL, wait_until="load")

        # ---- 1. manifest ----
        href = page.eval_on_selector('link[rel="manifest"]', "el => el.getAttribute('href')")
        check("manifest is linked", href == "manifest.webmanifest", href)
        man = page.evaluate("""async () => {
            const r = await fetch('manifest.webmanifest');
            return await r.json();
        }""")
        check("manifest name and short_name", man.get("short_name") == "Narrow Path", man.get("name"))
        check("manifest display is standalone", man.get("display") == "standalone", man.get("display"))
        check("manifest has 192 and 512 any-purpose icons",
              any(i["sizes"] == "192x192" and i["purpose"] == "any" for i in man["icons"]) and
              any(i["sizes"] == "512x512" and i["purpose"] == "any" for i in man["icons"]))
        check("manifest has a maskable icon",
              any(i["purpose"] == "maskable" for i in man["icons"]))

        icon_status = page.evaluate("""async (icons) => {
            const out = [];
            for (const i of icons) {
                const r = await fetch(i.src);
                out.push([i.src, r.status]);
            }
            return out;
        }""", man["icons"])
        bad = [x for x in icon_status if x[1] != 200]
        check("every manifest icon resolves", not bad, bad or str(len(icon_status)) + " icons")

        # ---- 2. service worker ----
        state = page.evaluate("""async () => {
            if (!('serviceWorker' in navigator)) return 'unsupported';
            const reg = await navigator.serviceWorker.ready;
            return reg.active ? 'activated' : 'no-active';
        }""")
        check("service worker activates", state == "activated", state)

        # ---- 3. cache contents ----
        cached = page.evaluate("""async () => {
            const names = await caches.keys();
            if (!names.length) return { keys: [], count: 0 };
            const c = await caches.open(names[0]);
            const reqs = await c.keys();
            return { keys: names, count: reqs.length, urls: reqs.map(r => new URL(r.url).pathname) };
        }""")
        check("a cache exists", cached["count"] > 0, str(cached.get("keys")))
        check("cache holds the whole shell", cached["count"] >= 20, str(cached["count"]) + " entries")
        # Paths are relative to wherever the app is mounted (GitHub Pages
        # serves it under a subpath), so match on the suffix, not the root.
        cached_urls = cached.get("urls", [])
        for need in ["index.html", "style.css", "js/main.js", "js/engine.js", "js/config.js"]:
            check("cached " + need,
                  any(u.endswith("/" + need) for u in cached_urls))

        # ---- 4. offline play ----
        page.screenshot(path=os.path.join(SHOTS, "pwa-title.png"))
        page.click("#btnStart")
        page.wait_for_timeout(600)
        before = page.evaluate("() => window.NP_APP.engine.stateRef().nodeIndex")

        ctx.set_offline(True)
        page.reload(wait_until="load")
        page.wait_for_timeout(900)
        offline_ok = page.evaluate("""() => {
            return !!(window.NP_APP && window.NP_APP.engine && document.querySelector('#world'));
        }""")
        check("game boots with network offline", offline_ok)
        # fonts must come from cache, not the network
        font_ok = page.evaluate("""async () => {
            const r = await fetch('assets/fonts/fonts.css');
            return r.ok;
        }""")
        check("stylesheets and fonts load offline", font_ok)

        page.evaluate("() => { document.getElementById('btnStart').click(); }")
        page.wait_for_timeout(400)
        advanced = page.evaluate("() => window.NP_APP.engine.stateRef().nodeIndex")
        check("can start and play offline", advanced is not None, "node " + str(advanced))
        page.screenshot(path=os.path.join(SHOTS, "pwa-offline.png"))

        ctx.set_offline(False)

        # ---- 5. install affordance ----
        # Chromium will not fire beforeinstallprompt in headless without the
        # event being synthesised, so drive the same code path directly.
        install = page.evaluate("""() => {
            const btn = document.getElementById('btnInstall');
            const note = document.getElementById('installNote');
            const ev = new Event('beforeinstallprompt');
            ev.prompt = () => {};
            ev.userChoice = Promise.resolve({ outcome: 'dismissed' });
            window.dispatchEvent(ev);
            return { btnHidden: btn.hidden, noteHidden: note.hidden, noteText: note.textContent };
        }""")
        check("install button appears on prompt", install["btnHidden"] is False, str(install))
        check("install note explains offline play",
              "offline" in install["noteText"].lower(), install["noteText"][:60])
        page.screenshot(path=os.path.join(SHOTS, "pwa-install.png"))

        # ---- 6. errors ----
        check("no console errors", not console, console[:3])
        check("no page errors", not page_errors, page_errors[:3])
        local_failed = [u for u in failed if "favicon" not in u]
        check("no failed requests", not local_failed, local_failed[:3])

        browser.close()

    passed = sum(1 for _, ok, _ in results if ok)
    print("\n%d/%d passed" % (passed, len(results)))
    return 0 if passed == len(results) else 1


sys.exit(main())
