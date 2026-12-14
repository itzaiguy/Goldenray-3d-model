# Golden Ray Villa handoff

Use the committed Blender scene as the source of truth for the model. The project is a static Three.js app with a local copy of Three.js 0.164.1. The README has the server, export, and test commands.

## Accepted layout

- The building has a ten-corner stepped footprint traced from a supplied map. Dimensions are approximate.
- The white entrance wall with perforated terracotta extends to both corners and returns along the sides. Keep the parking trellis separate. The branded pier carries the dark wooden gate, and the brick wall borders the parking area on the right.
- The widened lobby is open through to the greenery-covered rear property wall. Its glazed room wall and white columns frame the seating. A lawn fills the space to the rear fence. The old fence at x = 14.605 m has moved to x = 22.605 m, spanning browser z = -15.2 to 19.2 m. These are approximate dimensions.
- The bar is recessed into the right-hand lobby wall beside the brick section. The counter is flush with the lobby face, with the service recess behind that plane.
- The walkthrough starts outside the gate. Both first- and third-person modes use the same character collision and ground-height logic.
- The lobby and bar are shown in daylight. The architectural photographs used as references are outside this repository.

## Workflow for future changes

1. Run the walkthrough and check the relevant location. The orbit viewer has presets for the gate, garden, parking, lobby, bar, and roof footprint.
2. Update the Blender file for architecture or furniture changes. Run both export scripts after changes that affect walkable surfaces or obstacles. Update the name filters in `scripts/export_collision.py` when adding or renaming collision-relevant objects.
3. Run the physics tests, then verify movement and camera changes in a browser. Check that the gate admits the player, lobby steps can be climbed, the rear garden is reachable, and solid walls and the bar counter stop the player.
4. For interface changes, check desktop mouse lock and keyboard controls, as well as the mobile joystick and drag-to-look interaction.

Blender uses Z-up. The browser uses Y-up, with the coordinate mapping `(x, y, z) -> (x, z, -y)` from Blender to Three.js. The generated collision data follows the browser coordinates. Preserve the Blender collection names used by the exporter or update the script with the same change.

## Daylight rendering

Run the shading bake in the README after exporting geometry. The atlas uses TEXCOORD_1. The baker expects the current static Blender export with unparented meshes and tightly packed attributes. Keep the material names used in site/daylight.js when editing surfaces. Keep the sun vector in that module consistent with scripts/bake.py.

The court and lounge cube faces under site/environment are static captures, in Three.js CubeCamera face order. If the layout changes, recapture from (-1.66, 2, 0.28) and (6.47, 1.57, 4.32) respectively with glass and local reflections disabled. These captures omit moving objects. The sky and plants beyond the property are approximate.
