"""
ArbovShop - סקריפט משיכת מחירים אמיתית ממאגר שקיפות המחירים הישראלי
משתמש בחבילת הקוד הפתוח il-supermarket-scraper עבור 5 הסניפים:
  1. רמי לוי - רמלה       (RAMI_LEVY)
  2. רמי לוי - לוד        (RAMI_LEVY)
  3. יוחננוף - רמלה       (YOHANANOF)
  4. יוניברס - רמלוד      (SHUFERSAL)
  5. קרפור - רמלה         (YAYNO_BITAN_AND_CARREFOUR)

התקנה והרצה מקומית מהמחשב בישראל (אם GitHub נחסם גיאוגרפית):
  pip install il-supermarket-scraper
  python scripts/update_prices.py
"""
import glob
import gzip
import json
import os
import shutil
import tempfile
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

from il_supermarket_scarper import ScarpingTask, ScraperFactory
from il_supermarket_scarper.utils import FileTypesFilters

DATA_DIR = "data"

# הגדרת הרשתות ומילות החיפוש לאיתור אוטומטי של מספר הסניף מתוך קובץ Stores
TARGET_BRANCHES = {
    "rami_levy_ramla": {
        "scraper": ScraperFactory.RAMI_LEVY.name,
        "keywords": ["רמלה"],
    },
    "rami_levy_lod": {
        "scraper": ScraperFactory.RAMI_LEVY.name,
        "keywords": ["לוד"],
    },
    "yohananof_ramla": {
        "scraper": ScraperFactory.YOHANANOF.name,
        "keywords": ["רמלה"],
    },
    "universe_ramlod": {
        "scraper": ScraperFactory.SHUFERSAL.name,
        "keywords": ["יוניברס", "רמל"],
    },
    "carrefour_ramla": {
        "scraper": ScraperFactory.YAYNO_BITAN_AND_CARREFOUR.name,
        "keywords": ["רמלה"],
    },
}


def classify_category(name: str):
    n = name.lower()
    if any(k in n for k in ["עגבני", "מלפפון", "אבוקדו", "תפוח", "בננ", "גזר", "בצל", "חסה", "פלפל", "לימון", "תפוז", "תות", "ירק", "פרי"]):
        return "פירות וירקות", True
    if any(k in n for k in ["חלב", "גבינ", "קוטג", "יוגורט", "שמנת", "חמאה", "מעדן", "שוקו", "ביצ"]):
        return "גבינות ומוצרי חלב", False
    if any(k in n for k in ["עוף", "בשר", "שניצל", "הודו", "טחון", "סלמון", "דג", "קבב", "המבורגר", "נקניק"]):
        return "בשר ודגים", True
    if any(k in n for k in ["לחם", "פית", "לחמני", "חלה", "בגט", "בורקס", "מאפה", "פיצה", "עוגה"]):
        return "מאפים ולחמים", False
    return "מזווה וכללי", False


def read_xml_file(path: str):
    raw = open(path, "rb").read()
    if path.endswith(".gz") or raw[:2] == b"\x1f\x8b":
        raw = gzip.decompress(raw)
    # נסה UTF-8 ואם לא, Windows-1255 (נפוץ בחלק מהרשתות)
    for enc in ("utf-8-sig", "utf-8", "windows-1255", "iso-8859-8"):
        try:
            return ET.fromstring(raw.decode(enc))
        except Exception:
            continue
    return ET.fromstring(raw)


def find_store_id(dump_dir: str, keywords: list[str]):
    files = glob.glob(os.path.join(dump_dir, "**", "*"), recursive=True)
    for path in files:
        if not os.path.isfile(path):
            continue
        if "store" not in os.path.basename(path).lower():
            continue
        try:
            root = read_xml_file(path)
        except Exception:
            continue
        for node in root.iter():
            tag = node.tag.lower()
            if tag.endswith("store"):
                sid = (node.findtext("StoreId") or node.findtext("STOREID") or "").strip()
                sname = (node.findtext("StoreName") or node.findtext("STORENAME") or "").strip()
                city = (node.findtext("City") or node.findtext("CITY") or "").strip()
                addr = (node.findtext("Address") or node.findtext("ADDRESS") or "").strip()
                blob = f"{sname} {city} {addr}".lower()
                if sid and all(k.lower() in blob for k in keywords):
                    return int(sid), f"{sname} ({city})"
    return None, None


def parse_price_full_files(dump_dir: str):
    items_by_key = {}
    files = glob.glob(os.path.join(dump_dir, "**", "*"), recursive=True)
    for path in files:
        if not os.path.isfile(path):
            continue
        fname = os.path.basename(path).lower()
        if "price" not in fname:
            continue
        try:
            root = read_xml_file(path)
        except Exception:
            continue
        for node in root.findall(".//Item") + root.findall(".//ITEM"):
            name = (node.findtext("ItemName") or node.findtext("ITEMNAME") or "").strip()
            price_str = (node.findtext("ItemPrice") or node.findtext("ITEMPRICE") or "0").strip()
            barcode = (node.findtext("ItemCode") or node.findtext("ITEMCODE") or "").strip()
            is_weighted = (node.findtext("bIsWeighted") or node.findtext("BISWEIGHTED") or "0").strip() == "1"
            if not name:
                continue
            try:
                price = round(float(price_str), 2)
            except ValueError:
                continue
            if price <= 0:
                continue
            category, guess_w = classify_category(name)
            key = barcode or name
            items_by_key[key] = {
                "name": name,
                "category": category,
                "price": price,
                "is_estimated": is_weighted or guess_w,
                "is_weighable": is_weighted or guess_w,
                "barcode": barcode,
            }
    return list(items_by_key.values())


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    now_iso = datetime.now(timezone.utc).isoformat()
    work_dir = tempfile.mkdtemp(prefix="arbovshop_prices_")

    try:
        # 1. הורדת קובצי הסניפים לכל 4 הרשתות
        unique_scrapers = sorted({cfg["scraper"] for cfg in TARGET_BRANCHES.values()})
        stores_dir = os.path.join(work_dir, "stores")
        os.makedirs(stores_dir, exist_ok=True)

        print("מוריד רשימות סניפים מהרשתות:", unique_scrapers)
        try:
            task = ScarpingTask(
                dump_folder_name=stores_dir,
                enabled_scrapers=unique_scrapers,
                multiprocessing=1,
            )
            task.start(
                limit=1,
                files_types=[FileTypesFilters.STORE_FILE.name],
            )
        except Exception as exc:
            print(f"אזהרה בהורדת רשימות סניפים: {exc}")

        # 2. לכל סניף יעד: איתור StoreId והורדת PriceFull
        for branch_id, cfg in TARGET_BRANCHES.items():
            scraper_name = cfg["scraper"]
            chain_stores_dir = os.path.join(stores_dir, scraper_name)
            search_root = chain_stores_dir if os.path.isdir(chain_stores_dir) else stores_dir
            sid, label = find_store_id(search_root, cfg["keywords"])
            if sid is None:
                print(f"[{branch_id}] לא נמצא קובץ סניפים (ייתכן חסימת IP מחו\"ל).")
                continue

            print(f"[{branch_id}] נמצא סניף #{sid} - {label}. מוריד PriceFull...")
            price_dir = os.path.join(work_dir, branch_id)
            os.makedirs(price_dir, exist_ok=True)
            try:
                p_task = ScarpingTask(
                    dump_folder_name=price_dir,
                    enabled_scrapers=[scraper_name],
                    multiprocessing=1,
                )
                p_task.start(
                    limit=1,
                    files_types=[FileTypesFilters.PRICE_FULL_FILE.name],
                    store_id=sid,
                )
                items = parse_price_full_files(price_dir)
                if items:
                    out_path = os.path.join(DATA_DIR, f"prices_{branch_id}.json")
                    with open(out_path, "w", encoding="utf-8") as f:
                        json.dump(
                            {"branch_id": branch_id, "store_id": sid, "store_label": label, "updated_at": now_iso, "items": items},
                            f,
                            ensure_ascii=False,
                            separators=(",", ":"),
                        )
                    print(f"[{branch_id}] נשמרו {len(items)} מוצרים אל {out_path}")
                else:
                    print(f"[{branch_id}] לא התקבלו מוצרים בקובץ PriceFull.")
            except Exception as exc:
                print(f"[{branch_id}] שגיאה בהורדת מחירים: {exc}")
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


if __name__ == "__main__":
    main()
