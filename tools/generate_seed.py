#!/usr/bin/env python3
"""
Generează tools/seed.json cu date demo pentru Firebase Realtime Database (task T14):
  /resorts  – cele 5 stațiuni pilot
  /reports  – ~150 de rapoarte realiste (vârfuri dimineața, cozi la telegondole)
  /slopeStatus – starea pârtiilor din stațiunile pilot (citită din public/data/runs_ro.geojson)

Import: consola Firebase → Realtime Database → ⋮ → Import JSON.
ATENȚIE: importul la rădăcină înlocuiește TOT conținutul bazei (inclusiv /users).
Pe o bază care are deja utilizatori, importați pe noduri separate (fișierele seed_resorts.json, seed_reports.json și seed_slope_status.json).

Utilizare: python tools/generate_seed.py
"""
import json
import pathlib
import random
import time

OUT = pathlib.Path(__file__).resolve().parent
random.seed(42)

RESORTS = {
    "poiana-brasov": {"osm": "w884881279", "name": "Poiana Brașov", "baseLat": 45.5937, "baseLon": 25.5536, "snowDepthCm": 55, "busy": 1.0},
    "sinaia": {"osm": "w1254864727", "name": "Sinaia", "baseLat": 45.3490, "baseLon": 25.5450, "snowDepthCm": 70, "busy": 0.9},
    "predeal": {"osm": "w1587490396", "name": "Predeal – Clăbucet", "baseLat": 45.5000, "baseLon": 25.5790, "snowDepthCm": 40, "busy": 0.6},
    "azuga": {"osm": "w1335350892", "name": "Azuga", "baseLat": 45.4420, "baseLon": 25.5500, "snowDepthCm": 45, "busy": 0.5},
    "straja": {"osm": "w262401139", "name": "Straja", "baseLat": 45.3270, "baseLon": 23.2000, "snowDepthCm": 80, "busy": 0.3},
    # extinderea din decembrie: domeniile mari din OpenStreetMap (baza = stația de jos a celei mai lungi instalații)
    "muntele-mic": {"osm": "w1031421319", "name": "Muntele Mic", "baseLat": 45.3582, "baseLon": 22.4888, "snowDepthCm": 90, "busy": 0.4},
    "parang": {"osm": "w762509621", "name": "Parâng", "baseLat": 45.3897, "baseLon": 23.4402, "snowDepthCm": 75, "busy": 0.5},
    "semenic": {"osm": "w300236978", "name": "Semenic", "baseLat": 45.1896, "baseLon": 22.0449, "snowDepthCm": 60, "busy": 0.3},
    "sureanu": {"osm": "w319667791", "name": "Transalpina – Șureanu", "baseLat": 45.5651, "baseLon": 23.5091, "snowDepthCm": 85, "busy": 0.4},
    "paltinis": {"osm": "w901978606", "name": "Păltiniș – Arena Platoș", "baseLat": 45.6715, "baseLon": 23.9460, "snowDepthCm": 50, "busy": 0.5},
    "vidra": {"osm": "w319681538", "name": "Ski Vidra", "baseLat": 45.4168, "baseLon": 23.7052, "snowDepthCm": 70, "busy": 0.3},
    "borsa": {"osm": "w1587496010", "name": "Borșa", "baseLat": 47.6037, "baseLon": 24.7559, "snowDepthCm": 65, "busy": 0.3},
    "ranca": {"osm": "w1587496280", "name": "Rânca", "baseLat": 45.2767, "baseLon": 23.6905, "snowDepthCm": 70, "busy": 0.4},
}

now_ms = int(time.time() * 1000)
resorts = {
    rid: {"name": r["name"], "baseLat": r["baseLat"], "baseLon": r["baseLon"], "isOpen": True,
          "snowDepthCm": r["snowDepthCm"], "schedule": "08:30–16:30", "osmSkiAreaId": r["osm"], "updatedAt": now_ms}
    for rid, r in RESORTS.items()
}

# Rapoartele demo stau pe pârtii și la instalații (ca rapoartele reale, care trec de validarea spațială):
# cozile la baza instalațiilor, celelalte pe pârtii. Coordonatele vin din public/data.
DATA = OUT.parent / "public" / "data"


def load_lines(name, key):
    path = DATA / name
    out = {}
    if not path.exists():
        return out
    for f in json.loads(path.read_text(encoding="utf-8"))["features"]:
        g = f["geometry"]
        parts = g["coordinates"] if g["type"] == "MultiLineString" else [g["coordinates"]]
        for coords in parts:
            if len(coords) >= 2:
                out.setdefault(f["properties"].get("skiAreaId"), []).append((f["properties"]["id"], coords))
    return out


RUNS = load_lines("runs_ro.geojson", "runs")
LIFTS = load_lines("lifts_ro.geojson", "lifts")


def point_on_run(osm):
    """Punct aleator pe o pârtie a domeniului (ponderat cu lungimea segmentelor)."""
    lines = RUNS.get(osm) or []
    if not lines:
        return None
    rid, coords = random.choice(lines)
    k = random.randrange(len(coords) - 1)
    (x1, y1), (x2, y2) = coords[k][:2], coords[k + 1][:2]
    t = random.random()
    return rid, y1 + t * (y2 - y1), x1 + t * (x2 - x1)


def lift_base(osm):
    """Stația de jos a unei instalații (primul punct al liniei, cu o abatere de câțiva metri)."""
    lines = LIFTS.get(osm) or []
    if not lines:
        return None
    lid, coords = random.choice(lines)
    x, y = coords[0][:2]
    return lid, y + random.uniform(-0.0002, 0.0002), x + random.uniform(-0.0002, 0.0002)


reports = {}
for i in range(150):
    rid = random.choices(list(RESORTS), weights=[r["busy"] for r in RESORTS.values()])[0]
    r = RESORTS[rid]
    age_min = random.randint(0, 170)  # toate active (< 3 h)
    created = now_ms - age_min * 60_000
    kind = random.choices(["coada", "aglomeratie", "zapada", "pericol"], weights=[4, 4, 2, 1])[0]
    spot = lift_base(r["osm"]) if kind == "coada" else point_on_run(r["osm"])
    crowd = max(1, min(5, round(random.gauss(2 + 2.5 * r["busy"], 0.8))))
    reports[f"demo{i:03d}"] = {
        "uid": "demo-user",
        "resortId": rid,
        "targetId": spot[0] if spot else None,
        "type": kind,
        "crowdLevel": crowd,
        "waitMinutes": max(0, round(random.gauss(8 + 25 * r["busy"], 6))) if kind == "coada" else None,
        "snowType": random.choice(["pudra", "batuta", "gheata", "umeda"]) if kind == "zapada" else None,
        "lat": round(spot[1] if spot else r["baseLat"] + random.uniform(-0.012, 0.012), 6),
        "lon": round(spot[2] if spot else r["baseLon"] + random.uniform(-0.015, 0.015), 6),
        "comment": "",
        "createdAt": created,
        "expiresAt": created + 3 * 3600_000,
        "stillValid": random.randint(0, 4),
        "notValid": 0,
    }

# /slopeStatus – starea pârtiilor din stațiunile pilot (fără ea, recomandarea nu găsește pârtii deschise).
runs_path = OUT.parent / "public" / "data" / "runs_ro.geojson"
osm_to_resort = {r["osm"]: rid for rid, r in RESORTS.items()}
slope_status = {}
if runs_path.exists():
    for f in json.loads(runs_path.read_text(encoding="utf-8"))["features"]:
        p = f["properties"]
        rid = osm_to_resort.get(p.get("skiAreaId"))
        if rid:
            slope_status.setdefault(rid, {})[p["id"]] = {
                "open": random.random() < 0.85,
                "groomed": random.random() < 0.7,
                "updatedBy": "demo-operator",
                "updatedAt": now_ms,
            }
else:
    print("Atenție: lipsește public/data/runs_ro.geojson – rulați întâi tools/prepare_data.py.")

(OUT / "seed_slope_status.json").write_text(json.dumps(slope_status, ensure_ascii=False, indent=1), encoding="utf-8")
print("Stare pârtii: " + ", ".join(f"{rid} {sum(s['open'] for s in v.values())}/{len(v)} deschise" for rid, v in slope_status.items()))

(OUT / "seed.json").write_text(json.dumps({"resorts": resorts, "reports": reports, "slopeStatus": slope_status}, ensure_ascii=False, indent=1), encoding="utf-8")
(OUT / "seed_resorts.json").write_text(json.dumps(resorts, ensure_ascii=False, indent=1), encoding="utf-8")
(OUT / "seed_reports.json").write_text(json.dumps(reports, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"Scris: seed.json, seed_resorts.json, seed_reports.json ({len(reports)} rapoarte). Rapoartele expiră în 3 ore – regenerați înainte de demo.")
