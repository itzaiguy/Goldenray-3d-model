# Golden Ray Villa

[Walk through Golden Ray Villa](https://golden-ray-villa-83b.pages.dev/) · [View the property from above](https://golden-ray-villa-83b.pages.dev/inspect?view=perimeter)

A full-page browser walkthrough of the Golden Ray Villa model. Walk around the entrance, parking court, courtyard, open lobby, recessed bar and rear garden in first or third person. **Model & files** opens the orbit viewer and downloads.

![Entrance and extended terracotta screen](site/files/golden-ray-villa.png)

The browser uses physically based materials, precomputed ambient shading, daylight shadows and local reflections. Textures are packed into the Blender and GLB files. The sky, additional trees, reflective glass and lighting adjustments are part of the browser experience. The surrounding landscape is illustrative. See [material credits](CREDITS.md).

## Publishing updates

Cloudflare Pages watches the `main` branch of `itzaiguy/Goldenray-3d-model`. Push the updated source and exported assets to `main` to publish a new version. After the build succeeds, reload the walkthrough at the same address. [Check the deployed commit](https://golden-ray-villa-83b.pages.dev/revision.txt) against the latest GitHub commit.

Pages runs `node scripts/build-pages.mjs` at the repository root and publishes `dist/`. The build splits the GLB into independently compressed files below the Pages size limit. The browser reconstructs the model without reducing quality. The original GLB download points to the same GitHub revision. For local development, use the source directory as described below.

## Run locally

From the repository root, start the static server with Python 3.

```sh
python3 -m http.server 3000 --directory site
```

Open <http://localhost:3000/> and select **Start walking**. Three.js and the model are served locally with the page.

- **Desktop** — Use WASD or the arrow keys to move, the mouse to look, Shift to run, and V to switch cameras. Q and E turn the camera with the keyboard. Escape releases the pointer and R returns to the entrance.
- **Mobile** — Use the joystick to move and drag the scene to look around.
- **Orbit** — Open [the model viewer](site/inspect.html) from **Model & files**. The running app also accepts links such as `inspect.html?view=lobby` and `inspect.html?view=bar`.

## Property boundary

![Rear garden behind the open lobby](site/files/rear-garden.png)

The terracotta screen continues on both sides of the entrance and wraps around the two side boundaries. The gate remains the main opening. A separate planted trellis borders the parking area. The full-width rear garden wall sits about 8 metres farther back than in the first daylight version. These distances are visual estimates.

In the orbit viewer, choose **Street wall** to see the extended frontage, **Rear garden** to look across the lawn from the open lobby, or **Perimeter** to see the connected walls. Direct links use `inspect.html?view=street`, `inspect.html?view=rear` and `inspect.html?view=perimeter`.

## Project files

| Path | Purpose |
| --- | --- |
| `site/index.html`, `site/walk.js`, `site/walk.css` | Walkthrough interface, camera modes, controls, and rendering |
| `site/daylight.js`, `site/environment/` | Shared lighting, glass, reflection probes and extra vegetation |
| `scripts/bake.py` | Bake ambient shading and tangent frames into a freshly exported GLB |
| `site/visitor.js` | Third-person visitor and limb geometry |
| `site/walk-physics.js`, `site/collision.json` | Walking and collision logic, plus the exported floor and obstacle data |
| `site/inspect.html`, `site/viewer.js` | Orbit viewer and architectural camera presets |
| `site/files/golden-ray-villa.blend` | Editable Blender source for the current scene |
| `site/files/golden-ray-villa.glb` | Model loaded by the browser |
| `AGENTS.md` | Handoff for a developer or coding agent |

## Update the model

Open the source file in Blender 4.3 or later and save your edits. The Python dependencies below are only needed to regenerate shading. The tested setup uses Blender 4.3.2 and Python 3.12 on Linux. Run these commands from the repository root.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.txt
blender -b site/files/golden-ray-villa.blend -t 4 --python-exit-code 1 --python scripts/export_model.py
.venv/bin/python scripts/bake.py
blender -b site/files/golden-ray-villa.blend -t 4 --python-exit-code 1 --python scripts/export_collision.py
node --test tests/walk-physics.test.mjs
```

The bake traces ambient visibility and a single bounce of sunlight over static surfaces. It takes a few minutes on a CPU. Start from the fresh Blender export each time. The textured GLB is about 60 MB. The browser limits outstanding frames and adjusts resolution while moving on slower devices.

The Node 20 or later tests cover the gate, wall collisions, lobby steps, and the route to the rear garden. Blender is needed for model exports. The browser app can run from the committed GLB.

The building footprint was estimated from the supplied map and photographs. Upper-floor room interiors are outside the modeled walkthrough. The bundled Three.js license is in [site/vendor/LICENSE](site/vendor/LICENSE).

## Missed GitHub notifications

The separate Cloudflare Worker `golden-ray-villa-sync` checks the public GitHub commit against the live revision every three minutes. If they differ, it calls the Pages deploy hook for `main`. A six-hour cache entry limits repeated requests for the same revision at a given location. A fresh commit uses its own key.

The Worker source is in `scripts/pages-sync.mjs`. Its cron expression is `*/3 * * * *`. It has no public route. Keep the Pages deploy hook URL in the Worker secret `DEPLOY_HOOK`. Changes to this helper require updating the Worker separately. Ordinary edits to the walkthrough need only a push to `main`.
