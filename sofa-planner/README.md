# Eclipse Module Planner

Plan-view (bird's-eye) planner for the Eva **Eclipse Sofa** modules, drawn at real size.

Open `standalone.html` in a browser (`index.html` is the same page without the document wrapper, used for the Claude-hosted copy). No build step needed to use it.

- 14 modules, footprints taken from Eva's per-module tech-spec drawings (`specs/`)
- 126 product photos, one per module × fabric (`img/`, named by SKU)
- `catalog.json`: SKU, AUD price, photo and spec drawing for every module/fabric
- Edge-to-edge snapping (also swings pieces to meet the Arc's angled ends), room walls with clearances, tape measure, overlap warnings, order list with total

To rebuild `index.html` after editing `src/template.html`: `python3 src/build.py`

Unofficial tool. Data captured from eva.com.au on 2 Dec 2026; confirm dimensions and prices with Eva before ordering.

## Deploying (Railway)

`Dockerfile` + `Caddyfile` serve the folder as a static site on `$PORT`. In Railway, point a service at this repo/branch with root directory `/sofa-planner`.
