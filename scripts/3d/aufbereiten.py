#!/usr/bin/env python3
"""
Headless Blender-Aufbereitung für 3D-Spielfiguren und Voxel-Props (P3 #1457, W5 #1617).

Aufruf:
  blender -b -P scripts/3d/aufbereiten.py -- \
    --eingabe roh.glb \
    --ausgabe ziel.glb \
    [--blend ziel.blend] \
    [--lod1 ziel-lod1.glb] \
    [--meta ziel.meta.json] \
    [--drehteller drehteller.png] \
    [--hoehe 0.045] \
    [--lod0 2600] \
    [--lod1-ziel 700] \
    [--textur 512] \
    [--kollision zylinder|kapsel|huelle] \
    [--voxel 0.04] \
    [--voxel-palette 24] \
    [--drehen-z 0]

Schritte:
  1. Rohmodell (GLB/glTF) laden, alle Meshes vereinen, Transformationen anwenden.
  2. Optional um X/Y/Z drehen, Fußpunkt exakt auf Z=0 (glTF Y=0) und X/Y zentrieren,
     auf Zielhöhe in Metern skalieren.
  3a. Ohne `--voxel`: Geometrie für LOD0 (<= 3000 Dreiecke) und LOD1 (<= 800 Dreiecke)
      reduzieren, Normalen glätten, Texturen verkleinern.
  3b. Mit `--voxel <groesse>`: Blenders `REMESH` (`mode='BLOCKS'`) + planare Flächenreduktion,
      nächste Quellfarbe aus Textur/Material je Voxel auf eine Mini-Palette (Vertex Colors `Col`)
      quantisiert und texturlos im Budget exportiert.
  4. Kollisionsform berechnen und optional `.blend` + 8-Ansichten-Drehteller erzeugen.
"""

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile

try:
    import bmesh
    import bpy
    from mathutils import Euler, Matrix, Vector
    from mathutils.bvhtree import BVHTree
    from mathutils.geometry import barycentric_transform

    HAS_BLENDER = True
except ImportError:
    bmesh = None
    bpy = None
    Euler = None
    Matrix = None
    Vector = None
    BVHTree = None
    barycentric_transform = None
    HAS_BLENDER = False


def parse_args(argv=None):
    if argv is None:
        raw = sys.argv
        if "--" in raw:
            argv = raw[raw.index("--") + 1 :]
        else:
            argv = []
    p = argparse.ArgumentParser(description="3D-Spielfigur oder Voxel-Prop in Blender aufbereiten")
    p.add_argument("--eingabe", required=True, help="Pfad zum Roh-GLB/glTF")
    p.add_argument("--ausgabe", required=True, help="Ausgabe-GLB (LOD0)")
    p.add_argument("--blend", default="", help="Optional: .blend-Datei speichern")
    p.add_argument("--lod1", default="", help="Optional: LOD1-GLB exportieren")
    p.add_argument("--meta", default="", help="Optional: Metadaten-JSON (Dreiecke, Kollision)")
    p.add_argument("--drehteller", default="", help="Optional: 8-Ansichten-Drehteller (PNG)")
    p.add_argument("--hoehe", type=float, default=0.045, help="Zielhöhe in Metern (Standard 0.045)")
    p.add_argument("--lod0", type=int, default=2600, help="Zieldreiecke LOD0 (<= 3000)")
    p.add_argument("--lod1-ziel", type=int, default=700, help="Zieldreiecke LOD1 (<= 800)")
    p.add_argument("--textur", type=int, default=512, help="Maximale Texturkantenlänge in px")
    p.add_argument(
        "--kollision",
        choices=["zylinder", "kapsel", "huelle"],
        default="zylinder",
        help="Kollisionsform für Rapier-Physik",
    )
    p.add_argument("--voxel", type=float, default=0.0, help="Optional: Voxel-Kantenlänge in Metern (z. B. 0.04)")
    p.add_argument("--voxel-palette", type=int, default=24, help="Max. Vertex-Farben bei --voxel (2..64)")
    p.add_argument("--drehen-x", type=float, default=0.0, help="Drehung um X-Achse in Grad")
    p.add_argument("--drehen-y", type=float, default=0.0, help="Drehung um Y-Achse in Grad")
    p.add_argument("--drehen-z", type=float, default=0.0, help="Drehung um Z-Achse in Grad")
    return p.parse_args(argv)


def compute_voxel_octree_depth(max_extent: float, voxel_size: float, min_depth: int = 3, max_depth: int = 8):
    """Berechnet Octree-Tiefe und REMESH-Skalierung aus gewünschter Voxelgröße."""
    if voxel_size <= 0.0:
        raise ValueError("voxel_size muss positiv sein.")
    extent = max(1e-4, float(max_extent))
    cells = max(4.0, extent / float(voxel_size))
    raw_depth = int(math.ceil(math.log2(cells)))
    depth = max(min_depth, min(max_depth, raw_depth))
    ideal = extent / (float(voxel_size) * float(1 << depth))
    scale = max(0.55, min(0.99, round(ideal, 4)))
    return depth, scale


def quantize_rgb_palette(colors, max_colors: int = 24):
    """Quantisiert eine Liste aus (r,g,b)-Tupeln (0..1) deterministisch per Median-Cut."""
    limit = max(2, min(64, int(max_colors)))
    if not colors:
        return [], []
    clean = [
        (
            max(0.0, min(1.0, float(c[0]))),
            max(0.0, min(1.0, float(c[1]))),
            max(0.0, min(1.0, float(c[2]))),
        )
        for c in colors
    ]
    indexed = list(enumerate(clean))
    buckets = [indexed]

    while len(buckets) < limit:
        best_idx = -1
        best_range = -1.0
        best_channel = 0
        for bi, bucket in enumerate(buckets):
            if len(bucket) < 2:
                continue
            for ch in (0, 1, 2):
                vals = [item[1][ch] for item in bucket]
                span = max(vals) - min(vals)
                if span > best_range:
                    best_range = span
                    best_idx = bi
                    best_channel = ch
        if best_idx < 0 or best_range < 1e-4:
            break
        bucket = sorted(buckets.pop(best_idx), key=lambda item: item[1][best_channel])
        mid = len(bucket) // 2
        buckets.append(bucket[:mid])
        buckets.append(bucket[mid:])

    palette = []
    out_indices = [0] * len(clean)
    for pi, bucket in enumerate(buckets):
        n = float(len(bucket))
        avg = (
            round(sum(item[1][0] for item in bucket) / n, 4),
            round(sum(item[1][1] for item in bucket) / n, 4),
            round(sum(item[1][2] for item in bucket) / n, 4),
        )
        palette.append(avg)
        for orig_i, _ in bucket:
            out_indices[orig_i] = pi

    return palette, out_indices


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_model(path: str):
    ext = os.path.splitext(path)[1].lower()
    if ext in (".glb", ".gltf"):
        bpy.ops.import_scene.gltf(filepath=path)
    elif ext == ".obj":
        bpy.ops.wm.obj_import(filepath=path)
    else:
        raise ValueError(f"Nicht unterstütztes Eingabeformat: {ext}")


def join_all_meshes():
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        raise RuntimeError("Kein Mesh in der Eingabedatei gefunden.")
    bpy.ops.object.select_all(action="DESELECT")
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    # Leere Eltern-Objekte entfernen und Weltmatrix übernehmen
    world = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = world
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    # Nicht-Mesh-Hilfsobjekte entfernen
    for o in list(bpy.context.scene.objects):
        if o != obj:
            bpy.data.objects.remove(o, do_unlink=True)
    obj.name = "Figur"
    return obj


def normalize_pose_and_scale(obj, target_height: float, rot_z_deg: float, rot_x_deg: float = 0.0, rot_y_deg: float = 0.0):
    if abs(rot_x_deg) > 1e-4 or abs(rot_y_deg) > 1e-4 or abs(rot_z_deg) > 1e-4:
        rot = Euler((math.radians(rot_x_deg), math.radians(rot_y_deg), math.radians(rot_z_deg)), "XYZ").to_matrix()
        for v in obj.data.vertices:
            v.co = rot @ v.co
        obj.data.update()

    verts = [obj.matrix_world @ v.co for v in obj.data.vertices]
    min_x = min(v.x for v in verts)
    max_x = max(v.x for v in verts)
    min_y = min(v.y for v in verts)
    max_y = max(v.y for v in verts)
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)
    height = max_z - min_z
    if height <= 1e-6:
        raise RuntimeError("Modell hat Höhe 0.")

    scale = target_height / height
    cx = (min_x + max_x) * 0.5
    cy = (min_y + max_y) * 0.5

    # Erst in den Ursprung (Fußpunkt Z=0, Mitte X/Y=0), dann skalieren
    for v in obj.data.vertices:
        v.co.x = (v.co.x - cx) * scale
        v.co.y = (v.co.y - cy) * scale
        v.co.z = (v.co.z - min_z) * scale
    obj.data.update()


def count_triangles(obj) -> int:
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    n = len(bm.faces)
    bm.free()
    return n


def decimate_to(obj, target_tris: int):
    current = count_triangles(obj)
    if current <= target_tris:
        return current
    ratio = max(0.01, min(0.99, target_tris / float(current)))
    mod = obj.modifiers.new(name="Reduktion", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=mod.name)

    # Nachschärfen, falls Decimate knapp über Ziel geblieben ist
    after = count_triangles(obj)
    if after > target_tris and after > 0:
        ratio2 = max(0.05, (target_tris * 0.94) / float(after))
        mod2 = obj.modifiers.new(name="Reduktion2", type="DECIMATE")
        mod2.decimate_type = "COLLAPSE"
        mod2.ratio = ratio2
        mod2.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod2.name)
        after = count_triangles(obj)
    return after


def smooth_shade(obj):
    bpy.context.view_layer.objects.active = obj
    # Importierte Custom-Split-Normals aus glTF veralten beim Decimate und erzeugen dunkle Flecken
    if obj.data.has_custom_normals:
        bpy.ops.mesh.customdata_custom_splitnormals_clear()
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    for poly in obj.data.polygons:
        poly.use_smooth = True
    obj.data.update()


def resize_textures(max_px: int):
    for img in bpy.data.images:
        if img.size[0] == 0 or img.size[1] == 0:
            continue
        w, h = img.size[0], img.size[1]
        if max(w, h) > max_px:
            scale = max_px / float(max(w, h))
            nw = max(4, int(round(w * scale)))
            nh = max(4, int(round(h * scale)))
            img.scale(nw, nh)
        try:
            img.pack()
        except RuntimeError:
            pass


def compute_collision(obj, kind: str):
    verts = [v.co.copy() for v in obj.data.vertices]
    min_x = min(v.x for v in verts)
    max_x = max(v.x for v in verts)
    min_y = min(v.y for v in verts)
    max_y = max(v.y for v in verts)
    min_z = min(v.z for v in verts)
    max_z = max(v.z for v in verts)
    # glTF: X = X, Y = Z (Höhe), Z = -Y
    width = max_x - min_x
    depth = max_y - min_y
    height = max_z - min_z
    radius = round(max(width, depth) * 0.5, 5)
    bbox = {
        "breite": round(width, 5),
        "hoehe": round(height, 5),
        "tiefe": round(depth, 5),
    }

    if kind == "zylinder":
        return {
            "form": "cylinder",
            "halbhoehe": round(height * 0.5, 5),
            "radius": radius,
            "bbox": bbox,
        }
    if kind == "kapsel":
        half_cyl = max(0.001, height * 0.5 - radius)
        return {
            "form": "capsule",
            "halbhoehe": round(half_cyl, 5),
            "radius": radius,
            "bbox": bbox,
        }

    # Konvexe Hülle <= 64 Punkte (in glTF-Koordinaten: x, z, -y)
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    res = bmesh.ops.convex_hull(bm, input=bm.verts[:])
    hull_verts = [
        elem.co.copy()
        for elem in res.get("geom", [])
        if isinstance(elem, bmesh.types.BMVert)
    ]
    bm.free()
    # Auf höchstens 64 gleichmäßig verteilte Punkte ausdünnen
    if len(hull_verts) > 64:
        step = len(hull_verts) / 64.0
        hull_verts = [hull_verts[int(i * step)] for i in range(64)]
    pts = [
        [round(v.x, 5), round(v.z, 5), round(-v.y, 5)]
        for v in hull_verts
    ]
    return {
        "form": "convex",
        "punkte": pts,
        "anzahlPunkte": len(pts),
        "bbox": bbox,
    }


def export_glb(obj, out_path: str):
    os.makedirs(os.path.dirname(os.path.abspath(out_path)), exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_yup=True,
    )


def render_turntable(obj, out_png: str, height: float):
    """Rendert 8 Ansichten (je 45 Grad) um die Figur und setzt sie als 4x2-Kontaktbogen zusammen."""
    verts = [v.co for v in obj.data.vertices]
    span_x = max(v.x for v in verts) - min(v.x for v in verts)
    span_y = max(v.y for v in verts) - min(v.y for v in verts)
    extent = max(height, span_x, span_y)
    scene = bpy.context.scene
    # CYCLES auf CPU oder EEVEE – in Headless Linux ohne Display läuft CYCLES CPU zuverlässig
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 24
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 320
    scene.render.resolution_y = 320
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = "PNG"
    scene.render.film_transparent = False

    # Warmes Studio-Umgebungslicht passend zur Stilbibel
    world = bpy.data.worlds.new("Studio")
    scene.world = world
    if not world.use_nodes:
        world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.14, 0.12, 0.10, 1.0)
        bg.inputs[1].default_value = 0.9

    # Bodenscheibe als Maßstab / Schattenfänger
    bpy.ops.mesh.primitive_cylinder_add(vertices=48, radius=extent * 0.9, depth=extent * 0.04, location=(0, 0, -extent * 0.02))
    base = bpy.context.active_object
    mat_base = bpy.data.materials.new("Boden")
    if not mat_base.use_nodes:
        mat_base.use_nodes = True
    bsdf = mat_base.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (0.24, 0.20, 0.16, 1.0)
        bsdf.inputs["Roughness"].default_value = 0.85
    base.data.materials.append(mat_base)

    # 3-Punkt-Beleuchtung
    def add_light(name, loc, energy, color):
        ld = bpy.data.lights.new(name, type="AREA")
        ld.energy = energy
        ld.color = color
        ld.size = extent * 1.6
        lo = bpy.data.objects.new(name, ld)
        scene.collection.objects.link(lo)
        lo.location = loc
        direction = Vector((0, 0, height * 0.5)) - Vector(loc)
        lo.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        return lo

    l1 = add_light("Key", (extent * 2.2, -extent * 2.4, extent * 2.6), extent * 22.0, (1.0, 0.96, 0.90))
    l2 = add_light("Fill", (-extent * 2.4, -extent * 1.2, extent * 1.4), extent * 10.0, (0.85, 0.92, 1.0))
    l3 = add_light("Rim", (0.0, extent * 2.6, extent * 2.2), extent * 14.0, (1.0, 0.94, 0.84))

    cam_data = bpy.data.cameras.new("Kamera")
    cam_data.lens = 65
    cam_data.clip_start = max(0.001, extent * 0.05)
    cam_data.clip_end = max(10.0, extent * 200.0)
    cam = bpy.data.objects.new("Kamera", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam

    dist = extent * 2.45
    target = Vector((0.0, 0.0, height * 0.48))

    with tempfile.TemporaryDirectory(prefix="bub-drehteller-") as tmp:
        frames = []
        for i in range(8):
            angle = math.radians(i * 45.0)
            # 6 seitliche Ansichten leicht erhöht, 1 steil von oben-vorn, 1 steil von oben-hinten
            elev = math.radians(22.0 if i < 6 else 52.0)
            cx = math.sin(angle) * math.cos(elev) * dist
            cy = -math.cos(angle) * math.cos(elev) * dist
            cz = target.z + math.sin(elev) * dist
            cam.location = (cx, cy, cz)
            cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
            fp = os.path.join(tmp, f"ansicht-{i}.png")
            scene.render.filepath = fp
            bpy.ops.render.render(write_still=True)
            frames.append(fp)

        os.makedirs(os.path.dirname(os.path.abspath(out_png)), exist_ok=True)
        # ImageMagick montage (4x2)
        cmd = [
            "magick",
            "montage",
            *frames,
            "-tile",
            "4x2",
            "-geometry",
            "320x320+4+4",
            "-background",
            "#1c1712",
            out_png,
        ]
        subprocess.run(cmd, check=True)

    # Studio-Objekte wieder wegräumen, falls danach noch etwas gespeichert wird
    for o in (base, l1, l2, l3, cam):
        bpy.data.objects.remove(o, do_unlink=True)


def _read_material_samplers(obj):
    samplers = []
    for slot in obj.material_slots:
        mat = slot.material
        fallback = (0.72, 0.66, 0.58)
        tex_info = None
        if mat and mat.use_nodes and mat.node_tree:
            bsdf = next((n for n in mat.node_tree.nodes if n.type == "BSDF_PRINCIPLED"), None)
            if bsdf and "Base Color" in bsdf.inputs:
                inp = bsdf.inputs["Base Color"]
                fallback = tuple(float(x) for x in inp.default_value[:3])
                if inp.is_linked:
                    src_node = inp.links[0].from_node
                    if src_node.type == "TEX_IMAGE" and src_node.image:
                        img = src_node.image
                        w, h = img.size[0], img.size[1]
                        if w > 0 and h > 0:
                            tex_info = (w, h, list(img.pixels[:]))
            if tex_info is None:
                tex_node = next((n for n in mat.node_tree.nodes if n.type == "TEX_IMAGE" and n.image), None)
                if tex_node:
                    img = tex_node.image
                    w, h = img.size[0], img.size[1]
                    if w > 0 and h > 0:
                        tex_info = (w, h, list(img.pixels[:]))
        samplers.append((fallback, tex_info))
    if not samplers:
        samplers.append(((0.72, 0.66, 0.58), None))
    return samplers


def _sample_tex_uv(tex_info, u: float, v: float):
    w, h, pixels = tex_info
    px = max(0, min(w - 1, int(round((u % 1.0) * (w - 1)))))
    py = max(0, min(h - 1, int(round((v % 1.0) * (h - 1)))))
    off = (py * w + px) * 4
    return (pixels[off], pixels[off + 1], pixels[off + 2])


def voxelize_mesh(obj, voxel_size: float, target_tris: int, max_colors: int = 24):
    """
    Wandelt ein normalisiertes Mesh über Blenders `REMESH(BLOCKS)` + planare Reduktion
    in ein leichtes Voxel-Prop mit quantisierten Vertex-Farben (`Col`) ohne Textur.
    """
    # Quell-Kopie für exaktes BVH-Farbsampling sichern
    src_data = obj.data.copy()
    src_obj = bpy.data.objects.new("_VoxelQuelle", src_data)
    bpy.context.scene.collection.objects.link(src_obj)
    samplers = _read_material_samplers(src_obj)

    bm_src = bmesh.new()
    bm_src.from_mesh(src_data)
    bmesh.ops.triangulate(bm_src, faces=bm_src.faces[:])
    bm_src.faces.ensure_lookup_table()
    uv_layer = bm_src.loops.layers.uv.active
    bvh = BVHTree.FromBMesh(bm_src)

    verts = [v.co for v in src_data.vertices]
    span_x = max(v.x for v in verts) - min(v.x for v in verts)
    span_y = max(v.y for v in verts) - min(v.y for v in verts)
    span_z = max(v.z for v in verts) - min(v.z for v in verts)
    max_extent = max(span_x, span_y, span_z)

    base_depth, remesh_scale = compute_voxel_octree_depth(max_extent, voxel_size)
    chosen_depth = base_depth
    base_mesh_data = obj.data.copy()

    try:
        for depth in range(base_depth, 2, -1):
            chosen_depth = depth
            if obj.data != base_mesh_data:
                old_mesh = obj.data
                obj.data = base_mesh_data.copy()
                bpy.data.meshes.remove(old_mesh)
            else:
                obj.data = base_mesh_data.copy()

            mod = obj.modifiers.new(name="VoxelRemesh", type="REMESH")
            mod.mode = "BLOCKS"
            mod.octree_depth = depth
            mod.scale = remesh_scale
            mod.use_remove_disconnected = True
            mod.use_smooth_shade = False
            bpy.context.view_layer.objects.active = obj
            bpy.ops.object.modifier_apply(modifier=mod.name)

            planar = obj.modifiers.new(name="VoxelPlanar", type="DECIMATE")
            planar.decimate_type = "PLANAR"
            planar.angle_limit = math.radians(5.0)
            bpy.ops.object.modifier_apply(modifier=planar.name)

            if count_triangles(obj) <= target_tris:
                break

        if count_triangles(obj) > target_tris:
            decimate_to(obj, target_tris)

        if obj.data.has_custom_normals:
            bpy.context.view_layer.objects.active = obj
            bpy.ops.mesh.customdata_custom_splitnormals_clear()

        for poly in obj.data.polygons:
            poly.use_smooth = False

        # Farben am nächsten Dreieck der Quelle abgreifen
        raw_face_colors = []
        for poly in obj.data.polygons:
            hit_loc, _hit_norm, face_idx, _dist = bvh.find_nearest(poly.center)
            if face_idx is None:
                raw_face_colors.append((0.72, 0.66, 0.58))
                continue
            src_face = bm_src.faces[face_idx]
            mat_idx = min(src_face.material_index, len(samplers) - 1)
            fallback, tex_info = samplers[mat_idx]
            if tex_info is not None and uv_layer is not None and len(src_face.loops) == 3:
                v0, v1, v2 = (l.vert.co for l in src_face.loops)
                uv0 = Vector((src_face.loops[0][uv_layer].uv.x, src_face.loops[0][uv_layer].uv.y, 0.0))
                uv1 = Vector((src_face.loops[1][uv_layer].uv.x, src_face.loops[1][uv_layer].uv.y, 0.0))
                uv2 = Vector((src_face.loops[2][uv_layer].uv.x, src_face.loops[2][uv_layer].uv.y, 0.0))
                uv_hit = barycentric_transform(hit_loc, v0, v1, v2, uv0, uv1, uv2)
                raw_face_colors.append(_sample_tex_uv(tex_info, uv_hit.x, uv_hit.y))
            else:
                raw_face_colors.append(fallback)

        palette, indices = quantize_rgb_palette(raw_face_colors, max_colors)

        # Vorhandene Farblayer & Materialien ersetzen durch reines Vertex-Color-Material
        for attr in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attr)
        col_attr = obj.data.color_attributes.new(name="Col", type="BYTE_COLOR", domain="CORNER")
        obj.data.color_attributes.active_color = col_attr

        for poly_i, poly in enumerate(obj.data.polygons):
            rgb = palette[indices[poly_i]] if poly_i < len(indices) and palette else (0.72, 0.66, 0.58)
            rgba = (rgb[0], rgb[1], rgb[2], 1.0)
            for loop_i in poly.loop_indices:
                col_attr.data[loop_i].color = rgba

        obj.data.materials.clear()
        vmat = bpy.data.materials.new("VoxelFarben")
        vmat.use_nodes = True
        nt = vmat.node_tree
        nt.nodes.clear()
        out_node = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf_node = nt.nodes.new("ShaderNodeBsdfPrincipled")
        bsdf_node.inputs["Roughness"].default_value = 0.85
        vc_node = nt.nodes.new("ShaderNodeVertexColor")
        vc_node.layer_name = "Col"
        nt.links.new(vc_node.outputs["Color"], bsdf_node.inputs["Base Color"])
        nt.links.new(bsdf_node.outputs["BSDF"], out_node.inputs["Surface"])
        obj.data.materials.append(vmat)
        obj.data.update()

        tris = count_triangles(obj)
        return {
            "tris": tris,
            "groesse": float(voxel_size),
            "octreeTiefe": chosen_depth,
            "farben": len(palette),
        }
    finally:
        bm_src.free()
        bpy.data.objects.remove(src_obj, do_unlink=True)
        if src_data.users == 0:
            bpy.data.meshes.remove(src_data)
        if base_mesh_data.users == 0:
            bpy.data.meshes.remove(base_mesh_data)


def main():
    if not HAS_BLENDER:
        print("✗ `scripts/3d/aufbereiten.py` muss über `blender -b -P scripts/3d/aufbereiten.py -- …` laufen.", file=sys.stderr)
        sys.exit(1)

    args = parse_args()
    clear_scene()
    import_model(os.path.abspath(args.eingabe))
    obj = join_all_meshes()
    raw_tris = count_triangles(obj)

    normalize_pose_and_scale(obj, args.hoehe, args.drehen_z, args.drehen_x, args.drehen_y)
    voxel_meta = None
    if args.voxel > 0.0:
        voxel_meta = voxelize_mesh(obj, args.voxel, args.lod0, args.voxel_palette)
        lod0_tris = voxel_meta["tris"]
    else:
        lod0_tris = decimate_to(obj, args.lod0)
        smooth_shade(obj)
        resize_textures(args.textur)

    collision = compute_collision(obj, args.kollision)

    if args.blend:
        os.makedirs(os.path.dirname(os.path.abspath(args.blend)), exist_ok=True)
        bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(args.blend))

    export_glb(obj, args.ausgabe)

    if args.drehteller:
        render_turntable(obj, args.drehteller, args.hoehe)

    lod1_tris = None
    if args.lod1:
        lod1_tris = decimate_to(obj, args.lod1_ziel)
        if args.voxel <= 0.0:
            smooth_shade(obj)
        export_glb(obj, args.lod1)

    meta = {
        "rohDreiecke": raw_tris,
        "dreiecke": lod0_tris,
        "lod1Dreiecke": lod1_tris,
        "hoeheMeter": args.hoehe,
        "texturPx": 0 if args.voxel > 0.0 else args.textur,
        "kollision": collision,
    }
    if voxel_meta is not None:
        meta["voxel"] = voxel_meta
    if args.meta:
        os.makedirs(os.path.dirname(os.path.abspath(args.meta)), exist_ok=True)
        with open(args.meta, "w", encoding="utf-8") as f:
            json.dump(meta, f, ensure_ascii=False, indent=2)
            f.write("\n")

    print(
        f"✓ Aufbereitet: {raw_tris} → LOD0 {lod0_tris} Dreiecke"
        + (f", Voxel {voxel_meta['groesse']} m ({voxel_meta['farben']} Farben)" if voxel_meta else "")
        + (f", LOD1 {lod1_tris}" if lod1_tris is not None else "")
        + f", Höhe {args.hoehe} m, Kollision {collision['form']}"
    )


if __name__ == "__main__":
    main()
