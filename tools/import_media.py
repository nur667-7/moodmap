"""Фото и логотипы для мест без фото.

1) Wikimedia Commons geosearch: файл рядом с местом, в названии которого есть слово из названия места
   (для парков и видов допускается кадр ближе 80 м). Свободная лицензия, автор сохраняется.
2) Сайт заведения: og:image как обложка (как превью ссылки) и apple-touch-icon / icon как логотип.
Запуск после import_osm.py / import_2gis.py:  python tools/import_media.py → backend/src/main/resources/places-media.json
"""
import hashlib, html, json, math, re, sys, time, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "backend/src/main/resources"
CACHE = Path(__file__).resolve().parent / "cache" / "media"
UA = "MoodMap-portfolio/0.2 (educational project)"
SKIP_SITES = ("instagram.com", "facebook.com", "2gis.", "vk.com", "t.me", "wa.me", "linktr.ee", "taplink")
GENERIC = {"парк", "музей", "театр", "кинотеатр", "библиотека", "кафе", "кофейня", "имени", "государственный",
           "центральный", "национальный", "республики", "казахстан", "алматы", "almaty", "coffee", "cafe", "сквер",
           "городской", "академический", "рынок", "книжный", "магазин", "галерея"}


GENERIC_STEMS = {"almat", "алмат", "kazak", "казах", "respu", "респу", "natsi", "национ"[:5], "gosud", "госуд", "tsent", "центр"}


def get(url, binary=False, limit=600_000):
    CACHE.mkdir(parents=True, exist_ok=True)
    f = CACHE / hashlib.sha1(url.encode()).hexdigest()[:16]
    if f.exists():
        b = f.read_bytes()
        return b if binary else b.decode("utf-8", "replace")
    try:
        req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "ru"})
        with urllib.request.urlopen(req, timeout=10) as r:
            b = r.read(limit)
    except Exception as e:
        print(f"  {url[:70]}: {str(e)[:60]}", file=sys.stderr)
        b = b""
    f.write_bytes(b)
    time.sleep(0.15)
    return b if binary else b.decode("utf-8", "replace")


TR = dict(zip("абвгдежзийклмнопрстуфхцчшщъыьэюяәғқңөұүһі", ["a","b","v","g","d","e","zh","z","i","y","k","l","m","n","o","p","r","s","t","u","f","kh","ts","ch","sh","sch","","y","","e","yu","ya","a","g","k","n","o","u","u","h","i"]))


def tokens(name):
    """Слова названия + их латинская транслитерация: в Commons файлы часто подписаны латиницей."""
    w = [x for x in re.findall(r"[a-zа-яёәғқңөұүһі0-9]{4,}", name.lower().replace("ё", "е")) if x not in GENERIC]
    lat = ["".join(TR.get(ch, ch) for ch in x) for x in w if re.search("[а-яәғқңөұүһі]", x)]
    return w + [x for x in lat if len(x) >= 4]


def dist(a, b):
    r, p = 6371000, math.pi / 180
    x = math.sin((b[0] - a[0]) * p / 2) ** 2 + math.cos(a[0] * p) * math.cos(b[0] * p) * math.sin((b[1] - a[1]) * p / 2) ** 2
    return 2 * r * math.asin(math.sqrt(x))


def commons_photo(p):
    radius = 500 if p["category"] in ("park", "viewpoint", "walk") else 200
    q = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "query", "list": "geosearch", "gscoord": f"{p['lat']}|{p['lng']}", "gsradius": radius,
        "gsnamespace": 6, "gslimit": 50, "format": "json"})
    try:
        hits = json.loads(get(q) or "{}").get("query", {}).get("geosearch", [])
    except json.JSONDecodeError:
        return None
    toks = tokens(p["name"])
    best = None
    for h in hits:
        title = h["title"].lower().replace("ё", "е")
        if not re.search(r"\.(jpe?g|png|webp)$", title): continue
        stems = [t[:6] for t in toks if t[:5] not in GENERIC_STEMS]
        named = bool(stems) and any(st in title for st in stems)  # основа слова: «ботани…», «lermon…»
        close = False  # кадр «просто рядом» часто про соседнее здание: без совпадения в названии не берём
        if named or close:
            score = (2 if named else 0) - h["dist"] / 1000
            if not best or score > best[0]: best = (score, h["title"])
    if not best: return None
    q = "https://commons.wikimedia.org/w/api.php?" + urllib.parse.urlencode({
        "action": "query", "titles": best[1], "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": 800, "format": "json"})
    try:
        page = next(iter(json.loads(get(q))["query"]["pages"].values()))
        ii = page["imageinfo"][0]
    except Exception:
        return None
    meta = ii.get("extmetadata", {})
    artist = re.sub("<[^>]+>", "", meta.get("Artist", {}).get("value", "")).strip()[:80] or "автор не указан"
    lic = meta.get("LicenseShortName", {}).get("value", "лицензия Commons")
    return {"photoUrl": ii.get("thumburl") or ii["url"], "photoCredit": f"{artist} · {lic} · Wikimedia Commons", "photoSource": ii.get("descriptionurl")}


def meta_tag(doc, *names):
    for n in names:
        m = re.search(rf'<meta[^>]+(?:property|name)=["\']{re.escape(n)}["\'][^>]*content=["\']([^"\']+)', doc, re.I) \
            or re.search(rf'<meta[^>]+content=["\']([^"\']+)["\'][^>]*(?:property|name)=["\']{re.escape(n)}["\']', doc, re.I)
        if m: return html.unescape(m.group(1))
    return None


def site_media(url):
    if not url or not re.match(r"https?://", url) or any(s in url for s in SKIP_SITES): return {}
    doc = get(url)
    if not doc or "<html" not in doc.lower(): return {}
    out = {}
    og = meta_tag(doc, "og:image", "twitter:image")
    if og:
        og = urllib.parse.urljoin(url, og)
        if og.startswith("https://") and not re.search(r"logo|favicon|icon", og, re.I):
            out.update(photoUrl=og, photoCredit="Фото: сайт заведения", photoSource=url)
    icons = re.findall(r'<link[^>]+rel=["\'][^"\']*(apple-touch-icon|icon)[^"\']*["\'][^>]*>', doc, re.I)
    best = None
    for tag in re.finditer(r'<link[^>]+rel=["\']([^"\']*icon[^"\']*)["\'][^>]*>', doc, re.I):
        href = re.search(r'href=["\']([^"\']+)', tag.group(0))
        if not href: continue
        size = re.search(r'sizes=["\'](\d+)', tag.group(0))
        score = (100 if "apple" in tag.group(1).lower() else 0) + (int(size.group(1)) if size else 16)
        if not best or score > best[0]: best = (score, urllib.parse.urljoin(url, href.group(1)))
    if best and best[1].startswith("https://") and best[0] >= 48:  # мелкий favicon 16px как логотип не годится
        out["logoUrl"] = best[1]
    return out


def main():
    places = json.loads((RES / "places.json").read_text(encoding="utf-8"))["places"]
    osm = json.loads((RES / "places-osm.json").read_text(encoding="utf-8"))
    dg = json.loads((RES / "places-2gis.json").read_text(encoding="utf-8"))["places"] if (RES / "places-2gis.json").exists() else {}
    places += osm["places"]
    have = {s for s, e in osm.get("enrich", {}).items() if e.get("photoUrl")} | {p["slug"] for p in places if p.get("photoUrl")}
    out = {}
    for i, p in enumerate(places, 1):
        site = p.get("website") or (dg.get(p["slug"]) or {}).get("website")
        m = site_media(site)
        rec = {k: v for k, v in m.items() if k == "logoUrl"}
        if p["slug"] not in have:
            c = commons_photo(p)
            if c: rec.update(c)
            elif "photoUrl" in m: rec.update({k: m[k] for k in ("photoUrl", "photoCredit", "photoSource")})
        if rec: out[p["slug"]] = rec
        if i % 40 == 0: print(f"  {i}/{len(places)}", file=sys.stderr)
    (RES / "places-media.json").write_text(json.dumps({"generatedAt": time.strftime("%Y-%m-%d"), "places": out}, ensure_ascii=False, indent=1), encoding="utf-8")
    photos = sum(1 for v in out.values() if v.get("photoUrl"))
    print(f"новых фото {photos} (Commons {sum(1 for v in out.values() if 'Commons' in (v.get('photoCredit') or ''))}), "
          f"логотипов {sum(1 for v in out.values() if v.get('logoUrl'))}; уже было фото {len(have)}; всего мест {len(places)}", file=sys.stderr)


if __name__ == "__main__":
    main()
