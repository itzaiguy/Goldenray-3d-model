# Golden Ray Villa

A full-page browser walkthrough of the Golden Ray Villa model. Walk around the entrance, parking court, courtyard, open lobby, and recessed bar in first or third person. **Model & files** opens the orbit viewer and downloads.

![The open lobby and recessed bar](site/files/golden-ray-villa.png)

## Run locally

From the repository root, start the static server with Python 3.

```sh
python3 -m http.server 8000 --directory site
```

Open <http://localhost:8000/> and select **Start walking**. Three.js and the model are served locally with the page.

- **Desktop** — Use WASD or the arrow keys to move, the mouse to look, Shift to run, and V to switch cameras. Q and E turn the camera with the keyboard. Escape releases the pointer and R returns to the entrance.
- **Mobile** — Use the joystick to move and drag the scene to look around.
- **Orbit** — Open [the model viewer](site/inspect.html) from **Model & files**. The running app also accepts links such as `inspect.html?view=lobby` and `inspect.html?view=bar`.

## Project files

| Path | Purpose |
| --- | --- |
| `site/index.html`, `site/walk.js`, `site/walk.css` | Walkthrough interface, camera modes, controls, and rendering |
| `site/visitor.js` | Third-person visitor and limb geometry |
| `site/walk-physics.js`, `site/collision.json` | Walking and collision logic, plus the exported floor and obstacle data |
| `site/inspect.html`, `site/viewer.js` | Orbit viewer and architectural camera presets |
| `site/files/golden-ray-villa.blend` | Editable Blender source for the current scene |
| `site/files/golden-ray-villa.glb` | Model loaded by the browser |
| `AGENTS.md` | Handoff for a developer or coding agent |

## Update the model

Open the source file in Blender 4.3 or later and save your edits. Run the exporter and collision generator from the repository root.

```sh
blender -b site/files/golden-ray-villa.blend -t 4 --python-exit-code 1 --python scripts/export_model.py
blender -b site/files/golden-ray-villa.blend -t 4 --python-exit-code 1 --python scripts/export_collision.py
node --test tests/walk-physics.test.mjs
```

The Node 20 or later tests cover the gate, wall collisions, lobby steps, and the route to the rear garden. Blender is needed for model exports. The browser app can run from the committed GLB.

The building footprint was estimated from the supplied map and photographs. Upper-floor room interiors are outside the modeled walkthrough. The bundled Three.js license is in [site/vendor/LICENSE](site/vendor/LICENSE).
