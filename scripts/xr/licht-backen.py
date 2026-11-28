# Lightmaps der VR-Taverne backen (T1, #908) – läuft in Blender (getestet mit 5.3):
#
#   node scripts/xr/lichtszene.mjs /tmp/lichtszene.json
#   blender -b --factory-startup -P scripts/xr/licht-backen.py -- /tmp/lichtszene.json /tmp/licht.png [Proben]
#
# Baut aus der Lichtszene Empfänger (Boden, Decke, Wände mit Atlas-Koordinaten), Ersatzkörper der
# Möbel und die Lichter, backt mit Cycles (GPU, wenn vorhanden) die Beleuchtungsstärke (ohne
# Eigenfarbe) in einen Atlas und schreibt ihn als PNG (sRGB). Zwei Durchgänge:
#   1. indirektes Licht aller Lichter (auch Feuer und Kronleuchter, die in der App in Echtzeit leuchten)
#   2. direktes Licht der festen Lichter (Laternen, Mondlicht an den Fenstern)
# Die Summe wird auf einen Bereich 0…1 gebracht; der Faktor steht in <ausgabe>.json (für die App).
import json
import math
import sys

import bpy
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1 :]
scene_path, out_path = argv[0], argv[1]
samples = int(argv[2]) if len(argv) > 2 else 512
data = json.load(open(scene_path))
size = data["atlas"]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.refresh_devices()
for kind in ("OPTIX", "CUDA", "HIP", "METAL", "ONEAPI"):
    if any(d.type == kind for d in prefs.devices):
        prefs.compute_device_type = kind
        for d in prefs.devices:
            d.use = d.type == kind
        scene.cycles.device = "GPU"
        break
print("Gerät:", scene.cycles.device, prefs.compute_device_type)
scene.cycles.samples = samples
scene.cycles.use_denoising = False
scene.cycles.max_bounces = 6
scene.cycles.diffuse_bounces = 4

# Welt: sehr schwaches, kühles Grundlicht (Nacht)
world = bpy.data.worlds.new("Nacht")
world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (*data["ambient"], 1)
world.node_tree.nodes["Background"].inputs["Strength"].default_value = 1.0
scene.world = world


def material(name, color):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (*color, 1)
    m.node_tree.nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.9
    return m


# three: y oben, z zum Betrachter; Blender: z oben, y nach hinten → (x, y, z) ↦ (x, −z, y)
def b(p):
    return (p[0], -p[2], p[1])


# Empfänger: ein Objekt mit allen Flächen und den Atlas-Koordinaten
verts, faces, uvs = [], [], []
for r in data["receivers"]:
    base = len(verts)
    verts += [b(c) for c in r["corners"]]
    faces.append([base, base + 1, base + 2, base + 3])
    uvs += r["uv"]
mesh = bpy.data.meshes.new("Empfaenger")
mesh.from_pydata(verts, [], faces)
uv_layer = mesh.uv_layers.new(name="Licht")
for loop in mesh.loops:
    uv_layer.data[loop.index].uv = uvs[loop.vertex_index]
receiver = bpy.data.objects.new("Empfaenger", mesh)
scene.collection.objects.link(receiver)
room_mat = material("Raum", (0.45, 0.36, 0.28))
image = bpy.data.images.new("Licht", size, size, float_buffer=True)
tex = room_mat.node_tree.nodes.new("ShaderNodeTexImage")
tex.image = image
room_mat.node_tree.nodes.active = tex
mesh.materials.append(room_mat)

wood = material("Holz", (0.28, 0.18, 0.11))
for box in data["boxes"]:
    bpy.ops.mesh.primitive_cube_add(size=2, location=b(box["center"]), rotation=(0, 0, box["yaw"]))
    o = bpy.context.active_object
    o.scale = (box["half"][0], box["half"][2], box["half"][1])
    o.data.materials.append(wood)
for cyl in data["cylinders"]:
    bpy.ops.mesh.primitive_cylinder_add(vertices=24, radius=cyl["radius"], depth=cyl["half"] * 2, location=b(cyl["center"]))
    bpy.context.active_object.data.materials.append(wood)

lights = []
for i, l in enumerate(data["lights"]):
    if l["kind"] == "point":
        ld = bpy.data.lights.new(f"Licht{i}", "POINT")
        ld.shadow_soft_size = l["radius"]
    else:
        ld = bpy.data.lights.new(f"Licht{i}", "AREA")
        ld.shape = "RECTANGLE"
        ld.size, ld.size_y = l["size"]
    ld.color = l["color"]
    ld.energy = l["watt"]
    o = bpy.data.objects.new(f"Licht{i}", ld)
    o.location = b(l["at"])
    if l["kind"] == "area":
        # Flächenlicht strahlt entlang seiner −z-Achse; auf die Blickrichtung in den Raum drehen.
        # Fenster sind senkrecht: −z erst waagerecht kippen (90° um x zeigt nach +y), dann zur Blickrichtung drehen.
        f = b(l["facing"])
        o.rotation_euler = (math.pi / 2, 0, math.atan2(-f[0], f[1]))
    scene.collection.objects.link(o)
    lights.append((o, l))

bpy.ops.object.select_all(action="DESELECT")
receiver.select_set(True)
bpy.context.view_layer.objects.active = receiver
scene.render.bake.margin = 8
scene.render.bake.use_pass_color = False


def bake(filter_direct, filter_indirect, only_static):
    for o, l in lights:
        o.hide_render = only_static and l["realtime"]
    scene.render.bake.use_pass_direct = filter_direct
    scene.render.bake.use_pass_indirect = filter_indirect
    image.pixels.foreach_set(np.zeros(size * size * 4, dtype=np.float32))
    bpy.ops.object.bake(type="DIFFUSE")
    px = np.empty(size * size * 4, dtype=np.float32)
    image.pixels.foreach_get(px)
    return px.reshape(size, size, 4)[:, :, :3].copy()


indirect = bake(False, True, False)
direct = bake(True, False, True)
light = indirect + direct

# Rauschen glätten (kleiner Kasten-Weichzeichner, 3 Durchgänge ≈ Gauß)
for _ in range(3):
    pad = np.pad(light, ((1, 1), (1, 1), (0, 0)), mode="edge")
    light = sum(pad[dy : dy + size, dx : dx + size] for dy in range(3) for dx in range(3)) / 9.0

scale = float(np.percentile(light, 99.5)) or 1.0
norm = np.clip(light / scale, 0, 1)
srgb = np.where(norm <= 0.0031308, norm * 12.92, 1.055 * np.power(norm, 1 / 2.4) - 0.055)
out = bpy.data.images.new("Ausgabe", size, size)
out.pixels.foreach_set(np.concatenate([srgb, np.ones((size, size, 1), dtype=np.float32)], axis=2).astype(np.float32).ravel())
out.filepath_raw = out_path
out.file_format = "PNG"
out.save()
json.dump({"faktor": scale, "proben": samples, "groesse": size}, open(out_path.rsplit(".", 1)[0] + ".json", "w"), indent=2)
print(f"✓ Lightmap {out_path} (Faktor {scale:.4f}, {samples} Proben)")
