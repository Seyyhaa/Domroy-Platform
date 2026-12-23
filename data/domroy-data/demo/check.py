"""Open the demo in a real browser and compare what it shows with the final files. python demo/check.py [folder for pictures]"""
import functools
import http.server
import json
import re
import sys
import threading
from pathlib import Path

import geopandas as gpd
import numpy as np
import pandas as pd
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/demo")
OUT.mkdir(exist_ok=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=ROOT / "demo" / "site"))
threading.Thread(target=srv.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{srv.server_port}/index.html"
biz = {a["cell"]: a for a in json.loads((ROOT / "final" / "business_areas.json").read_text())}
pub = {a["cell"]: a for a in json.loads((ROOT / "final" / "areas.json").read_text())}
TYPES = ["coffee_shop", "restaurant", "pharmacy", "clinic", "school"]
KEY = {"clinic": "health", "school": "education"}
AI = "window.reply='';window.claude={use:async()=>async p=>{window.prompt_=p;return{text:window.reply,truncated:false}}}"

with sync_playwright() as p:
    b = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    errors = []

    def page(w, h):
        g = b.new_page(viewport={"width": w, "height": h})
        g.on("pageerror", lambda e: errors.append(str(e)))
        g.route(re.compile("fonts.g"), lambda r: r.abort())
        g.add_init_script(AI)
        g.goto(url)
        g.wait_for_selector("#near li")
        return g

    g = page(1280, 800)
    g.screenshot(path=OUT / "wide.png")

    # 1. on the 804 area centres the page must give the numbers in final/
    ask = [[a["lat"], a["lon"]] for a in biz.values()]
    got = g.evaluate("""pts=>pts.map(p=>['coffee_shop','restaurant','pharmacy','clinic','school'].map(t=>[500,1000,2000].map(r=>{
        const m=domroy.measure(...p,t,r);return{...m.f,near:m.near.map(n=>n[1])}})))""", ask)
    seen, off = 0, {}
    for cell, per_type in zip(biz, got):
        for t, per_r in zip(TYPES, per_type):
            src = (pub if t in KEY else biz)[cell][KEY.get(t, t)]
            for r, m in zip((500, 1000, 2000), per_r):
                want = {**src["radius"][str(r)], "near": [n["distance_m"] for n in src["nearest"]]}
                for k, v in want.items():
                    have = m[k][:len(v)] if k == "near" else m[k]
                    seen += 1
                    if have != v:
                        off.setdefault(k, []).append((cell, t, r, v, have))
    # A place or 100 m square within centimetres of the circle can fall on either side, because stored positions are rounded.
    # So distances may differ by 1 m, counts and percentile scores by 1, people by one square,
    # and the access score by what one square is worth.
    square = pd.read_parquet(ROOT / "final" / "squares.parquet").people.max()
    most = min(v["most"] for t in KEY for v in json.loads((ROOT / "demo" / "site" / "reference.json").read_text())["types"][t].values())
    limit = {"score": 1 + 100 * square / most, "near": 1, "people_within": square, "newly_reached": square, "residents_per_shop": None}
    for k, v in off.items():
        for *_, w, h in v:
            assert (w is None) == (h is None), (k, w, h)
            if limit.get(k, 1) is not None and w is not None:
                assert np.max(np.abs(np.subtract(w, h, dtype=float))) <= limit.get(k, 1), (k, w, h)
    edge = sum(len(v) for k, v in off.items() if k != "near")
    print("values compared with final/:", seen, "| on the edge of the circle:", edge, {k: len(v) for k, v in off.items()})
    print("access scores that differ:", off.get("score"))
    print("largest difference:", {k: max(abs(w - h) for *_, w, h in v) for k, v in off.items() if k != "near"})
    assert edge < 0.01 * seen

    # 2. on random spots, a separate recount
    sq = pd.read_parquet(ROOT / "final" / "squares.parquet")
    b_ = pd.read_csv(ROOT / "final" / "businesses.csv")
    shop = gpd.GeoSeries(gpd.points_from_xy(b_.lon, b_.lat), crs=4326).to_crs(32648)
    fac = gpd.read_parquet(ROOT / "final" / "facility_shapes.parquet")
    fac = fac[fac.counts_for_coverage]
    pick = sq.sample(40, random_state=5)
    moved = gpd.GeoSeries(gpd.points_from_xy(pick.x + 37, pick.y - 21), crs=32648)
    ll = moved.to_crs(4326)
    for q, l in zip(moved, ll):
        d = np.hypot(sq.x - q.x, sq.y - q.y) <= 1000
        m = g.evaluate("p=>[domroy.measure(...p,'coffee_shop',1000).f,domroy.measure(...p,'clinic',1000).f]", [l.y, l.x])
        assert abs(m[0]["people_within"] - sq.people[d].sum()) <= 1
        assert abs(m[1]["newly_reached"] - sq.people[d & (sq.health_m > 1000)].sum()) <= 1
        near = shop[b_.business == "coffee_shop"].distance(q)
        assert (near <= 999).sum() <= m[0]["competitors"] <= (near <= 1001).sum()
        assert m[1]["competitors"] == (fac[fac.service == "health"].distance(q) <= 1000).sum()
    print("random spots recounted: 40")

    # 3. the controls
    where = lambda: g.inner_text("#where") + g.inner_text("#result")
    before = where()
    g.mouse.click(250, 300)
    assert before != where()
    print("tap moves the spot:", g.inner_text("#where"))
    before, pin = where(), g.locator(".pin").bounding_box()
    x, y = pin["x"], pin["y"] - 20
    g.mouse.move(x, y)
    g.mouse.down()
    g.mouse.move(x + 60, y + 60, steps=4)
    g.mouse.up()
    assert before != where()
    before = where()
    colour = lambda: g.screenshot(clip={"x": 60, "y": 500, "width": 250, "height": 200})
    plain = colour()
    g.check("#hex")
    g.wait_for_timeout(200)
    assert colour() != plain and where() == before
    g.screenshot(path=OUT / "hex.png")
    g.uncheck("#hex")
    g.wait_for_timeout(200)
    assert colour() == plain
    print("drag and hexagon switch work")

    g.select_option("#place", label="Tonle Basak, Chamkar Mon")
    g.check("#type-coffee_shop", force=True)
    g.check("#radius-1000", force=True)
    people = re.search(r"Residents within 1 km\s+([\d,]+)", g.inner_text("#result"))[1]
    fixed = g.inner_text("#say")
    for reply, ok in ((f"{people} residents live within 1 km.", True), (f"There are {people} people and 7777 visitors.", False),
                      (f"មាន {people.translate(str.maketrans('0123456789,', '០១២៣៤៥៦៧៨៩.'))} នាក់", True), ("", False)):
        g.evaluate("r=>window.reply=r", reply)
        g.click("#ai")
        g.wait_for_function("!document.getElementById('ai').disabled")
        assert g.inner_text("#say") == (reply if ok else fixed), (reply, g.inner_text("#say"))
        print("AI", "shown" if ok else "refused", "|", g.inner_text("#saynote"))
    g.fill("#q", "Is it safe?")
    g.click("#send")
    assert "Is it safe?" in g.evaluate("window.prompt_")
    g.check("#lang-km", force=True)
    print(g.inner_text("#say"))
    g.select_option("#budget", "500")
    print(g.inner_text("#homes"))
    g.click("#homes button")
    assert g.is_visible("#contact")
    g.click("#cclose")
    g.locator("#say").scroll_into_view_if_needed()
    g.screenshot(path=OUT / "wide2.png")
    g = page(390, 844)
    g.screenshot(path=OUT / "phone.png")
    assert g.evaluate("document.documentElement.scrollWidth") <= 390
    g.mouse.wheel(0, 700)
    g.wait_for_timeout(300)
    g.screenshot(path=OUT / "phone2.png")
    b.close()
print("script errors:", errors)
sys.exit(bool(errors))
