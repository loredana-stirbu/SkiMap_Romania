#!/usr/bin/env python3
"""
Pregătirea datelor GIS pentru SkiMap România (task T4).

Descarcă din OpenStreetMap (Overpass API) domeniile schiabile, pârtiile și instalațiile pe cablu
din România și scrie trei fișiere GeoJSON în public/data/:

  ski_areas_ro.geojson  – domenii schiabile (landuse=winter_sports), Polygon
  runs_ro.geojson       – pârtii de schi alpin (piste:type=downhill), LineString
  lifts_ro.geojson      – instalații pe cablu (aerialway=*), LineString

Fiecare pârtie / instalație primește skiAreaId = id-ul domeniului în care se află.
Datele © OpenStreetMap contributors, licență ODbL – atribuirea apare pe hartă.

Utilizare (din folderul proiectului):
    pip install requests shapely
    python tools/prepare_data.py
"""
import json
import math
import pathlib
import sys

import requests
from shapely.geometry import LineString, Polygon, mapping, shape
from shapely.strtree import STRtree

OVERPASS = "https://overpass-api.de/api/interpreter"
OUT = pathlib.Path(__file__).resolve().parent.parent / "public" / "data"

QUERY = """
[out:json][timeout:180];
area["ISO3166-1"="RO"][admin_level=2]->.ro;
(
  way["landuse"="winter_sports"](area.ro);
  relation["landuse"="winter_sports"](area.ro);
  way["piste:type"="downhill"](area.ro);
  way["aerialway"]["aerialway"!~"station|pylon|goods"](area.ro);
);
out geom tags;
"""

# Pilot: legăm domeniile OSM de id-urile din /resorts (Firebase) după nume.
# Domeniile asociate explicit cu o stațiune din /resorts, după id-ul OSM (au prioritate față de potrivirea după nume).
PILOT_BY_ID = {
    "w1031421319": "muntele-mic", "w762509621": "parang", "w300236978": "semenic", "w319667791": "sureanu",
    "w901978606": "paltinis", "w319681538": "vidra", "w1587496010": "borsa", "w1587496280": "ranca",
}

PILOT = {
    "poiana": "poiana-brasov",
    "sinaia": "sinaia",
    "clăbucet": "predeal",
    "clabucet": "predeal",
    "predeal": "predeal",
    "azuga": "azuga",
    "straja": "straja",
}


def length_m(coords):
    total = 0.0
    for (lon1, lat1), (lon2, lat2) in zip(coords, coords[1:]):
        dx = math.radians(lon2 - lon1) * math.cos(math.radians((lat1 + lat2) / 2))
        dy = math.radians(lat2 - lat1)
        total += 6371000 * math.hypot(dx, dy)
    return round(total)


def main():
    print("Interoghez Overpass (poate dura 1–2 minute)…")
    # Overpass respinge User-Agent-ul implicit al lui requests (HTTP 406).
    headers = {"User-Agent": "skimap-romania-data-prep/1.0", "Accept": "application/json"}
    r = requests.post(OVERPASS, data={"data": QUERY}, headers=headers, timeout=300)
    r.raise_for_status()
    elements = r.json()["elements"]

    areas, runs, lifts = [], [], []
    for el in elements:
        tags = el.get("tags", {})
        if el["type"] == "way" and "geometry" in el:
            coords = [(p["lon"], p["lat"]) for p in el["geometry"]]
        elif el["type"] == "relation":
            outer = [m for m in el.get("members", []) if m.get("role") == "outer" and "geometry" in m]
            if not outer:
                continue
            coords = [(p["lon"], p["lat"]) for p in outer[0]["geometry"]]
        else:
            continue
        name = tags.get("name") or tags.get("piste:name") or ""
        osm_id = f"{el['type'][0]}{el['id']}"

        if tags.get("landuse") == "winter_sports" and len(coords) >= 4:
            resort_id = PILOT_BY_ID.get(osm_id) or next((v for k, v in PILOT.items() if k in name.lower()), None)
            areas.append({"id": osm_id, "name": name or "Domeniu schiabil", "resortId": resort_id,
                          "status": "operating", "geom": Polygon(coords)})
        elif tags.get("piste:type") == "downhill" and len(coords) >= 2:
            runs.append({"id": osm_id, "name": name or "Pârtie fără nume",
                         "difficulty": tags.get("piste:difficulty", "unknown"),
                         "grooming": tags.get("piste:grooming", ""),
                         "lengthM": length_m(coords), "geom": LineString(coords)})
        elif "aerialway" in tags and len(coords) >= 2:
            lifts.append({"id": osm_id, "name": name or tags["aerialway"], "liftType": tags["aerialway"],
                          "capacity": tags.get("aerialway:capacity", ""), "geom": LineString(coords)})

    # skiAreaId: domeniul care conține / e cel mai aproape (< ~500 m) de fiecare pârtie / instalație
    tree = STRtree([a["geom"] for a in areas])
    for item in runs + lifts:
        idx = tree.query(item["geom"].buffer(0.005), predicate="intersects")
        item["skiAreaId"] = areas[int(idx[0])]["id"] if len(idx) else None

    OUT.mkdir(parents=True, exist_ok=True)
    for fname, items in (("ski_areas_ro", areas), ("runs_ro", runs), ("lifts_ro", lifts)):
        fc = {
            "type": "FeatureCollection",
            "name": fname,
            "attribution": "© OpenStreetMap contributors (ODbL)",
            "features": [
                {"type": "Feature", "properties": {k: v for k, v in it.items() if k != "geom"},
                 "geometry": mapping(it["geom"])}
                for it in items
            ],
        }
        (OUT / f"{fname}.geojson").write_text(json.dumps(fc, ensure_ascii=False), encoding="utf-8")
        print(f"{fname}: {len(items)} obiecte")

    missing = [r for r in runs if not r["skiAreaId"]]
    if missing:
        print(f"Atenție: {len(missing)} pârtii nu au fost asociate cu un domeniu (se pot corecta manual).")
    pilots = {a['resortId'] for a in areas if a['resortId']}
    print("Stațiuni pilot găsite:", ", ".join(sorted(pilots)) or "niciuna – verificați numele în PILOT")
    print("Puneți osmSkiAreaId (id-ul domeniului) în /resorts pentru fiecare stațiune pilot.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
