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

# Blender 4.3 exports the image but loses the tint of a Multiply node.
# Keep the shared JPEGs and restore their individual PBR base colour factors.
import json
import struct

data = GLB.read_bytes()
size = struct.unpack_from("<I", data, 12)[0]
asset = json.loads(data[20:20 + size])
for material in asset["materials"]:
    tree = bpy.data.materials[material["name"]].node_tree
    color = tree.nodes.get("Principled BSDF").inputs["Base Color"]
    if color.links:
        source = color.links[0].from_node
        if source.type == "MIX_RGB" and source.blend_type == "MULTIPLY":
            material["pbrMetallicRoughness"]["baseColorFactor"] = list(source.inputs[2].default_value)
metadata = json.dumps(asset, separators=(",", ":")).encode()
metadata += b" " * (-len(metadata) % 4)
binary = data[20 + size:]
GLB.write_bytes(struct.pack("<4s4I", b"glTF", 2, 20 + len(metadata) + len(binary), len(metadata), 0x4e4f534a) + metadata + binary)
