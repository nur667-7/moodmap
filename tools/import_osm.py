"""Импорт мест Алматы из OpenStreetMap (Overpass) + фото и описания из Wikidata/Wikimedia Commons.

Запуск:  python tools/import_osm.py   → backend/src/main/resources/places-osm.json
Данные OSM: © OpenStreetMap contributors, ODbL. Фото: лицензии Commons, автор сохраняется в photoCredit.
"""
import json, math, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "backend/src/main/resources/places-osm.json"
CURATED = ROOT / "backend/src/main/resources/places.json"
UA = "MoodMap-portfolio/0.2 (educational project)"
BBOX = "43.15,76.78,43.36,77.05"  # город без гор
ENDPOINTS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter",
             "https://maps.mail.ru/osm/tools/overpass/api/interpreter"]

Q, I, C, A = "QUIET", "INSPIRED", "CONNECTED", "ADVENTUROUS"
# категория: (теги OSM, настроения, средний чек ₸ (оценка по категории), шум, минут, на улице, время дня, лимит)
CATS = {
    "park":      ('nwr["leisure"="park"]["name"]', {Q: 1, C: .5}, 0, 1, 60, True, ["morning", "day", "evening"], 40),
    "museum":    ('nwr["tourism"="museum"]["name"]', {Q: 1, I: 1}, 1500, 1, 90, False, ["day"], 40),
    "gallery":   ('nwr["tourism"="gallery"]["name"]', {I: 1, Q: .5}, 1000, 1, 60, False, ["day"], 25),
    "viewpoint": ('nwr["tourism"="viewpoint"]["name"]', {I: 1, A: .5, Q: .5}, 0, 1, 45, True, ["day", "evening"], 15),
    "theatre":   ('nwr["amenity"="theatre"]["name"]', {I: 1, C: .5}, 5000, 1, 150, False, ["evening"], 20),
    "cinema":    ('nwr["amenity"="cinema"]["name"]', {C: 1, I: .5}, 2500, 2, 150, False, ["evening", "night"], 15),
    "library":   ('nwr["amenity"="library"]["name"]', {Q: 1, I: .5}, 0, 1, 90, False, ["morning", "day"], 15),
    "bookshop":  ('nwr["shop"="books"]["name"]', {Q: 1, I: 1}, 0, 1, 40, False, ["day", "evening"], 20),
    "cafe":      ('nwr["amenity"="cafe"]["name"]["opening_hours"]', {C: 1, Q: .5}, 2500, 2, 45, False, ["morning", "day", "evening"], 60),
    "market":    ('nwr["amenity"="marketplace"]["name"]', {A: 1, C: .5}, 3000, 3, 60, False, ["morning", "day"], 10),
}


def http(url, data=None, tries=6):
    delay = 5
    for n in range(tries):
        try:
            req = urllib.request.Request(url, data=data, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=120) as r:
                body = r.read()
                if body.lstrip()[:1] in (b"{", b"["):
                    return json.loads(body)
                raise RuntimeError(body[:200])
        except Exception as e:
            print(f"  попытка {n + 1}: {str(e)[:120]}", file=sys.stderr)
            time.sleep(delay); delay = min(delay * 2, 60)
    return None


CACHE = Path(__file__).resolve().parent / "cache"


def overpass(query):
    """Ответ Overpass кэшируется в tools/cache: публичный сервер часто перегружен."""
    import hashlib
    CACHE.mkdir(exist_ok=True)
    f = CACHE / (hashlib.sha1(query.encode()).hexdigest()[:12] + ".json")
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    q = f"[out:json][timeout:90];({query}({BBOX}););out center tags;"
    for ep in ENDPOINTS:
        res = http(ep, urllib.parse.urlencode({"data": q}).encode(), tries=4)
        if res is not None:
            f.write_text(json.dumps(res["elements"], ensure_ascii=False), encoding="utf-8")
            return res["elements"]
    raise SystemExit("Overpass недоступен на всех зеркалах, попробуй позже")


DAY = r"(Mo|Tu|We|Th|Fr|Sa|Su)"
def parse_hours(s):
    """Только однозначные случаи: 24/7, 'HH:MM-HH:MM', 'Mo-Su HH:MM-HH:MM'. Остальное = часы не указаны."""
    if not s: return None, None
    s = s.strip()
    if s == "24/7": return "00:00", "00:00"
    m = re.fullmatch(rf"(?:Mo-Su\s+)?(\d{{2}}:\d{{2}})-(\d{{2}}:\d{{2}})", s)
    if m:
        c = "00:00" if m.group(2) in ("24:00",) else m.group(2)
        return m.group(1), c
    return None, None


def haversine(a, b):
    r, p = 6371000, math.pi / 180
    x = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 2 * r * math.asin(math.sqrt(x))


def slugify(s, used):
    tr = dict(zip("абвгдеёжзийклмнопрстуфхцчшщъыьэюяәғқңөұүһі", "abvgdeejzijklmnoprstufhccss_y_eyaagknouuhi"))
    base = re.sub(r"[^a-z0-9]+", "-", "".join(tr.get(ch, ch) for ch in s.lower())).strip("-")[:48] or "place"
    slug, n = base, 2
    while slug in used: slug, n = f"{base}-{n}", n + 1
    used.add(slug); return slug


def wikidata(ids):
    """Описание (ru) и имя файла фото P18 для пачки QID."""
    out = {}
    ids = list(ids)
    for i in range(0, len(ids), 50):
        url = "https://www.wikidata.org/w/api.php?" + urllib.parse.urlencode({
            "action": "wbgetentities", "ids": "|".join(ids[i:i + 50]), "props": "claims|descriptions",
            "languages": "ru", "format": "json"})
        res = http(url) or {}
        for qid, e in res.get("entities", {}).items():
            p18 = e.get("claims", {}).get("P18", [])
            out[qid] = {"desc": e.get("descriptions", {}).get("ru", {}).get("value"),
                        "file": p18[0]["mainsnak"]["datavalue"]["value"] if p18 and "datavalue" in p18[0]["mainsnak"] else None}
    return out


def commons(files):
    """URL превью 800px, автор и лицензия файла Commons."""
    out = {}
    files = list(files)
    for i in range(0, len(files), 40):
        url = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
            "action": "query", "titles": "|".join("File:" + f for f in files[i:i + 40]), "prop": "imageinfo",
            "iiprop": "url|extmetadata", "iiurlwidth": 800, "format": "json"})
        res = http(url) or {}
        norm = {n["to"]: n["from"] for n in res.get("query", {}).get("normalized", [])}
        for p in res.get("query", {}).get("pages", {}).values():
            ii = (p.get("imageinfo") or [None])[0]
            if not ii: continue
            meta = ii.get("extmetadata", {})
            artist = re.sub("<[^>]+>", "", meta.get("Artist", {}).get("value", "")).strip()[:80] or "автор не указан"
            lic = meta.get("LicenseShortName", {}).get("value", "лицензия Commons")
            title = p["title"]
            fname = norm.get(title, title)[5:]
            out[fname] = {"url": ii.get("thumburl") or ii["url"], "credit": f"{artist} · {lic} · Wikimedia Commons", "page": ii.get("descriptionurl")}
    return out


def main():
    curated = json.loads(CURATED.read_text(encoding="utf-8"))
    districts = curated["districts"]
    cur = curated["places"]
    enrich = {}  # slug курируемого места → фото/ссылка из OSM-дубля
    used = {p["slug"] for p in curated["places"]}
    places, seen = [], []

    for cat, (q, moods, chk, noise, dur, outdoor, best, limit) in CATS.items():
        print(f"{cat}…", file=sys.stderr)
        els = overpass(q)
        # сначала объекты с Wikidata, часами и сайтом: у них данные полнее
        els.sort(key=lambda e: -(("wikidata" in e["tags"]) * 4 + ("opening_hours" in e["tags"]) * 2 + ("website" in e["tags"])))
        taken = 0
        for e in els:
            t = e["tags"]
            lat, lng = (e["lat"], e["lon"]) if "lat" in e else (e["center"]["lat"], e["center"]["lon"])
            name = t.get("name:ru") or t["name"]
            # большие объекты (парки, виды) имеют центр далеко от «входа», поэтому порог шире
            near = 800 if cat in ("park", "viewpoint") else 200
            dup = next((c for c in cur if haversine((lat, lng), (c["lat"], c["lng"])) < near and (c["category"] == cat or near == 200)), None)
            if dup:
                if t.get("wikidata") and dup["slug"] not in enrich:
                    enrich[dup["slug"]] = {"wikidata": t["wikidata"], "osmUrl": f"https://www.openstreetmap.org/{e['type']}/{e['id']}"}
                continue
            if any(haversine((lat, lng), p) < 120 for p in seen): continue
            o, c = parse_hours(t.get("opening_hours"))
            street = " ".join(x for x in (t.get("addr:street"), t.get("addr:housenumber")) if x)
            dist = min(districts, key=lambda d: haversine((lat, lng), (d["lat"], d["lng"])))
            places.append({
                "slug": slugify(name, used), "name": name, "description": t.get("description"),
                "address": street or "", "district": dist["id"], "lat": round(lat, 6), "lng": round(lng, 6),
                "category": cat, "avgCheckKzt": chk, "noiseLevel": noise, "typicalDurationMin": dur, "outdoor": outdoor,
                "bestTimes": best, "moods": moods, "opens": o, "closes": c,
                "dgisQuery": f"{name} {street} Алматы".replace("  ", " "),
                "source": "osm", "osmUrl": f"https://www.openstreetmap.org/{e['type']}/{e['id']}",
                "website": t.get("website") or t.get("contact:website"), "phone": t.get("phone") or t.get("contact:phone"),
                "wikidata": t.get("wikidata"), "priceEstimated": chk > 0, "photoUrl": None, "photoCredit": None,
            })
            seen.append((lat, lng)); taken += 1
            if taken >= limit: break
        time.sleep(2)  # вежливо к публичному Overpass

    wd = wikidata({p["wikidata"] for p in places if p["wikidata"]} | {v["wikidata"] for v in enrich.values()})
    photos = commons({v["file"] for v in wd.values() if v["file"]})
    for p in places:
        w = wd.get(p["wikidata"] or "", {})
        if not p["description"] and w.get("desc"): p["description"] = w["desc"][:1].upper() + w["desc"][1:] + "."
        if w.get("file") in photos:
            p["photoUrl"] = photos[w["file"]]["url"]; p["photoCredit"] = photos[w["file"]]["credit"]
        if not p["description"]: p["description"] = None  # фронт покажет нейтральный текст по категории
        del p["wikidata"]

    extra = {}
    for slug, v in enrich.items():
        w = wd.get(v["wikidata"], {})
        ph = photos.get(w.get("file"))
        extra[slug] = {"osmUrl": v["osmUrl"], "photoUrl": ph and ph["url"], "photoCredit": ph and ph["credit"]}
    OUT.write_text(json.dumps({"attribution": "© OpenStreetMap contributors (ODbL); фото — Wikimedia Commons",
                               "generatedAt": time.strftime("%Y-%m-%d"), "enrich": extra, "places": places}, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"обогащено курируемых: {len(extra)}; готово: {len(places)} мест, с фото {sum(1 for p in places if p['photoUrl'])}, с часами {sum(1 for p in places if p['opens'])} → {OUT}", file=sys.stderr)


if __name__ == "__main__":
    main()
