"""
ArbovShop - משיכת מחירים אמיתית ממאגר שקיפות המחירים הישראלי (israeli-prices)
מושך את קובצי Stores ו-PriceFull האמיתיים עבור 5 הסניפים:
  - rami_levy_ramla  (רמי לוי רמלה)
  - rami_levy_lod    (רמי לוי לוד)
  - yohananof_ramla  (יוחננוף רמלה)
  - universe_ramlod  (יוניברס / שופרסל רמלוד)
  - carrefour_ramla  (קרפור רמלה)
"""
import json
import os
from datetime import datetime, timezone
import israeli_prices as ilp

DATA_DIR = "data"

TARGET_BRANCHES = {
    "rami_levy_ramla": {"chain_hint": "rami", "keywords": ["רמלה", "הרצל"]},
    "rami_levy_lod": {"chain_hint": "rami", "keywords": ["לוד", "הציונות"]},
    "yohananof_ramla": {"chain_hint": "yochan", "keywords": ["רמלה"]},
    "universe_ramlod": {"chain_hint": "shufersal", "keywords": ["הצופית", "יוניברס", "רמלה"]},
    "carrefour_ramla": {"chain_hint": "carrefour", "keywords": ["רמלה", "אבא אחימאיר"]},
}


def classify_category(name: str):
    n = name.lower()
    if any(k in n for k in ["עגבני", "מלפפון", "אבוקדו", "תפוח", "בננ", "גזר", "בצל", "חסה", "פלפל", "לימון", "תפוז", "תות", "ירק", "פרי"]):
        return "פירות וירקות", True
    if any(k in n for k in ["חלב", "גבינ", "קוטג", "יוגורט", "שמנת", "חמאה", "מעדן", "גמדים", "מילקי", "דנונה", "שוקו", "ביצ"]):
        return "גבינות ומוצרי חלב", False
    if any(k in n for k in ["עוף", "בשר", "שניצל", "הודו", "טחון", "סלמון", "דג", "קבב", "המבורגר", "נקניק"]):
        return "בשר ודגים", True
    if any(k in n for k in ["לחם", "פית", "לחמני", "חלה", "בגט", "בורקס", "מאפה", "פיצה", "עוגה"]):
        return "מאפים ולחמים", False
    return "מזווה וכללי", False


def resolve_chain_slug(available_chains, hint: str):
    for c in available_chains:
        slug = c if isinstance(c, str) else getattr(c, "slug", getattr(c, "name", str(c)))
        if hint.lower() in str(slug).lower():
            return str(slug)
    return None


def find_store(stores_file, keywords):
    stores = getattr(stores_file, "stores", []) or []
    # ניסיון 1: התאמה לכל מילות המפתח
    for st in stores:
        blob = f"{getattr(st, 'name', '')} {getattr(st, 'city', '')} {getattr(st, 'address', '')}".lower()
        if all(k.lower() in blob for k in keywords):
            return st
    # ניסיון 2: התאמה מדויקת לסניף הצופית / יוניברס רמלה לוד או רמלה/לוד
    for st in stores:
        blob = f"{getattr(st, 'name', '')} {getattr(st, 'city', '')} {getattr(st, 'address', '')}".lower()
        if "הצופית" in blob or ("יוניברס" in blob and "רמל" in blob):
            return st
    # ניסיון 3: התאמה לאחת ממילות המפתח
    for st in stores:
        blob = f"{getattr(st, 'name', '')} {getattr(st, 'city', '')} {getattr(st, 'address', '')}".lower()
        if any(k.lower() in blob for k in keywords):
            return st
    return stores[0] if stores else None


def main():
    os.makedirs(DATA_DIR, exist_ok=True)
    now_iso = datetime.now(timezone.utc).isoformat()
    available = ilp.list_chains()
    print("רשתות זמינות בספרייה:", len(available))

    stores_cache = {}
    summary = {}

    for branch_id, cfg in TARGET_BRANCHES.items():
        slug = resolve_chain_slug(available, cfg["chain_hint"])
        if not slug:
            print(f"[{branch_id}] לא נמצאה רשת מתאימה ל-{cfg['chain_hint']}")
            continue

        try:
            if slug not in stores_cache:
                print(f"[{branch_id}] מוריד רשימת סניפים מרשת '{slug}'...")
                stores_cache[slug] = ilp.get_stores(slug)

            st = find_store(stores_cache[slug], cfg["keywords"])
            if not st:
                print(f"[{branch_id}] לא נמצא סניף מתאים ברשת '{slug}'")
                continue

            store_id = str(getattr(st, "store_id", ""))
            store_label = f"{getattr(st, 'name', '')} ({getattr(st, 'city', '')})".strip()
            print(f"[{branch_id}] נמצא סניף #{store_id}: {store_label} — מוריד PriceFull...")

            price_file = ilp.get_prices(slug, store_id=store_id)
            raw_items = getattr(price_file, "items", []) or []

            items_map = {}
            for it in raw_items:
                name = str(getattr(it, "name", "") or "").strip()
                price_val = getattr(it, "price", None)
                if not name or price_val is None:
                    continue
                price = round(float(price_val), 2)
                if price <= 0:
                    continue
                barcode = str(getattr(it, "item_code", "") or "").strip()
                is_weighted = bool(getattr(it, "is_weighted", False))
                cat, guess_w = classify_category(name)
                items_map[barcode or name] = {
                    "name": name,
                    "category": cat,
                    "price": price,
                    "is_estimated": is_weighted or guess_w,
                    "is_weighable": is_weighted or guess_w,
                    "barcode": barcode,
                }

            items = list(items_map.values())
            out_path = os.path.join(DATA_DIR, f"prices_{branch_id}.json")
            with open(out_path, "w", encoding="utf-8") as f:
                json.dump(
                    {
                        "branch_id": branch_id,
                        "chain": slug,
                        "store_id": store_id,
                        "store_label": store_label,
                        "updated_at": now_iso,
                        "items": items,
                    },
                    f,
                    ensure_ascii=False,
                    separators=(",", ":"),
                )
            summary[branch_id] = len(items)
            print(f"[{branch_id}] הושלם! נשמרו {len(items)} מוצרים אמיתיים ב-{out_path}")
        except Exception as exc:
            print(f"[{branch_id}] שגיאה מול רשת '{slug}': {exc}")

    print("סיכום משיכת מחירים:", summary)


if __name__ == "__main__":
    main()
