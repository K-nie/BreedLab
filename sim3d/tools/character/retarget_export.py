# Retarget Quaternius UAL animations (CC0) onto the MPFB game-engine rig and export one glTF with all clips.
import bpy, sys
from mathutils import Matrix, Quaternion, Vector

SRC_BLEND = "/home/user/charwork/r_afro01.blend"
UAL = "/home/user/charwork/ual/Animation Library[Standard]/Godot/AnimationLibrary_Godot_Standard.glb"
OUT = sys.argv[sys.argv.index("--") + 1]
CLIPS = {"idle": "Idle_Loop_Rig", "walk": "Walk_Loop_Rig", "jog": "Jog_Fwd_Loop_Rig", "sprint": "Sprint_Loop_Rig", "interact": "Interact_Rig",
         "pickup": "PickUp_Table_Rig", "kneel": "Fixing_Kneeling_Rig", "drive": "Driving_Loop_Rig", "sit": "Sitting_Idle_Loop_Rig",
         "sit_enter": "Sitting_Enter_Rig", "push": "Push_Loop_Rig", "talk": "Idle_Talking_Loop_Rig", "crouch_idle": "Crouch_Idle_Loop_Rig"}
side = lambda s: {"L": "l", "R": "r"}[s]
MAP = {"DEF-hips": "pelvis", "DEF-spine.001": "spine_01", "DEF-spine.002": "spine_02", "DEF-spine.003": "spine_03", "DEF-neck": "neck_01", "DEF-head": "head"}
for s in "LR":
    t = side(s)
    MAP.update({f"DEF-shoulder.{s}": f"clavicle_{t}", f"DEF-upper_arm.{s}": f"upperarm_{t}", f"DEF-forearm.{s}": f"lowerarm_{t}", f"DEF-hand.{s}": f"hand_{t}",
                f"DEF-thigh.{s}": f"thigh_{t}", f"DEF-shin.{s}": f"calf_{t}", f"DEF-foot.{s}": f"foot_{t}", f"DEF-toe.{s}": f"ball_{t}"})
    for f, g in [("f_index", "index"), ("f_middle", "middle"), ("f_ring", "ring"), ("f_pinky", "pinky"), ("thumb", "thumb")]:
        for k in (1, 2, 3): MAP[f"DEF-{f}.0{k}.{s}"] = f"{g}_0{k}_{t}"

bpy.ops.wm.open_mainfile(filepath=SRC_BLEND)
tgt = next(o for o in bpy.data.objects if o.type == "ARMATURE")
before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=UAL)
imported = [o for o in bpy.data.objects if o not in before]
src = next(o for o in imported if o.type == "ARMATURE")
src_actions = {a.name: a for a in bpy.data.actions}
inv = {v: k for k, v in MAP.items()}

Ws, Wt = src.matrix_world.copy(), tgt.matrix_world.copy()
qWt_inv = Wt.to_quaternion().inverted()
# rest orientations and an alignment that turns each target bone's rest direction onto the source bone's rest direction
def wrest(obj, b): return (obj.matrix_world @ b.matrix_local)
align = {}
for tb in tgt.data.bones:
    sn = inv.get(tb.name)
    if not sn: continue
    sb = src.data.bones[sn]
    ts, ss = wrest(tgt, tb), wrest(src, sb)
    tdir = (ts.to_3x3() @ Vector((0, 1, 0))).normalized(); sdir = (ss.to_3x3() @ Vector((0, 1, 0))).normalized()
    align[tb.name] = (tdir.rotation_difference(sdir), ts.to_quaternion(), ss.to_quaternion())
src_hip_h = wrest(src, src.data.bones["DEF-hips"]).translation.z
tgt_hip_h = wrest(tgt, tgt.data.bones["pelvis"]).translation.z
scale = tgt_hip_h / src_hip_h
print("hip heights", src_hip_h, tgt_hip_h)

order = []
def walk(b):
    order.append(b);
    for c in b.children: walk(c)
for b in tgt.data.bones:
    if b.parent is None: walk(b)

bpy.context.view_layer.objects.active = tgt
tgt.animation_data_create(); src.animation_data_create()
baked = []
for name, an in CLIPS.items():
    act = src_actions.get(an)
    if not act: print("MISSING", an); continue
    src.animation_data.action = act
    f0, f1 = int(act.frame_range[0]), int(act.frame_range[1])
    new = bpy.data.actions.new(name); tgt.animation_data.action = new
    for pb in tgt.pose.bones: pb.rotation_mode = "QUATERNION"
    for f in range(f0, f1 + 1):
        bpy.context.scene.frame_set(f)
        pose = {}
        for b in order:
            pb = tgt.pose.bones[b.name]
            rest_b = b.matrix_local
            parent_pose = pose[b.parent.name] if b.parent else Matrix.Identity(4)
            parent_rest = b.parent.matrix_local if b.parent else Matrix.Identity(4)
            chain = parent_pose @ parent_rest.inverted() @ rest_b
            if b.name in align:
                A, qtr, qsr = align[b.name]
                sp = src.pose.bones[inv[b.name]]
                qsp = (Ws @ sp.matrix).to_quaternion()
                qw = qsp @ qsr.inverted() @ A @ qtr
                q_arm = qWt_inv @ qw
                head = chain.translation.copy()
                if b.name == "pelvis":
                    disp = (Ws @ sp.matrix).translation - wrest(src, src.data.bones[inv[b.name]]).translation
                    disp.x = 0; disp.y = 0  # in place: the game moves the character
                    head = rest_b.translation + (Wt.to_3x3().inverted() @ (disp * scale))
                desired = Matrix.LocRotScale(head, q_arm, Vector((1, 1, 1)))
            else:
                desired = chain
            pose[b.name] = desired
            basis = chain.inverted() @ desired
            loc, rot, _ = basis.decompose()
            pb.rotation_quaternion = rot
            pb.keyframe_insert("rotation_quaternion", frame=f - f0)
            if b.name == "pelvis":
                pb.location = loc; pb.keyframe_insert("location", frame=f - f0)
    new.use_fake_user = True
    tr = tgt.animation_data.nla_tracks.new(); tr.name = name; tr.strips.new(name, 0, new); tr.mute = True
    baked.append((name, f1 - f0 + 1))
    tgt.animation_data.action = None
print("BAKED", baked)
# remove the source library
for o in imported: bpy.data.objects.remove(o, do_unlink=True)
for a in list(bpy.data.actions):
    if a.name not in CLIPS: bpy.data.actions.remove(a)
# bake shape keys (body shape) into the meshes and drop helper modifiers that the exporter can't keep
for o in bpy.data.objects:
    if o.type != "MESH": continue
    bpy.context.view_layer.objects.active = o
    if o.data.shape_keys: o.shape_key_add(name="mix", from_mix=True);
    if o.data.shape_keys:
        for kb in list(o.data.shape_keys.key_blocks)[:-1]: o.shape_key_remove(kb)
        o.shape_key_remove(o.data.shape_keys.key_blocks[0])
    for m in list(o.modifiers):
        if m.type == "MASK":
            bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.ops.object.modifier_apply(modifier=m.name)
for pb in tgt.pose.bones: pb.matrix_basis = Matrix.Identity(4)
# hide skin that sits under the shirt and trousers so it cannot poke through when he moves:
# a body vertex is covered if a ray along its normal meets the cloth within a few centimetres
import bmesh
from mathutils.bvhtree import BVHTree
body = bpy.data.objects["Human"]
covers = [o for o in bpy.data.objects if o.type == "MESH" and ("polo_shirt" in o.name or "wool_pants" in o.name)]
trees = [BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get(), deform=False) for o in covers]
bm = bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table(); bm.normal_update()
gone = [v for v in bm.verts if any(t.ray_cast(v.co - v.normal * 0.002, v.normal, 0.06)[0] is not None for t in trees)]
print("COVERED SKIN VERTS", len(gone), "of", len(bm.verts))
bmesh.ops.delete(bm, geom=gone, context="VERTS"); bm.to_mesh(body.data); bm.free()
# the trouser waistband under the shirt can show through its hem: drop the part the shirt covers
pants = next(o for o in bpy.data.objects if o.type == "MESH" and "wool_pants" in o.name); shirt_tree = trees[[i for i, o in enumerate(covers) if "polo_shirt" in o.name][0]]
bm = bmesh.new(); bm.from_mesh(pants.data); bm.normal_update()
gone = [v for v in bm.verts if shirt_tree.ray_cast(v.co, v.normal, 0.05)[0] is not None and shirt_tree.ray_cast(v.co, -v.normal, 0.3)[0] is None and v.co.z > 0.9]
print("PANTS UNDER SHIRT", len(gone)); bmesh.ops.delete(bm, geom=gone, context="VERTS"); bm.to_mesh(pants.data); bm.free()
bpy.ops.wm.save_as_mainfile(filepath=OUT.replace(".glb", ".blend"))
bpy.ops.object.select_all(action="SELECT")
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_animations=True, export_animation_mode="NLA_TRACKS", export_def_bones=True,
                          export_apply=False, export_image_format="JPEG", export_jpeg_quality=85, export_texcoords=True, export_normals=True,
                          export_skins=True, export_morph=False, export_force_sampling=True, export_optimize_animation_size=True)
print("EXPORTED", OUT)
