"""Обогащение каталога данными 2GIS Catalog API 3.0: id организации, рейтинг, отзывы, расписание по дням, контакты.

Ключ: переменная DGIS_API_KEY или файл tools/.dgis_key (в git не попадает).
Запуск после import_osm.py:  python tools/import_2gis.py  → backend/src/main/resources/places-2gis.json
Ответы кэшируются в tools/cache/2gis: повторный запуск не тратит лимит демо-ключа.
"""
import difflib, hashlib, json, os, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "backend/src/main/resources"
CACHE = Path(__file__).resolve().parent / "cache" / "2gis"
KEY = os.environ.get("DGIS_API_KEY") or (Path(__file__).resolve().parent / ".dgis_key").read_text().strip()
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
FIELDS = "items.point,items.reviews,items.schedule,items.contact_groups,items.address,items.rubrics"


def search(name, lat, lng):
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / (hashlib.sha1(f"{name}|{lat:.5f}|{lng:.5f}".encode()).hexdigest()[:14] + ".json")
    if f.exists():
        return json.loads(f.read_text(encoding="utf-8"))
    url = "https://catalog.api.2gis.com/3.0/items?" + urllib.parse.urlencode({
        "q": name, "point": f"{lng},{lat}", "radius": 700, "type": "branch,attraction", "locale": "ru_KZ",
        "page_size": 5, "fields": FIELDS, "key": KEY})
    for n in range(4):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "MoodMap-portfolio/0.2"}), timeout=30) as r:
                d = json.loads(r.read())
            code = d.get("meta", {}).get("code")
            if code in (200, 404):
                items = d.get("result", {}).get("items", [])
                # пустой ответ не кэшируем: исчерпанный демо-ключ тоже отвечает 404, после сброса лимита запрос повторится
                if items: f.write_text(json.dumps(items, ensure_ascii=False), encoding="utf-8")
                time.sleep(0.25)
                return items
            raise RuntimeError(d.get("meta"))
        except Exception as e:
            print(f"  {name}: {str(e)[:140]}", file=sys.stderr)
            time.sleep(2 * (n + 1))
    return []


def norm(s):
    s = s.lower().replace("ё", "е")
    s = re.sub(r"[«»\"'.,()]", " ", s)
    s = re.sub(r"\b(им|имени|парк|музей|кафе|кофейня|театр|кинотеатр|библиотека|г|алматы)\b", " ", s)
    return " ".join(s.split())


RUBRIC = {  # категория → признаки подходящей рубрики 2GIS
    "park": "парк|сквер|сад|отдых|достопримеч|аллея|роща", "viewpoint": "обзорн|смотров|достопримеч|отдых|парк|канатн|горнолыж|каток",
    "museum": "музе", "gallery": "галере|выстав|искусств", "theatre": "театр|концерт|филармон", "cinema": "кинотеатр|кино",
    "library": "библиот", "bookshop": "книж", "cafe": "кафе|кофе|кофейн|ресторан|кондитер|пекар|чайн", "bar": "бар|паб|ресторан",
    "market": "рынок|рынки|базар|ярмарк",
}


def rubric_ok(place, it):
    pat = RUBRIC.get(place["category"])
    names = " ".join(r.get("name", "") for r in it.get("rubrics") or []).lower()
    return pat is None or (names and re.search(pat, names)) or (not names and False)


def pick(place, items):
    """Лучший кандидат: похожее имя и близко. Без уверенного совпадения ничего не берём."""
    best, best_score = None, 0.0
    for it in items:
        if not it.get("point") or not rubric_ok(place, it): continue
        sim = difflib.SequenceMatcher(None, norm(place["name"]), norm(it.get("name", ""))).ratio()
        if norm(place["name"]) and norm(place["name"]) in norm(it.get("name", "")): sim = max(sim, 0.85)
        dlat, dlng = (it["point"]["lat"] - place["lat"]) * 111000, (it["point"]["lon"] - place["lng"]) * 80000
        dist = (dlat ** 2 + dlng ** 2) ** 0.5
        score = sim - dist / 2000
        if sim >= 0.68 and dist <= 700 and score > best_score:
            best, best_score = it, score
    return best


def schedule(s):
    """{Mon: [["09:00","15:00"],["15:30","18:00"]], ...}; is_24x7 → 00:00–24:00 каждый день; нет дня = выходной."""
    if not s: return None
    if s.get("is_24x7"):
        return {d: [["00:00", "24:00"]] for d in DAYS}
    out = {d: [[w["from"], w["to"]] for w in s[d]["working_hours"]] for d in DAYS if d in s}
    return out or None


def contacts(it):
    phone = site = None
    for g in it.get("contact_groups") or []:
        for c in g.get("contacts", []):
            if c.get("type") == "phone" and not phone: phone = c.get("text") or c.get("value")
            if c.get("type") == "website" and not site:
                site = c.get("url") or c.get("value")
                if site and "link.2gis" in site: site = c.get("text") and "https://" + c["text"].removeprefix("https://").removeprefix("http://")
    return phone, site


def main():
    places = json.loads((RES / "places.json").read_text(encoding="utf-8"))["places"]
    osm = RES / "places-osm.json"
    if osm.exists(): places += json.loads(osm.read_text(encoding="utf-8"))["places"]
    out, miss = {}, 0
    for i, p in enumerate(places, 1):
        it = pick(p, search(p["name"], p["lat"], p["lng"]))
        if not it:
            miss += 1; continue
        rv = it.get("reviews") or {}
        phone, site = contacts(it)
        out[p["slug"]] = {
            "firmId": it["id"].split("_")[0], "name": it.get("name"), "address": it.get("address_name"),
            "rating": rv.get("general_rating"), "reviewCount": rv.get("general_review_count_with_stars") or rv.get("general_review_count"),
            "schedule": schedule(it.get("schedule")), "scheduleComment": (it.get("schedule") or {}).get("comment"),
            "phone": phone, "website": site,
        }
        if i % 25 == 0: print(f"  {i}/{len(places)}", file=sys.stderr)
    (RES / "places-2gis.json").write_text(json.dumps({"attribution": "Данные: 2ГИС", "generatedAt": time.strftime("%Y-%m-%d"), "places": out},
                                                     ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"совпало {len(out)} из {len(places)}, без совпадения {miss}; с рейтингом {sum(1 for v in out.values() if v['rating'])}, "
          f"с расписанием {sum(1 for v in out.values() if v['schedule'])}", file=sys.stderr)


if __name__ == "__main__":
    main()
