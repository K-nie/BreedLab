# BreedLab 3D simulations (source)

The 3D field simulations are written in plain JavaScript with three.js (MIT licence) and bundled
into one file that works offline, with no CDN: `www/sim3d/trial3d.js`.

- `src/world.js`: the field station (terrain, soil texture, sky, trees, stream, building).
- `src/tools.js`: tools, pegs, stakes, tractor and field workers, all modelled in code.
- `src/main.js`: the simulation steps, mistake checks, notebook, tool tray and camera.

All art is made in code for BreedLab; no external models, textures or fonts are used.

Build after a change (needs Node 18 or later):

    cd sim3d && npm install && npm run build

Open `www/sim3d/trial3d.html` to try it. Add `?q=low` to force the phone quality level
(no shadows, lower resolution) or `?q=high` to force full quality.
