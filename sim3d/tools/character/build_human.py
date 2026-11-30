# Build the BreedLab researcher with MPFB (MakeHuman for Blender): an African man in work clothes with a game-engine rig.
import bpy, sys
from bl_ext.user_default.mpfb.services.humanservice import HumanService
from bl_ext.user_default.mpfb.services.targetservice import TargetService

bpy.ops.wm.read_factory_settings(use_empty=True)
U = "/root/.config/blender/4.2/extensions/.user/user_default/mpfb/data/"
info = HumanService._create_default_human_info_dict()
info["phenotype"] = {"gender": 1.0, "age": 0.6, "muscle": 0.62, "weight": 0.55, "proportions": 0.65, "height": 0.58, "cupsize": 0.5, "firmness": 0.5,
                     "race": {"african": 1.0, "asian": 0.0, "caucasian": 0.0}}
info["rig"] = "game_engine"
info["eyes"] = "low-poly/low-poly.mhclo"
info["eyebrows"] = "eyebrow001/eyebrow001.mhclo"
info["eyelashes"] = "eyelashes01/eyelashes01.mhclo"
info["teeth"] = ""
info["hair"] = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "short02/short02.mhclo"
info["skin_mhmat"] = "skins/young_african_male/young_african_male.mhmat"
info["skin_material_type"] = "GAMEENGINE"
info["eyes_material_type"] = "MAKESKIN"
info["clothes"] = ["namuhekam_male_polo_shirt/namuhekam_male_polo_shirt.mhclo", "toigo_wool_pants/toigo_wool_pants.mhclo", "culturalibre_male_boots/culturalibre_male_boots.mhclo", "shoes01/shoes01.mhclo", "bl_work_gloves/bl_work_gloves.mhclo"]
info["alternative_materials"] = {}
settings = HumanService.get_default_deserialization_settings()
settings["subdiv_levels"] = 0
settings["override_skin_model"] = "GAMEENGINE"
basemesh = HumanService.deserialize_from_dict(info, settings)
print("BASEMESH", basemesh.name)
# brown eyes, near-black hair
for o in bpy.data.objects:
    if o.type != "MESH": continue
    for slot in o.material_slots:
        m = slot.material
        if not m or not m.use_nodes: continue
        for n in m.node_tree.nodes:
            if n.type == "TEX_IMAGE" and "low-poly" in o.name and n.image:
                n.image = bpy.data.images.load(U + "eyes/materials/brown_eye.png")
        if "short" in o.name or "afro" in o.name or "hair" in o.name:
            for n in m.node_tree.nodes:
                if n.type == "BSDF_PRINCIPLED": print("HAIRBSDF", [i.name for i in n.inputs if i.is_linked][:5])
            m["hair"] = 1
for o in bpy.data.objects: print("OBJ", o.type, o.name, o.parent.name if o.parent else "-", len(o.data.vertices) if o.type == "MESH" else "", [m.name for m in o.material_slots] if o.type == "MESH" else "")
bpy.ops.wm.save_as_mainfile(filepath="/home/user/charwork/researcher_raw.blend")
