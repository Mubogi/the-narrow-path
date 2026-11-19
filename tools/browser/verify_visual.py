"""verify_visual.py — asserts the canvas actually renders varied content, that
the lamp glow changes with oil, and that key UI text is present.
"""
import os
import time, json
from playwright.sync_api import sync_playwright

def canvas_stats(page):
    return page.evaluate("""() => {
      const c = document.getElementById('world');
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      const d = ctx.getImageData(0, 0, w, h).data;
      const seen = new Set();
      let sum = 0, n = 0, bright = 0;
      for (let i = 0; i < d.length; i += 4 * 97) {
        const r = d[i], g = d[i+1], b = d[i+2];
        seen.add((r >> 4) + ',' + (g >> 4) + ',' + (b >> 4));
        const lum = 0.2126*r + 0.7152*g + 0.0722*b;
        sum += lum; n++;
        if (lum > 150) bright++;
      }
      return { colors: seen.size, avgLum: sum / n, brightPct: bright / n * 100, w, h };
    }""")

with sync_playwright() as p:
    b = p.chromium.launch()
    page = b.new_page(viewport={"width": 1440, "height": 900})
    page.goto("http://localhost:8000/index.html", wait_until="networkidle")
    time.sleep(1.0)

    title_stats = canvas_stats(page)
    page.click("#btnStart")
    time.sleep(1.2)
    start_stats = canvas_stats(page)

    # Lamp glow should shrink as oil drains. Force oil low and compare brightness.
    page.evaluate("() => { NP_APP.engine.stateRef().meters.oil = 92 }")
    time.sleep(0.6)
    high_oil = canvas_stats(page)
    page.evaluate("() => { NP_APP.engine.stateRef().meters.oil = 8 }")
    time.sleep(0.6)
    low_oil = canvas_stats(page)

    # Jump to the midnight watch to confirm the scene darkens.
    page.evaluate("""() => {
      const s = NP_APP.engine.stateRef();
      s.nodeIndex = 26; s.meters.oil = 60; s.visited.push(26);
      NP_APP.ui.renderAll(s);
    }""")
    time.sleep(1.6)
    midnight = canvas_stats(page)

    text = page.evaluate("""() => ({
      season: document.getElementById('seasonName').textContent,
      milestone: document.getElementById('milestoneLabel').textContent,
      node: document.getElementById('nodeTitle').textContent,
      focusPips: document.querySelectorAll('#focusPips .pip').length,
      actions: [...document.querySelectorAll('#actionGrid .action-name')].map(e => e.textContent),
      oilVal: document.getElementById('valOil').textContent,
    })""")

    b.close()

print(json.dumps({
    "title": title_stats,
    "start": start_stats,
    "highOil": high_oil,
    "lowOil": low_oil,
    "midnight": midnight,
    "ui": text,
}, indent=2))

# Assertions
checks = []
checks.append(("canvas draws varied colour", start_stats["colors"] > 40, start_stats["colors"]))
checks.append(("scene not blank", start_stats["avgLum"] > 5, round(start_stats["avgLum"], 1)))
checks.append(("lamp glow dims with low oil", low_oil["avgLum"] < high_oil["avgLum"], (round(high_oil["avgLum"],1), round(low_oil["avgLum"],1))))
checks.append(("midnight is darker", midnight["avgLum"] < start_stats["avgLum"], (round(start_stats["avgLum"],1), round(midnight["avgLum"],1))))
checks.append(("midnight season label", "Midnight" in text["season"], text["season"]))
checks.append(("focus pips rendered", text["focusPips"] >= 2, text["focusPips"]))
checks.append(("actions rendered", len(text["actions"]) >= 3, text["actions"]))

print("\n--- checks ---")
ok = True
for name, passed, val in checks:
    print(("PASS " if passed else "FAIL ") + name + "  " + str(val))
    ok = ok and passed
print("\nALL PASS" if ok else "\nSOME FAILED")
