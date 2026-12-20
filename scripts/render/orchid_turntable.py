"""Cycles studio turntable for the PlantOrchid001 hero.

Run (use the real binary path; the ~/.local/bin symlink loses Blender's resources):
  /Applications/Blender.app/Contents/MacOS/Blender -b PlantOrchid001_Blender_Cycles.blend \
    --python scripts/render/orchid_turntable.py -- --frame 1 --out DIR [options]

Options: --frames N (default 192)  --res WxH (1200x1500)  --samples S (max, 256)
         --threshold T (adaptive noise threshold, 0.02)  --frame K (single frame)
         --all (render --first..--last, default 1..N; resumable)  --preview (300x375, low samples)
Output: 16-bit RGBA PNG (transparent background; composite over #0f1a14 when encoding).
The plant+pot are rotated by one empty, exactly 2*pi over N frames (frame N+1 == frame 1).
"""
import sys, math, os
import bpy
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
def opt(name, default=None, flag=False):
    if name in argv:
        return True if flag else argv[argv.index(name) + 1]
    return False if flag else default

N = int(opt("--frames", 168))
res = opt("--res", "1200x1500")
samples = int(opt("--samples", 256))
threshold = float(opt("--threshold", 0.02))
out = opt("--out")
single = opt("--frame")
do_all = opt("--all", flag=True)
preview = opt("--preview", flag=True)
if preview:
    res = "300x375"; samples = min(samples, 48)
W, H = (int(v) for v in res.split("x"))
assert out, "--out required"
os.makedirs(out, exist_ok=True)

sc = bpy.context.scene
root = bpy.data.objects["PlantOrchid001_Empty"]
meshes = [o for o in bpy.data.objects if o.type == "MESH"]

# bounding box of the plant + pot in world space
pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
height = mx.z - mn.z
center = (mn + mx) / 2
print("BBOX", tuple(mn), tuple(mx), "height", height)

# ---- render settings
r = sc.render
r.engine = "CYCLES"
r.resolution_x, r.resolution_y, r.resolution_percentage = W, H, 100
r.film_transparent = True
r.use_persistent_data = True
r.use_motion_blur = True
r.motion_blur_shutter = 0.5
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGBA"
r.image_settings.color_depth = "16"
r.use_overwrite = False
r.use_placeholder = True
r.filepath = os.path.join(out, "orchid_")
r.use_file_extension = True
r.threads_mode = "FIXED"; r.threads = 10
sc.view_settings.view_transform = "AgX"
sc.view_settings.look = opt("--look", "AgX - Punchy")
sc.view_settings.exposure = float(opt("--exposure", -0.2))
sc.frame_start, sc.frame_end = int(opt("--first", 1)), int(opt("--last", N))
sc.render.fps = 16

cy = sc.cycles
cy.device = "CPU"
cy.samples = samples
cy.use_adaptive_sampling = True
cy.adaptive_threshold = threshold
cy.adaptive_min_samples = 32
cy.use_denoising = True
cy.denoiser = "OPENIMAGEDENOISE"
cy.use_animated_seed = False
cy.seed = 7
cy.max_bounces = 8
cy.glossy_bounces = 4
cy.transmission_bounces = 6
cy.sample_clamp_indirect = 8
cy.film_exposure = 1.0
cy.use_light_tree = True

# ---- world: very dim neutral studio so reflections are not pitch black
w = sc.world or bpy.data.worlds.new("World")
sc.world = w
w.use_nodes = True
bg = w.node_tree.nodes["Background"]
bg.inputs["Color"].default_value = (0.05, 0.06, 0.055, 1)
bg.inputs["Strength"].default_value = float(opt("--world", 0.15))


# ---- materials: both objects share one atlas material; split the pot off and tune
base_mat = bpy.data.materials["PlantOrchid001_4K"]

def pr(m):
    return next(n for n in m.node_tree.nodes if n.type == "BSDF_PRINCIPLED")

# pot: glazed warm-white ceramic
pot_mat = base_mat.copy(); pot_mat.name = "Pot_Glaze"
bpy.data.objects["PlantOrchidVase001"].material_slots[0].material = pot_mat
pb = pr(pot_mat)
pnt = pot_mat.node_tree
pgrp = next(n for n in pnt.nodes if n.type == "GROUP" and n.node_tree.name == "PlantOrchid001_4K")
def plink(x, y): pnt.nodes and pnt.links.new(x, y)
# the vase mesh also holds the soil/moss: only the bright (white glaze) texels get the glaze
psep = pnt.nodes.new("ShaderNodeRGBToBW"); plink(pgrp.outputs["Base Color"], psep.inputs[0])
psub = pnt.nodes.new("ShaderNodeMath"); psub.operation = "SUBTRACT"; plink(psep.outputs[0], psub.inputs[0]); psub.inputs[1].default_value = 0.55
pmask = pnt.nodes.new("ShaderNodeMath"); pmask.operation = "MULTIPLY"; pmask.use_clamp = True
plink(psub.outputs[0], pmask.inputs[0]); pmask.inputs[1].default_value = 8.0
orig_pc = pb.inputs["Base Color"].links[0].from_socket
cmix = pnt.nodes.new("ShaderNodeMix"); cmix.data_type = "RGBA"
plink(pmask.outputs[0], cmix.inputs[0]); plink(orig_pc, cmix.inputs[6]); cmix.inputs[7].default_value = (0.72, 0.70, 0.66, 1)
plink(cmix.outputs[2], pb.inputs["Base Color"])
rmx = pnt.nodes.new("ShaderNodeMix"); rmx.data_type = "FLOAT"
plink(pmask.outputs[0], rmx.inputs[0]); plink(pgrp.outputs["Roughness"], rmx.inputs[2]); rmx.inputs[3].default_value = 0.30
plink(rmx.outputs[0], pb.inputs["Roughness"])
plink(pmask.outputs[0], pb.inputs["Coat Weight"])
pb.inputs["Coat Roughness"].default_value = 0.03

# plant: waxy leaves, translucent more saturated petals (masks from the base colour)
nt = base_mat.node_tree
pb = pr(base_mat)
grp = next(n for n in nt.nodes if n.type == "GROUP" and n.node_tree.name == "PlantOrchid001_4K")
mixc = next(n for n in nt.nodes if n.type == "MIX" and n.name == "Mix")
def link(a, b): nt.links.new(a, b)
sep = nt.nodes.new("ShaderNodeSeparateColor"); link(grp.outputs["Base Color"], sep.inputs[0])
def mth(op, a=None, b=None, clamp=False):
    n = nt.nodes.new("ShaderNodeMath"); n.operation = op; n.use_clamp = clamp
    return n
leaf_d = mth("SUBTRACT"); link(sep.outputs["Green"], leaf_d.inputs[0]); link(sep.outputs["Red"], leaf_d.inputs[1])
leaf = mth("MULTIPLY", clamp=True); link(leaf_d.outputs[0], leaf.inputs[0]); leaf.inputs[1].default_value = 8.0
pet_d = mth("SUBTRACT"); link(sep.outputs["Red"], pet_d.inputs[0]); link(sep.outputs["Green"], pet_d.inputs[1])
pet = mth("MULTIPLY", clamp=True); link(pet_d.outputs[0], pet.inputs[0]); pet.inputs[1].default_value = 10.0
rmix = nt.nodes.new("ShaderNodeMix"); rmix.data_type = "FLOAT"
link(leaf.outputs[0], rmix.inputs[0]); link(grp.outputs["Roughness"], rmix.inputs[2]); rmix.inputs[3].default_value = 0.27
if not opt("--norough", flag=True): link(rmix.outputs[0], pb.inputs["Roughness"])
coat = mth("MULTIPLY"); link(leaf.outputs[0], coat.inputs[0]); coat.inputs[1].default_value = 0.3
if not opt("--nocoat", flag=True): link(coat.outputs[0], pb.inputs["Coat Weight"])
sss = mth("MULTIPLY_ADD"); link(pet.outputs[0], sss.inputs[0]); sss.inputs[1].default_value = 0.015; sss.inputs[2].default_value = 0.02
if opt("--petalsss", flag=True): link(sss.outputs[0], pb.inputs["Subsurface Scale"])
hs = nt.nodes.new("ShaderNodeHueSaturation"); hs.inputs["Saturation"].default_value = float(opt("--sat", 1.25))
orig_col = pb.inputs["Base Color"].links[0].from_socket
link(orig_col, hs.inputs["Color"])
# petals: original colour/SSS, only pulled down in value (the extra strip/overhead lights otherwise wash them out)
pv = mth("MULTIPLY_ADD"); link(pet.outputs[0], pv.inputs[0]); pv.inputs[1].default_value = -float(opt("--petaldark", 0.7)); pv.inputs[2].default_value = 1.0
link(pv.outputs[0], hs.inputs["Value"])
link(hs.outputs[0], pb.inputs["Base Color"])

# ---- turntable: one exact turn on the root empty (parents plant + pot)
root.rotation_mode = "XYZ"
root.rotation_euler = (root.rotation_euler.x, root.rotation_euler.y, 0.0)
root.keyframe_insert("rotation_euler", index=2, frame=1)
root.rotation_euler[2] = 2 * math.pi
root.keyframe_insert("rotation_euler", index=2, frame=N + 1)
for fc in root.animation_data.action.fcurves:
    for kp in fc.keyframe_points:
        kp.interpolation = "LINEAR"
    fc.extrapolation = "LINEAR"

# ---- shadow-catcher floor (static; rotationally symmetric)
bpy.ops.mesh.primitive_plane_add(size=6, location=(center.x, center.y, mn.z))
floor = bpy.context.active_object
floor.name = "Floor"
floor.is_shadow_catcher = True

# ---- lights (relative to plant size)
def area(name, loc, size, watts, color=(1, 1, 1), shape="RECTANGLE", sy=None):
    d = bpy.data.lights.new(name, "AREA")
    d.shape = shape; d.size = size
    if sy: d.size_y = sy
    d.energy = watts; d.color = color
    o = bpy.data.objects.new(name, d)
    sc.collection.objects.link(o)
    o.location = loc
    aim = center + Vector((0, 0, height * 0.1))
    o.rotation_euler = (aim - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    return o

KEY = float(opt("--key", 28))
area("Key", (center.x - 0.8, center.y - 0.9, center.z + 0.45), 0.9, KEY, (1.0, 0.96, 0.9))
area("Fill", (center.x + 1.0, center.y - 0.7, center.z + 0.05), 1.2, float(opt("--fill", KEY / 4)), (0.9, 0.95, 1.0))
# vertical strip softbox camera-left: crisp glaze highlight, leaf sheen
area("StripL", (center.x - 1.0, center.y - 0.55, center.z - 0.02), 0.3, float(opt("--strip", 55)), (1, 0.98, 0.95), "RECTANGLE", 1.5)
# thin strip right edge of the pot
area("StripR", (center.x + 0.9, center.y - 0.15, center.z - 0.05), 0.15, float(opt("--strip2", 50)), (1, 1, 1), "RECTANGLE", 1.2)
# rim behind/above the flowers (petal translucency)
area("Rim", (center.x + 0.35, center.y + 0.9, mx.z + 0.15), 0.5, float(opt("--rim", 40)), (1.0, 0.97, 0.92), "RECTANGLE", 0.8)
area("RimLeft", (center.x - 0.9, center.y + 0.7, center.z + 0.3), 0.4, float(opt("--rim2", 14)), (1.0, 0.95, 0.9), "RECTANGLE", 0.9)
# overhead soft light: real contact shadow on the catcher
ov = area("Overhead", (center.x, center.y, mx.z + 0.8), 0.45, float(opt("--over", 45)))
ov.rotation_euler = (0, 0, 0)

# ---- camera: ~85 mm, slight high angle, plant ~80% of frame height
cam_d = bpy.data.cameras.new("Cam")
cam_d.lens = 85
cam_d.sensor_fit = "HORIZONTAL"; cam_d.sensor_width = 36
cam_d.clip_start, cam_d.clip_end = 0.1, 20
cam = bpy.data.objects.new("Cam", cam_d)
sc.collection.objects.link(cam)
sc.camera = cam
vis_h = height / 0.80
dist = vis_h * 85 / (36 * H / W)
elev = math.radians(float(opt("--elev", 7)))
target = Vector((center.x, center.y, center.z + height * float(opt("--aimz", 0.0))))
cam.location = target + Vector((0, -dist * math.cos(elev), dist * math.sin(elev)))
cam.rotation_euler = (target - cam.location).to_track_quat("-Z", "Y").to_euler()
# focus on mid-plant, soft falloff
cam_d.dof.use_dof = True
cam_d.dof.focus_distance = dist
cam_d.dof.aperture_fstop = float(opt("--fstop", 5.6))

if single:
    k = int(single)
    sc.frame_set(k)
    r.filepath = os.path.join(out, "orchid_%04d.png" % k)
    r.use_overwrite = True
    bpy.ops.render.render(write_still=True)
elif do_all:
    bpy.ops.render.render(animation=True)
