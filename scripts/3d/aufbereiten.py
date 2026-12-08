#!/usr/bin/env python3
"""
Headless Blender-Aufbereitung für 3D-Spielfiguren (P3, #1457).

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
    [--drehen-z 0]

Schritte:
  1. Rohmodell (GLB/glTF) laden, alle Meshes vereinen, Transformationen anwenden.
  2. Optional um Z drehen, Fußpunkt exakt auf Z=0 (glTF Y=0) und X/Y zentrieren,
     auf Zielhöhe in Metern skalieren.
  3. Geometrie für LOD0 (<= 3000 Dreiecke) und optional LOD1 (<= 800 Dreiecke)
     reduzieren, Normalen glätten.
  4. Texturen auf höchstens --textur px (Standard 512) verkleinern und einpacken.
  5. Kollisionsform berechnen (Zylinder, Kapsel oder konvexe Hülle <= 64 Punkte)
     und als JSON-Sidecar schreiben.
  6. Optional .blend sichern (fürs private Original-Archiv) und 8-Ansichten-Drehteller
     rendern (4x2 Kontaktbogen).
"""

import argparse
import json
import math
import os
import subprocess
import sys
import tempfile

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1 :]
    else:
        argv = []
    p = argparse.ArgumentParser(description="3D-Spielfigur in Blender aufbereiten")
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
    p.add_argument("--drehen-x", type=float, default=0.0, help="Drehung um X-Achse in Grad")
    p.add_argument("--drehen-y", type=float, default=0.0, help="Drehung um Y-Achse in Grad")
    p.add_argument("--drehen-z", type=float, default=0.0, help="Drehung um Z-Achse in Grad")
    return p.parse_args(argv)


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


def main():
    args = parse_args()
    clear_scene()
    import_model(os.path.abspath(args.eingabe))
    obj = join_all_meshes()
    raw_tris = count_triangles(obj)

    normalize_pose_and_scale(obj, args.hoehe, args.drehen_z, args.drehen_x, args.drehen_y)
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
        smooth_shade(obj)
        export_glb(obj, args.lod1)

    meta = {
        "rohDreiecke": raw_tris,
        "dreiecke": lod0_tris,
        "lod1Dreiecke": lod1_tris,
        "hoeheMeter": args.hoehe,
        "texturPx": args.textur,
        "kollision": collision,
    }
    if args.meta:
        os.makedirs(os.path.dirname(os.path.abspath(args.meta)), exist_ok=True)
        with open(args.meta, "w", encoding="utf-8") as f:
            json.dump(meta, f, ensure_ascii=False, indent=2)
            f.write("\n")

    print(
        f"✓ Aufbereitet: {raw_tris} → LOD0 {lod0_tris} Dreiecke"
        + (f", LOD1 {lod1_tris}" if lod1_tris is not None else "")
        + f", Höhe {args.hoehe} m, Kollision {collision['form']}"
    )


if __name__ == "__main__":
    main()
