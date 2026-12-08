# photo-geo

A one-shot container that reads the GPS tags of a photo library and writes a **city-level**
summary, for adding footprint pins (`scripts/photo-places.mjs`). It runs exiftool over the
library read-only with no network and maps each geotagged photo to the nearest GeoNames city
with population ≥ 5000 ([cities5000](https://download.geonames.org/export/dump/), CC BY 4.0,
downloaded when the image is built).

- Output: `out/cities.json` — per city: name, country code, GeoNames centroid, photo count,
  distinct days, first/last date, median distance of photos to the centroid. Exact photo
  coordinates are not written anywhere, so the summary does not reveal your home address.
- Run: `PHOTOS_DIR=/path/to/photos docker compose up --build`; the container exits when done.
  About 7 minutes for 76,000 photos on a NAS hard disk. A rerun overwrites the output.
- Then `node scripts/photo-places.mjs tools/photo-geo/out/cities.json --content <your content>`
  lists areas with ≥ 10 photos that no pin covers within 30 km. Check each one: nearest-city
  matching can pick a same-named town or a place across a border, and you may want to leave
  out airports and your own neighbourhood.
