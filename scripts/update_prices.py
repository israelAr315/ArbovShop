import gzip
import json
import os
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

OUTPUT_PATH = os.path.join("data", "prices.json")

BRANCH_SOURCES = {
    "rami_levy_ramla": None,
    "rami_levy_lod": None,
    "yohananof_ramla": None,
    "universe_ramlod": None,
    "carrefour_ramla": None,
}


def classify_category(name: str):
    n = name.lower()
    if any(k in n for k in ["עגבני", "מלפפון", "אבוקדו", "תפוח", "בננ", "גזר", "בצל", "חסה", "פלפל"]):
        return "פירות וירקות", True
    if any(k in n for k in ["חלב", "גבינ", "קוטג", "יוגורט", "שמנת", "חמאה", "מעדן"]):
        return "גבינות ומוצרי חלב", False
    if any(k in n for k in ["עוף", "בשר", "שניצל", "הודו", "טחון", "סלמון", "דג"]):
        return "בשר ודגים", True
    if any(k in n for k in ["לחם", "פית", "לחמני", "חלה", "בגט", "בורקס", "מאפה"]):
        return "מאפים ולחמים", False
    return "מזווה וכללי", False


def parse_price_xml(xml_bytes: bytes):
    root = ET.fromstring(xml_bytes)
    items = []
    for node in root.findall(".//Item"):
        name = (node.findtext("ItemName") or "").strip()
        price_str = (node.findtext("ItemPrice") or "0").strip()
        barcode = (node.findtext("ItemCode") or "").strip()
        is_weighted = (node.findtext("bIsWeighted") or "0").strip() == "1"
        if not name:
            continue
        try:
            price = float(price_str)
        except ValueError:
            price = 0.0
        category, guess_weighable = classify_category(name)
        items.append({
            "name": name,
            "category": category,
            "price": round(price, 2),
            "is_estimated": is_weighted or guess_weighable,
            "is_weighable": is_weighted or guess_weighable,
            "barcode": barcode,
        })
    return items


def main():
    existing = {"updated_at": None, "branches": {k: [] for k in BRANCH_SOURCES}}
    if os.path.exists(OUTPUT_PATH):
        with open(OUTPUT_PATH, "r", encoding="utf-8") as f:
            existing = json.load(f)

    for branch_id, url in BRANCH_SOURCES.items():
        if not url:
            continue
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "ArbovShopPriceUpdater/1.0"})
            with urllib.request.urlopen(req, timeout=45) as resp:
                raw = resp.read()
                if url.endswith(".gz"):
                    raw = gzip.decompress(raw)
                parsed = parse_price_xml(raw)
                if parsed:
                    existing["branches"][branch_id] = parsed
                    print(f"עודכן {branch_id}: {len(parsed)} מוצרים")
        except Exception as exc:
            print(f"שגיאה בעדכון {branch_id}: {exc}")

    existing["updated_at"] = datetime.now(timezone.utc).isoformat()
    os.makedirs(os.path.dirname(OUTPUT_PATH), exist_ok=True)
    with open(OUTPUT_PATH, "w", encoding="utf-8") as f:
        json.dump(existing, f, ensure_ascii=False, indent=2)


if __name__ == "__main__":
    main()