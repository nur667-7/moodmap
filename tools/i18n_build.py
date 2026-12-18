"""Собирает frontend/src/locales/{kk,en}.json из translations.tsv (ru<TAB>kk<TAB>en) и проверяет, что переведены все строки интерфейса."""
import json, re, sys
from pathlib import Path

SRC = Path(__file__).resolve().parent.parent / "frontend/src"
# файлы с таблицами текстов, которые переводятся при показе: t(title), t(q) и т. п.
CONST_FILES = {"faq.ts", "Landing.tsx", "Help.tsx"}

kk, en = {}, {}
for n, line in enumerate((SRC / "locales/translations.tsv").read_text(encoding="utf-8").splitlines(), 1):
    if not line.strip():
        continue
    parts = line.split("\t")
    if len(parts) != 3:
        sys.exit(f"translations.tsv:{n}: нужно 3 колонки")
    kk[parts[0].strip()], en[parts[0].strip()] = parts[1], parts[2]
for name, d in (("kk", kk), ("en", en)):
    (SRC / f"locales/{name}.json").write_text(json.dumps(d, ensure_ascii=False, indent=0), encoding="utf-8")

used = set()
for f in SRC.rglob("*.ts*"):
    if f.name == "Legal.tsx":
        continue
    text = f.read_text(encoding="utf-8")
    used |= {m.strip() for m in re.findall(r'\bt\("([^"]*)"', text)}
    if f.name in CONST_FILES:
        used |= {m.strip() for m in re.findall(r'"([^"\n]*[А-Яа-яЁё][^"\n]*)"', text)}
missing = sorted(k for k in used if k and k not in en)
print(f"translations: {len(en)}; missing: {len(missing)}")
for k in missing:
    print(k)
sys.exit(1 if missing else 0)
