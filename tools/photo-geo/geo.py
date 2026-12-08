# SPDX-License-Identifier: GPL-3.0-or-later
"""Read GPS + capture date from every photo under /photos and write a city-level summary.

Exact coordinates never leave this container: the output only names GeoNames cities
(cities5000) with photo counts and date ranges. Output: /out/cities.json.
"""
import collections, json, math, subprocess, sys, time

CITIES = "/opt/cities5000.txt"
# GeoNames columns: 0 id, 1 name, 2 asciiname, 4 lat, 5 lon, 8 country code, 10 admin1, 14 population
cities, grid = [], collections.defaultdict(list)
with open(CITIES, encoding="utf-8") as f:
    for line in f:
        c = line.rstrip("\n").split("\t")
        i = len(cities)
        cities.append((c[0], c[2] or c[1], float(c[4]), float(c[5]), c[8], c[10], int(c[14] or 0)))
        grid[(math.floor(float(c[4])), math.floor(float(c[5])))].append(i)


def km(a, b, c, d):
    a, b, c, d = map(math.radians, (a, b, c, d))
    h = math.sin((c - a) / 2) ** 2 + math.cos(a) * math.cos(c) * math.sin((d - b) / 2) ** 2
    return 12742 * math.asin(math.sqrt(min(1, h)))


def nearest(lat, lon):
    gy, gx = math.floor(lat), math.floor(lon)
    for r in (1, 2, 4):
        best = min(((km(lat, lon, cities[i][2], cities[i][3]), i)
                    for dy in range(-r, r + 1) for dx in range(-r, r + 1)
                    for i in grid.get((gy + dy, (gx + dx + 180) % 360 - 180), ())), default=None)
        if best:
            return best
    return None


cmd = ["exiftool", "-r", "-n", "-fast2", "-q", "-q", "-i", "@Recycle",
       "-ext", "jpg", "-ext", "jpeg", "-ext", "heic", "-ext", "dng",
       "-if", "$Composite:GPSLatitude", "-p",
       "${Composite:GPSLatitude}\t${Composite:GPSLongitude}\t${DateTimeOriginal}", "/photos"]
agg = {}
memo = {}
n = skipped = 0
t0 = time.time()
proc = subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True, errors="replace")
for line in proc.stdout:
    try:
        lat, lon, dt = line.rstrip("\n").split("\t")
        lat, lon = float(lat), float(lon)
    except ValueError:
        skipped += 1
        continue
    if abs(lat) < 0.01 and abs(lon) < 0.01:  # unset GPS written as 0,0
        skipped += 1
        continue
    key = (round(lat, 2), round(lon, 2))
    if key not in memo:
        memo[key] = nearest(*key)
    hit = memo[key]
    if not hit:
        skipped += 1
        continue
    d, i = hit
    a = agg.setdefault(i, {"photos": 0, "days": set(), "dist": []})
    a["photos"] += 1
    day = dt[:10].replace(":", "-") if dt[:4].isdigit() else ""
    if day and day > "1990":
        a["days"].add(day)
    if len(a["dist"]) < 2000:
        a["dist"].append(d)
    n += 1
    if n % 5000 == 0:
        print(f"{n} geotagged photos, {len(agg)} places, {time.time() - t0:.0f}s", flush=True)
proc.wait()

out = []
for i, a in sorted(agg.items(), key=lambda kv: -kv[1]["photos"]):
    gid, name, lat, lon, cc, admin1, pop = cities[i]
    days = sorted(a["days"])
    dist = sorted(a["dist"])
    out.append({"geonameid": gid, "name": name, "country": cc, "admin1": admin1,
                "lat": lat, "lon": lon, "population": pop, "photos": a["photos"],
                "days": len(days), "first": days[0] if days else None,
                "last": days[-1] if days else None,
                "median_km": round(dist[len(dist) // 2], 1)})
summary = {"geotagged": n, "skipped": skipped, "exiftool_exit": proc.returncode,
           "seconds": round(time.time() - t0), "cities": out}
with open("/out/cities.json", "w", encoding="utf-8") as f:
    json.dump(summary, f, ensure_ascii=False, indent=1)
print(f"done: {n} geotagged, {len(out)} places, exiftool exit {proc.returncode}", flush=True)
sys.exit(0 if out else 1)
