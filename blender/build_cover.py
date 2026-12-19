# 游戏封面：桌上一支点着的蜡烛，墙上的影子却是一截烧尽的残烛（还冒着一缕烟）。
# 做法：点着的高蜡烛（candle_a）镜头看得见、但不投影；烧尽的残烛（candle_c）镜头看不见、只投影。
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b -P blender/build_cover.py -- <项目目录> <输出png> [宽 高 采样]
import bpy, bmesh, math, sys, os
from mathutils import Vector

argv = sys.argv[sys.argv.index('--') + 1:]
PROJ, OUT = argv[0], argv[1]
W, H, SPP = (int(argv[2]), int(argv[3]), int(argv[4])) if len(argv) >= 5 else (1920, 1080, 256)
A = os.path.join(PROJ, 'assets')

bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene
sc.render.engine = 'CYCLES'; sc.cycles.device = 'GPU'
try:
    pr = bpy.context.preferences.addons['cycles'].preferences; pr.compute_device_type = 'METAL'; pr.get_devices()
    for d in pr.devices: d.use = True
except Exception as e: print('GPU', e)
sc.cycles.samples = SPP; sc.cycles.use_denoising = True
sc.render.resolution_x, sc.render.resolution_y = W, H
sc.view_settings.view_transform = 'AgX'; sc.view_settings.exposure = 0.45
sc.world = bpy.data.worlds.new('w'); sc.world.use_nodes = True
sc.world.node_tree.nodes['Background'].inputs[0].default_value = (0.02, 0.016, 0.014, 1)
sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.15

def mat(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; return m, m.node_tree.nodes, m.node_tree.links

def node(nt, kind, **kw):
    n = nt.nodes.new(kind)
    for k, v in kw.items(): setattr(n, k, v)
    return n

# ---------------- 墙：旧石灰墙，水渍、霉斑、细裂纹，下半截熏黑
def wall_mat():
    m, N, L = mat('wall'); bs = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 3.0; n1.inputs['Detail'].default_value = 8; L.new(tc.outputs['Object'], n1.inputs['Vector'])
    n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 40.0; n2.inputs['Detail'].default_value = 10; L.new(tc.outputs['Object'], n2.inputs['Vector'])
    r1 = N.new('ShaderNodeValToRGB'); L.new(n1.outputs['Fac'], r1.inputs['Fac'])
    r1.color_ramp.elements[0].position = 0.35; r1.color_ramp.elements[0].color = (0.16, 0.13, 0.10, 1)
    r1.color_ramp.elements[1].position = 0.7; r1.color_ramp.elements[1].color = (0.42, 0.36, 0.28, 1)
    # 竖着往下流的水渍
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (14, 1, 0.8); L.new(tc.outputs['Object'], mp.inputs['Vector'])
    n3 = N.new('ShaderNodeTexNoise'); n3.inputs['Scale'].default_value = 2.0; n3.inputs['Detail'].default_value = 4; L.new(mp.outputs['Vector'], n3.inputs['Vector'])
    r3 = N.new('ShaderNodeValToRGB'); L.new(n3.outputs['Fac'], r3.inputs['Fac'])
    r3.color_ramp.elements[0].position = 0.55; r3.color_ramp.elements[0].color = (1, 1, 1, 1)
    r3.color_ramp.elements[1].position = 0.75; r3.color_ramp.elements[1].color = (0.55, 0.5, 0.45, 1)
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.blend_type = 'MULTIPLY'; mx.inputs['Factor'].default_value = 1.0
    L.new(r1.outputs['Color'], mx.inputs['A']); L.new(r3.outputs['Color'], mx.inputs['B'])
    # 下半截熏黑（离桌面越近越黑）
    sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs['Vector'])
    gz = N.new('ShaderNodeMapRange'); gz.inputs['From Min'].default_value = -0.05; gz.inputs['From Max'].default_value = 0.5
    gz.inputs['To Min'].default_value = 0.55; gz.inputs['To Max'].default_value = 1.0; L.new(sep.outputs['Y'], gz.inputs['Value'])
    mx2 = N.new('ShaderNodeMix'); mx2.data_type = 'RGBA'; mx2.blend_type = 'MULTIPLY'; mx2.inputs['Factor'].default_value = 1.0
    L.new(mx.outputs['Result'], mx2.inputs['A']); L.new(gz.outputs['Result'], mx2.inputs['B'])
    # 细裂纹
    dn = N.new('ShaderNodeTexNoise'); dn.inputs['Scale'].default_value = 4.0; dn.inputs['Detail'].default_value = 6; L.new(tc.outputs['Object'], dn.inputs['Vector'])
    dv = N.new('ShaderNodeMix'); dv.data_type = 'VECTOR'; dv.inputs['Factor'].default_value = 0.12; L.new(tc.outputs['Object'], dv.inputs['A']); L.new(dn.outputs['Color'], dv.inputs['B'])
    vo = N.new('ShaderNodeTexVoronoi'); vo.feature = 'DISTANCE_TO_EDGE'; vo.inputs['Scale'].default_value = 3.5; L.new(dv.outputs['Result'], vo.inputs['Vector'])
    cr = N.new('ShaderNodeMapRange'); cr.inputs['From Min'].default_value = 0.0; cr.inputs['From Max'].default_value = 0.006
    cr.inputs['To Min'].default_value = 0.45; cr.inputs['To Max'].default_value = 1.0; L.new(vo.outputs['Distance'], cr.inputs['Value'])
    cn = N.new('ShaderNodeTexNoise'); cn.inputs['Scale'].default_value = 5.0; L.new(tc.outputs['Object'], cn.inputs['Vector'])
    cm = N.new('ShaderNodeMapRange'); cm.inputs['From Min'].default_value = 0.58; cm.inputs['From Max'].default_value = 0.62; L.new(cn.outputs['Fac'], cm.inputs['Value'])
    crk = N.new('ShaderNodeMix'); crk.data_type = 'FLOAT'; L.new(cm.outputs['Result'], crk.inputs['Factor']); crk.inputs['A'].default_value = 1.0; L.new(cr.outputs['Result'], crk.inputs['B'])
    mx3 = N.new('ShaderNodeMix'); mx3.data_type = 'RGBA'; mx3.blend_type = 'MULTIPLY'; mx3.inputs['Factor'].default_value = 1.0
    L.new(mx2.outputs['Result'], mx3.inputs['A']); L.new(crk.outputs['Result'], mx3.inputs['B'])
    L.new(mx3.outputs['Result'], bs.inputs['Base Color']); bs.inputs['Roughness'].default_value = 0.95
    bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = 0.25; bp.inputs['Distance'].default_value = 0.002
    L.new(n2.outputs['Fac'], bp.inputs['Height']); L.new(bp.outputs['Normal'], bs.inputs['Normal'])
    return m

# ---------------- 桌面：老供桌的漆面，磨花了，木纹透出来
def table_mat():
    m, N, L = mat('table'); bs = N['Principled BSDF']
    tc = N.new('ShaderNodeTexCoord')
    mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 9, 1); L.new(tc.outputs['Object'], mp.inputs['Vector'])
    wv = N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 3.0; wv.inputs['Distortion'].default_value = 6; wv.inputs['Detail'].default_value = 6
    L.new(mp.outputs['Vector'], wv.inputs['Vector'])
    r = N.new('ShaderNodeValToRGB'); L.new(wv.outputs['Fac'], r.inputs['Fac'])
    r.color_ramp.elements[0].color = (0.05, 0.018, 0.012, 1); r.color_ramp.elements[1].color = (0.16, 0.055, 0.03, 1)
    L.new(r.outputs['Color'], bs.inputs['Base Color'])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 30; L.new(tc.outputs['Object'], nz.inputs['Vector'])
    rr = N.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.25; rr.inputs['To Max'].default_value = 0.6; L.new(nz.outputs['Fac'], rr.inputs['Value'])
    L.new(rr.outputs['Result'], bs.inputs['Roughness'])
    return m

def plane(name, size, loc, rot, m):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc, rotation=rot); o = bpy.context.active_object; o.name = name
    o.scale = size; bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m); return o

WALLY = 0.5
wall = plane('wall', (3, 2, 1), (0, WALLY, 0.9), (math.pi / 2, 0, 0), wall_mat())
table = plane('table', (3, 1.6, 1), (0, -0.25, 0), (0, 0, 0), table_mat())

def imp(name, loc, rot_z=0.0):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(A, name + '.glb'))
    obs = [o for o in bpy.data.objects if o not in before]
    root = bpy.data.objects.new(name + '_root', None); sc.collection.objects.link(root)
    for o in obs:
        if o.parent is None: o.parent = root
    root.location = loc; root.rotation_euler = (0, 0, rot_z); bpy.context.view_layer.update()
    return root, obs

stick, stick_obs = imp('candlestick', (0, 0, 0))
lit, lit_obs = imp('candle_a', (0, 0, 0.35), 0.8)            # 点着的（看得见，不投影）
dead_obs = []                                                  # 影子里不留蜡烛
for o in dead_obs:
    o.visible_camera = False; o.visible_glossy = False; o.visible_diffuse = False; o.visible_transmission = False
tip = next(o for o in lit_obs if o.name.startswith('flame_tip')).matrix_world.translation.copy()
dtip = Vector((0.0, 0.0, 0.352))                                # 烛台口（空的）
print('火苗', tuple(round(v, 3) for v in tip))

# ---------------- 火苗：一滴倒挂的泪形，底下发蓝，中间白黄，外焰橙
def flame(base):
    bm = bmesh.new(); seg = 32; Hh = 0.034; rings = []
    prof = [(0.0, 0.0), (0.0035, 0.002), (0.0062, 0.006), (0.0072, 0.011), (0.0068, 0.016), (0.0056, 0.021), (0.0038, 0.026), (0.0018, 0.031), (0.0, Hh)]
    for (r, z) in prof:
        if r == 0: rings.append([bm.verts.new((0, 0, z))]); continue
        rings.append([bm.verts.new((r * math.cos(2 * math.pi * i / seg), r * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for k in range(len(rings) - 1):
        a, b = rings[k], rings[k + 1]
        for i in range(seg):
            j = (i + 1) % seg
            if len(a) == 1: bm.faces.new((a[0], b[i], b[j]))
            elif len(b) == 1: bm.faces.new((a[i], b[0], a[j]))
            else: bm.faces.new((a[i], b[i], b[j], a[j]))
    me = bpy.data.meshes.new('flame'); bm.to_mesh(me); o = bpy.data.objects.new('flame', me); sc.collection.objects.link(o)
    for p in me.polygons: p.use_smooth = True
    o.location = base + Vector((0, 0, -0.006)); o.rotation_euler = (0.05, -0.04, 0)
    m, N, L = mat('flame'); N.remove(N['Principled BSDF'])
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Object'], sep.inputs['Vector'])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = 0.0; mr.inputs['From Max'].default_value = Hh; L.new(sep.outputs['Z'], mr.inputs['Value'])
    rp = N.new('ShaderNodeValToRGB'); L.new(mr.outputs['Result'], rp.inputs['Fac']); E = rp.color_ramp.elements
    E[0].position = 0.0; E[0].color = (0.05, 0.08, 0.5, 1); E[1].position = 0.22; E[1].color = (1.0, 0.75, 0.38, 1)
    e = E.new(0.55); e.color = (1.0, 0.62, 0.22, 1); e = E.new(1.0); e.color = (0.9, 0.25, 0.04, 1)
    st = N.new('ShaderNodeValToRGB'); L.new(mr.outputs['Result'], st.inputs['Fac']); S = st.color_ramp.elements
    S[0].position = 0.0; S[0].color = (2, 2, 2, 1); S[1].position = 0.3; S[1].color = (60, 60, 60, 1); s = S.new(1.0); s.color = (14, 14, 14, 1)
    em = N.new('ShaderNodeEmission'); L.new(rp.outputs['Color'], em.inputs['Color'])
    sx = N.new('ShaderNodeSeparateColor'); L.new(st.outputs['Color'], sx.inputs['Color']); L.new(sx.outputs['Red'], em.inputs['Strength'])
    # 火苗边缘半透明（侧面看薄的地方淡）
    lw = N.new('ShaderNodeLayerWeight'); lw.inputs['Blend'].default_value = 0.35
    tr = N.new('ShaderNodeBsdfTransparent'); mx = N.new('ShaderNodeMixShader')
    L.new(lw.outputs['Facing'], mx.inputs['Fac']); L.new(em.outputs['Emission'], mx.inputs[1]); L.new(tr.outputs['BSDF'], mx.inputs[2])
    L.new(mx.outputs['Shader'], N['Material Output'].inputs['Surface'])
    o.data.materials.append(m); o.visible_shadow = False
    return o

fl = flame(tip)

# 火苗的光：照蜡烛本身、烛台、桌面；墙上只给一点点（不然会把墙上的影子冲淡）
def light(name, kind, loc, energy, color, size):
    d = bpy.data.lights.new(name, kind); d.energy = energy; d.color = color
    if kind in ('POINT', 'SPOT'): d.shadow_soft_size = size
    o = bpy.data.objects.new(name, d); o.location = loc; sc.collection.objects.link(o); return o

fl_main = light('flame_main', 'POINT', tip + Vector((0, 0, 0.012)), 2.6, (1.0, 0.58, 0.26), 0.006)
fl_wall = light('flame_wall', 'POINT', tip + Vector((0, 0, 0.012)), 0.7, (1.0, 0.5, 0.22), 0.006)
recv = bpy.data.collections.new('flame_recv')
for o in [table] + stick_obs + lit_obs: recv.objects.link(o)
fl_main.light_linking.receiver_collection = recv
recv2 = bpy.data.collections.new('flame_wall_recv'); recv2.objects.link(wall)
fl_wall.light_linking.receiver_collection = recv2
nob = bpy.data.collections.new('nothing_blocks'); fl_wall.light_linking.blocker_collection = nob

# 投影的光：左前方低处，像地上放着一盏灯（画面外）
KEY = Vector((-0.42, -0.62, 0.16))
key_a = light('key_obj', 'POINT', KEY, 2.4, (1.0, 0.78, 0.55), 0.012)    # 照蜡烛、烛台（只有烛台挡光）
key_b = light('key_wall', 'POINT', KEY, 6.5, (1.0, 0.78, 0.55), 0.012)   # 照墙和桌面（残烛、烛台、烟挡光）
ra = bpy.data.collections.new('key_a_recv'); [ra.objects.link(o) for o in lit_obs + stick_obs]
ba = bpy.data.collections.new('key_a_block'); [ba.objects.link(o) for o in stick_obs]
key_a.light_linking.receiver_collection = ra; key_a.light_linking.blocker_collection = ba
rb = bpy.data.collections.new('key_b_recv'); [rb.objects.link(o) for o in (wall, table)]
key_b.light_linking.receiver_collection = rb

# 残烛影子上的一缕烟（看不见，只投一道淡影）
bpy.ops.curve.primitive_bezier_curve_add(location=(0, 0, 0)); cv = bpy.context.active_object
sp = cv.data.splines[0]; sp.bezier_points.add(2); P = sp.bezier_points
pts = [(0, 0, 0.0), (0.012, -0.004, 0.06), (-0.014, 0.0, 0.12), (0.01, 0.006, 0.18)]
for i, p in enumerate(P):
    x, y, z = pts[i]; p.co = dtip + Vector((x, y, z)); p.handle_left_type = p.handle_right_type = 'AUTO'
cv.data.bevel_depth = 0.0036; cv.data.bevel_resolution = 3
tp = cv.data.splines[0]
for i, p in enumerate(P): p.radius = (0.7, 1.2, 1.9, 2.6)[i]
sm, N, L = mat('smoke'); N.remove(N['Principled BSDF'])
tr = N.new('ShaderNodeBsdfTransparent'); tr.inputs['Color'].default_value = (0.4, 0.4, 0.4, 1)
L.new(tr.outputs['BSDF'], N['Material Output'].inputs['Surface']); cv.data.materials.append(sm)
cv.visible_camera = False; cv.visible_glossy = False; cv.visible_diffuse = False
bb = bpy.data.collections.new('key_b_block'); [bb.objects.link(o) for o in stick_obs + dead_obs + [cv]]
key_b.light_linking.blocker_collection = bb

# ---------------- 镜头
cd = bpy.data.cameras.new('cam'); cd.lens = 44; cd.dof.use_dof = True; cd.dof.aperture_fstop = 4.0
cam = bpy.data.objects.new('cam', cd); sc.collection.objects.link(cam); sc.camera = cam
cam.location = (0.16, -1.8, 0.55); look = Vector((0.34, WALLY, 0.5))
cam.rotation_euler = (look - cam.location).to_track_quat('-Z', 'Y').to_euler()
cd.dof.focus_distance = (Vector((0, 0, 0.5)) - cam.location).length

sc.render.filepath = OUT; sc.render.image_settings.file_format = 'PNG'
bpy.ops.render.render(write_still=True)
print('封面', OUT)
