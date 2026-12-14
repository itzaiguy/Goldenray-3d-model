"""Export the hotel model for the browser from the current Blender file."""

from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[1]
GLB = ROOT / "site" / "files" / "golden-ray-villa.glb"
MODEL_COLLECTIONS = (
    "01 ", "02 ", "03 ", "04 ", "05 ", "06 ", "07 ", "09 ",
)

GLB.parent.mkdir(parents=True, exist_ok=True)
for obj in bpy.context.view_layer.objects:
    in_model = any(
        col.name.startswith(MODEL_COLLECTIONS) for col in obj.users_collection
    )
    obj.select_set(in_model)
bpy.ops.export_scene.gltf(
    filepath=str(GLB),
    export_format="GLB",
    use_selection=True,
    export_apply=True,
    export_extras=True,
)
