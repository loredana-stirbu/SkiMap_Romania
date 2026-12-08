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
}

now_ms = int(time.time() * 1000)
resorts = {
    rid: {"name": r["name"], "baseLat": r["baseLat"], "baseLon": r["baseLon"], "isOpen": True,
          "snowDepthCm": r["snowDepthCm"], "schedule": "08:30–16:30", "osmSkiAreaId": r["osm"], "updatedAt": now_ms}
    for rid, r in RESORTS.items()
}

reports = {}
for i in range(150):
    rid = random.choices(list(RESORTS), weights=[r["busy"] for r in RESORTS.values()])[0]
    r = RESORTS[rid]
    age_min = random.randint(0, 170)  # toate active (< 3 h)
    created = now_ms - age_min * 60_000
    kind = random.choices(["coada", "aglomeratie", "zapada", "pericol"], weights=[4, 4, 2, 1])[0]
    crowd = max(1, min(5, round(random.gauss(2 + 2.5 * r["busy"], 0.8))))
    reports[f"demo{i:03d}"] = {
        "uid": "demo-user",
        "resortId": rid,
        "targetId": None,
        "type": kind,
        "crowdLevel": crowd,
        "waitMinutes": max(0, round(random.gauss(8 + 25 * r["busy"], 6))) if kind == "coada" else None,
        "snowType": random.choice(["pudra", "batuta", "gheata", "umeda"]) if kind == "zapada" else None,
        "lat": round(r["baseLat"] + random.uniform(-0.012, 0.012), 6),
        "lon": round(r["baseLon"] + random.uniform(-0.015, 0.015), 6),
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
