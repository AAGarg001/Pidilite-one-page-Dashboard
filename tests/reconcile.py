"""Independently reconcile the local dashboard against cached workbook values."""
import argparse
import json
from collections import defaultdict
from datetime import date
from decimal import Decimal, InvalidOperation
from urllib.parse import urlencode
from urllib.request import urlopen
from zipfile import ZipFile
import xml.etree.ElementTree as ET

from openpyxl import load_workbook

parser = argparse.ArgumentParser()
parser.add_argument("workbook")
parser.add_argument("--url", default="http://127.0.0.1:4173")
args = parser.parse_args()
workbook = load_workbook(args.workbook, read_only=True, data_only=True)
is_v3 = "Target Format" in workbook.sheetnames
source = iter(workbook["GRN Dump from Apr-Mar 25 - 26"].values)
fields = next(source)
columns = [fields.index(name) for name in (
    "GRN date", "Vendor Name", "Final EPR Category",
    "Plastic Quantity (in MT)", "Final Recycled qty (in MT)" if is_v3 else "Recycled qty (in MT)",
)]
mapping = {"Cat I": "Category I", "Cat II": "Category II", "Cat III": "Category III", "II": "Category II", "III": "Category III"}
metrics = ["plastic", "recycled"]
expected = defaultdict(lambda: [None, None])
audit = defaultdict(int)
for row in source:
    day, vendor, category, plastic, recycled = [row[index] for index in columns]
    if not isinstance(day, date) or not date(2025, 4, 1) <= day.date() <= date(2026, 3, 31):
        continue
    audit["accepted"] += 1
    month = day.strftime("%Y-%m")
    vendor = str(vendor).strip() if vendor is not None else "(Blank vendor)"
    category = str(category).strip()
    category = mapping.get(category, category if category in mapping.values() else "Other / uncategorized")
    keys = [(), (month,), (category,), (vendor, month, "vendor"), (vendor, "vendor"),
            (category, vendor, month), (category, vendor)]
    for key in keys:
        expected[key]
    for i, value in enumerate([plastic, recycled]):
        try:
            number = Decimal(str(value))
            if not number.is_finite():
                raise InvalidOperation
        except InvalidOperation:
            audit[f"{metrics[i]} {'missing' if value is None else 'invalid'}"] += 1
            continue
        if value == "0":
            audit[f"{metrics[i]} text zero"] += 1
        if number < 0:
            audit[f"{metrics[i]} negative"] += 1
        for key in keys:
            expected[key][i] = (expected[key][i] or Decimal(0)) + number

def api(path, **params):
    with urlopen(args.url + "/api/" + path + "?" + urlencode({"fy": 2025, **params}), timeout=30) as response:
        return json.load(response)

def near(actual, reference, context):
    if actual is None or reference is None:
        assert actual is None and reference is None, (context, actual, reference)
    else:
        assert abs(Decimal(str(actual)) - Decimal(str(reference))) <= Decimal("0.00000001"), (context, actual, reference)

def compare(pair, key):
    assert pair["records"] == (key in expected), (key, pair)
    for i, metric in enumerate(metrics):
        near(pair[metric], expected.get(key, [None, None])[i], (key, metric))

summary = api("summary")
months = summary["months"]
assert months[9] == "2026-01"
compare(summary["total"], ())
for month, pair in zip(months, summary["values"]):
    compare(pair, (month,))
for row in summary["categories"]:
    compare(row["total"], (row["name"],))
for metric in metrics:
    for row in summary["top"][metric]:
        compare(row["total"], (row["name"], "vendor"))
        for month, pair in zip(months, row["values"]):
            compare(pair, (row["name"], month, "vendor"))
summary_audit = summary["metadata"]["audit"]
assert summary_audit["accepted"] == audit["accepted"]
for metric in metrics:
    for name, field in [("text zero", "textZero"), ("negative", "negative"), ("missing", "missing"), ("invalid", "invalid")]:
        assert summary_audit[field][metric] == audit[f"{metric} {name}"], (field, metric, summary_audit[field][metric], audit[f"{metric} {name}"])

vendor_count = api("pivot")["count"]
for page in range((vendor_count + 19) // 20):
    result = api("pivot", group="vendor", metric="both", page=page)
    compare(result["total"]["total"], ())
    for row in result["entries"]:
        compare(row["total"], (row["name"], "vendor"))
        for month, pair in zip(months, row["values"]):
            compare(pair, (row["name"], month, "vendor"))

category_view = api("pivot", group="category", metric="both")
for category in category_view["entries"]:
    compare(category["total"], (category["name"],))
    for child in category["children"]:
        compare(child["total"], (category["name"], child["name"]))
        for month, pair in zip(months, child["values"]):
            compare(pair, (category["name"], child["name"], month))

if is_v3:
    assert summary["metadata"]["recycledHeader"] == "Final Recycled qty (in MT)"
    rows = list(workbook["Target Format"].values)[2:14]
    assert len(summary["targets"]) == len(rows)
    for month, target, row in zip(months, summary["targets"], rows):
        assert target["month"] == month
        for index, key in enumerate(("target", "achieved", "categoryI", "categoryII", "categoryIII"), 1):
            value = row[index]
            near(target[key], 0 if isinstance(value, str) and value.lower() == "nil" else value, (month, key))
    materials = api("materials", month=months[0], metric="plastic")
    assert [heading for _, heading in materials["columns"]] == [
        "Material Code", "Material Description", "Plant", "GR Number", "Uom",
        "GR Qty.", "Material Group Description", "PM CATEGORY",
    ]
    print(f"Reconciled V3 dashboard, {audit['accepted']} GRN rows, 12 PCR targets and 8 material headers")
    raise SystemExit(0)

# Read the saved Excel pivot filter and resolve the selected category items.
namespace = {"x": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
with ZipFile(args.workbook) as archive:
    definition = ET.fromstring(archive.read("xl/pivotTables/pivotTable1.xml"))
    cache = ET.fromstring(archive.read("xl/pivotCache/pivotCacheDefinition1.xml"))
field = int(definition.find("x:pageFields/x:pageField", namespace).get("fld"))
items = list(cache.find("x:cacheFields", namespace)[field].find("x:sharedItems", namespace))
visible = definition.find("x:pivotFields", namespace)[field].find("x:items", namespace)
selected = [mapping[items[int(item.get("x"))].get("v")] for item in visible if item.get("x") and item.get("h") != "1"]
pivot = list(workbook["Sheet1"].values)
month_map = {month[-2:]: month for month in months}
order = [months.index(month_map[str(value).zfill(2)]) for value in pivot[3][1:13]]
rows = {}
spellings = defaultdict(set)
for category in category_view["entries"]:
    if category["name"] in selected:
        for child in category["children"]:
            rows.setdefault(child["name"].casefold(), []).append(child)
            spellings[child["name"].casefold()].add(child["name"])
checks = 0
for ref in pivot[4:]:
    vendor = ref[0]
    entries = ([category for category in category_view["entries"] if category["name"] in selected]
               if vendor == "Grand Total" else rows.pop(str(vendor).strip().casefold(), []))
    assert entries, vendor
    for index, reference in zip([*order, 12], ref[1:14]):
        values = [entry["values"][index]["recycled"] if index < 12 else entry["total"]["recycled"] for entry in entries]
        # Excel may leave empty intersections blank. Compare both cell state and quantity.
        nonempty = [Decimal(value) for value in values if value is not None]
        near(sum(nonempty, Decimal(0)) if nonempty else None, reference, (vendor, index))
        checks += 1
assert not rows, rows.keys()
print(json.dumps({
    "status": "passed", "accepted": audit["accepted"], "dashboardVendors": vendor_count,
    "referenceCategories": selected, "referenceVendorRows": len(pivot[4:]) - 1,
    "referenceCellsCompared": checks, "referenceGrandTotalMT": pivot[-1][-1],
    "totalMT": summary["total"], "january2026MT": summary["values"][9],
    "quantityAudit": dict(audit),
    "excelCaseInsensitiveVendorGroups": sum(len(group) > 1 for group in spellings.values()),
}, indent=2))
