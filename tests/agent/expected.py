#!/usr/bin/env python3
"""What the 20 questions in questions.json must be answered with, worked out from data/*.json alone.

It shares no code with agent/: own rounding, own order, own reading of the ranges. Prints one JSON object for
answers.test.mjs. A question the data cannot answer (too few people) is a mistake in questions.json and stops it.
"""
import json
import sys
from decimal import ROUND_HALF_UP, Decimal
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DATA = {p.stem[5:]: json.loads(p.read_text(encoding="utf-8")) for p in (ROOT / "data").glob("data-??.json")}


def percent(value):
    # The site multiplies first and rounds the exact binary product, half up, to one decimal. The same here.
    return str(Decimal(value * 100).quantize(Decimal("0.1"), ROUND_HALF_UP)) + "%"


def shown(record, outcome):
    out = {"value": percent(record[outcome]), "n": f"{record['n']:,}"}
    if outcome == "stay":
        out["range"] = f"{percent(record['stay_ci'][0])}–{percent(record['stay_ci'][1])}"
    return out


def record(origin, place, stay):
    data = DATA[origin]
    if len(place) == 2:
        found, floor = [c for c in data["countries"] if c["cc"] == place], data["meta"]["min_n_country"]
    else:
        found, floor = [i for i in data["institutions"] if i["name"] == place], data["meta"]["min_n_inst"]
    assert len(found) == 1, (origin, place)
    rec = found[0]["strata"][stay]
    assert rec["n"] >= floor, (origin, place, stay, rec["n"])
    return rec


def expected(question):
    out = {}
    if "rates" in question:
        recs = [record(o, p, s) for o, p, s, _ in question["rates"]]
        out["rates"] = [shown(r, q[3]) for r, q in zip(recs, question["rates"])]
        if "verdict" in question:
            a, b = recs
            apart = a["stay_ci"][0] > b["stay_ci"][1] or b["stay_ci"][0] > a["stay_ci"][1]
            out["verdict"] = ("first" if a["stay"] > b["stay"] else "second") if apart else "overlap"
    if "top" in question:
        origin, stay, most = question["top"]
        rows = [c for c in DATA[origin]["countries"] if c["strata"][stay]["n"] >= DATA[origin]["meta"]["min_n_country"]]
        rows.sort(key=lambda c: -c["strata"][stay]["stay_ci"][0])
        out["ordered"] = [dict(shown(c["strata"][stay], "stay"), name=c["name"]) for c in rows[:most]]
    if "origins_of" in question:
        place, stay, outcome = question["origins_of"]
        rows = []
        for data in DATA.values():
            for c in data["countries"]:
                if c["cc"] == place and c["strata"][stay]["n"] >= data["meta"]["min_n_country"]:
                    rows.append((c["strata"][stay], data["meta"]["origin_name"]))
        rows.sort(key=lambda r: -r[0][outcome])
        out["ordered"] = [dict(shown(r, outcome), name=name) for r, name in rows]
    if "rank" in question:
        origin, country, field, kind, stay = question["rank"]
        rows = []
        for i in DATA[origin]["institutions"]:
            if (country and i["cc"] != country) or (kind and i["kind"] != kind):
                continue
            recs = [f for f in i["fields"].get(stay, []) if f["field"] == field] if field else [i["strata"][stay]]
            rows += [(r, i["name"]) for r in recs if field or r["n"] >= DATA[origin]["meta"]["min_n_inst"]]
        assert rows, question["q"]
        rows.sort(key=lambda r: -r[0]["stay_ci"][0])
        out["ordered"] = [dict(shown(r, "stay"), name=name) for r, name in rows[:10]]
    if "meta" in question:
        origin, keys = question["meta"]
        out["counts"] = [f"{DATA[origin]['meta'][k]:,}" for k in keys]
    assert out, question["q"]
    return out


# Which of two places more people returned from: the shares of the files with the interval of the pipeline itself.
RETURNED = [("ng", "gb", "ca"), ("ng", "us", "gb"), ("in", "gb", "us"), ("in", "de", "au"), ("cn", "sg", "us"),
            ("cn", "gb", "jp"), ("cn", "ca", "au"), ("ir", "ca", "de"), ("br", "pt", "us"), ("kr", "us", "jp")]


def returned():
    sys.path.insert(0, str(ROOT / "scripts"))
    from compute import wilson
    out = []
    for origin, *places in RETURNED:
        recs = [record(origin, place, "long") for place in places]
        a, b = (wilson(round(r["ret"] * r["n"]), r["n"]) for r in recs)
        out.append({"origin": origin, "places": places, "names": [next(c["name"] for c in DATA[origin]["countries"] if c["cc"] == p) for p in places],
                    "verdict": "first" if a[0] > b[1] else "second" if b[0] > a[1] else "overlap",
                    "ranges": [f"{percent(low)}–{percent(high)}" for low, high in (a, b)]})
    return out


if __name__ == "__main__":
    questions = json.loads((Path(__file__).with_name("questions.json")).read_text(encoding="utf-8"))
    print(json.dumps({"questions": [expected(q) for q in questions], "returned": returned()}, ensure_ascii=False))
