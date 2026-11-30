import bpy, sys, math
from mathutils import Vector
args = sys.argv[sys.argv.index("--") + 1:]
src, out = args[0], args[1]
bpy.ops.wm.open_mainfile(filepath=src)
sc = bpy.context.scene
sc.render.engine = "CYCLES"; sc.cycles.samples = 24; sc.cycles.device = "CPU"; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = 700, 900
for o in list(bpy.data.objects):
    if o.type in ("CAMERA", "LIGHT"): bpy.data.objects.remove(o)
w = bpy.data.worlds.new("w") if not sc.world else sc.world; sc.world = w; w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.75, 0.8, 0.85, 1); w.node_tree.nodes["Background"].inputs[1].default_value = 0.6
sun = bpy.data.lights.new("sun", "SUN"); sun.energy = 3.5; so = bpy.data.objects.new("sun", sun); so.rotation_euler = (math.radians(50), 0, math.radians(30)); sc.collection.objects.link(so)
cam = bpy.data.cameras.new("cam"); cam.lens = 60; co = bpy.data.objects.new("cam", cam); sc.collection.objects.link(co); sc.camera = co
yaw = float(args[2]) if len(args) > 2 else 25
d = 4.2; t = Vector((0, 0, 0.95)); co.location = t + Vector((math.sin(math.radians(yaw)) * d, -math.cos(math.radians(yaw)) * d, 0.25))
dirv = t - co.location; co.rotation_euler = dirv.to_track_quat("-Z", "Y").to_euler()
if len(args) > 3 and args[3] == "face":
    cam.lens = 85; t = Vector((0, 0, 1.62)); co.location = t + Vector((math.sin(math.radians(yaw)) * 1.3, -math.cos(math.radians(yaw)) * 1.3, 0.05)); co.rotation_euler = (t - co.location).to_track_quat("-Z", "Y").to_euler()
sc.render.filepath = out; bpy.ops.render.render(write_still=True)
