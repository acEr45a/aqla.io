# Pulse country geometry

Source: Natural Earth **v5.1.2**, Admin 0 – Countries, 1:10m, official repository:
https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_10m_admin_0_countries.geojson

Downloaded source SHA-256: `239eec57ac17f100a11e2536cffc56752c318b50ae765b0918ff7aab4ce8f255` (13,287,234 bytes).

Natural Earth data is public domain: https://www.naturalearthdata.com/about/terms-of-use/
Attribution: Made with Natural Earth. Boundaries are cartographic approximations and do not imply a position on sovereignty.

`world-lowres.json` is a mechanically reduced derivative of that unmodified official download (about 1.14 MB). All 258 features, all polygons, and all holes were retained. Processing: radial vertex thinning at 0.045 degrees for rings of ten or more vertices; Douglas–Peucker at 0.04 degrees; rounding to four decimal places unless that collapses a ring; then Douglas–Peucker at 0.05 degrees on two halves of each closed ring, split at the vertex farthest from the first. If a ring would collapse, three original vertices spanning its extent form the minimal retained ring. Rings with fewer than six vertices in the final pass are preserved. No islands or holes were dropped. These approximations are suitable for a world overview, not navigation. No hand-drawn geometry or remote runtime requests are used.

Properties were reduced to `name` (source `ADMIN`) and `countryCode` (source `ISO_A2_EH` when two uppercase letters; otherwise null). The result contains **239 distinct mapped country/territory codes**. Some codes occur on multiple source features; their polygons are combined for sampling. Thirteen features without a two-letter code still draw boundaries but cannot receive presence. Source codes (including disputed-area conventions) are not assertions of internationally recognized status. Countries absent from this pinned cartographic dataset have no invented geometry or fallback coordinates; callers must report only mapped codes.

GeoJSON order is `[longitude, latitude]`. Display positions are deterministic synthetic samples inside the corresponding polygons, accounting for holes, islands, and longitude wrapping. They represent aggregate counts, not precise member locations, population density, capitals, or geolocation measurements. Sampling is based on polygon bounding areas and is not a population distribution model.
