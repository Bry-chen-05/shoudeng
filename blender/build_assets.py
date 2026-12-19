# 在 Blender 里用脚本建模，烘焙环境光遮蔽（AO）到顶点颜色，导出 glTF。
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b -P blender/build_assets.py -- <输出目录>
# 每个资产一个 .glb；游戏里按材质名换成自己的贴图材质，只用顶点颜色里的 AO 叠暗部。
import bpy, bmesh, math, sys, os
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp'
os.makedirs(OUT, exist_ok=True)

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.samples = 96
    if os.environ.get('BAKE_CPU'):
        sc.cycles.device = 'CPU'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 6
    else:
      try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices: d.use = True
        sc.cycles.device = 'GPU'
      except Exception as e:
        print('GPU not available, CPU baking', e)
    # 一个均匀的“天空”，让 AO 有光可遮
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.0

def mat(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    return m

def link(obj, name):
    obj.data.materials.append(mat(name))

def new_obj(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob

def lathe(name, prof, seg=40):
    """prof: [(r, y), ...] 从下到上；绕 y 轴旋转（导出 glTF 时 Blender 的 z 会变成 y）。"""
    bm = bmesh.new()
    rings = []
    for (r, y) in prof:
        ring = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), y)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg
            bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    # 封底封顶
    if prof[0][0] > 0: bm.faces.new(list(reversed(rings[0])))
    if prof[-1][0] > 0: bm.faces.new(rings[-1])
    bm.normal_update()
    ob = new_obj(name, bm)
    for p in ob.data.polygons: p.use_smooth = True
    return ob

def rbox(name, sx, sy, sz, loc=(0, 0, 0), bevel=0.02, segs=3):
    """圆角长方体：Blender 坐标 x 宽, y 深, z 高。"""
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    ob = bpy.context.active_object; ob.name = name
    ob.scale = (sx, sy, sz); bpy.ops.object.transform_apply(scale=True)
    m = ob.modifiers.new('bev', 'BEVEL'); m.width = bevel; m.segments = segs; m.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier='bev')
    bpy.ops.object.shade_smooth_by_angle() if hasattr(bpy.ops.object, 'shade_smooth_by_angle') else bpy.ops.object.shade_smooth()
    return ob

def extrude_profile(name, pts2d, depth, loc=(0, 0, 0), axis='y', bevel=0.006):
    """把一个 2D 轮廓（x, z）沿 y 挤出 depth，做雀替、马蹄足之类的曲线构件。"""
    bm = bmesh.new()
    front = [bm.verts.new((x, -depth / 2, z)) for (x, z) in pts2d]
    back = [bm.verts.new((x, depth / 2, z)) for (x, z) in pts2d]
    bm.faces.new(front); bm.faces.new(list(reversed(back)))
    n = len(pts2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((front[i], back[i], back[j], front[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = new_obj(name, bm); ob.location = loc
    bpy.context.view_layer.objects.active = ob; ob.select_set(True)
    m = ob.modifiers.new('bev', 'BEVEL'); m.width = bevel; m.segments = 2; m.limit_method = 'ANGLE'
    bpy.ops.object.modifier_apply(modifier='bev'); ob.select_set(False)
    return ob

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); ob = bpy.context.active_object; ob.name = name
    fix_normals(ob)
    return ob

def fix_normals(ob):
    """统一法线朝外（雀替这种挤出的轮廓，面可能朝里，烘出来是黑的）。"""
    bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode="OBJECT")

def subdivide_for_ao(ob, cuts=2):
    """AO 烘在顶点上，网格要够密。"""
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.subdivide(number_cuts=cuts); bpy.ops.object.mode_set(mode='OBJECT')

def bake_ao(objs, ground=True):
    """把所有物体放一起烘 AO 到顶点颜色（物体之间、物体和地面之间的遮挡都会算进去）。"""
    for ob in objs:  # 展 UV，让游戏里的木纹、朱漆贴图能贴上去
        bpy.ops.object.select_all(action="DESELECT"); ob.select_set(True); bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode="EDIT"); bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=0.01, scale_to_bounds=False); bpy.ops.object.mode_set(mode="OBJECT")
    tmp = []
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=20, location=(0, 0, 0)); tmp.append(bpy.context.active_object)
    for ob in objs:
        if not ob.data.color_attributes.get('AO'):
            ob.data.color_attributes.new('AO', 'BYTE_COLOR', 'POINT')
        ob.data.color_attributes.active_color = ob.data.color_attributes['AO']
    bpy.ops.object.select_all(action='DESELECT')
    for ob in objs: ob.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    sc = bpy.context.scene
    sc.render.bake.target = 'VERTEX_COLORS'
    sc.world.light_settings.distance = 0.6
    bpy.ops.object.bake(type='AO', target='VERTEX_COLORS')
    for ob in objs:
        a = ob.data.color_attributes['AO'].data; v = [d.color[0] for d in a]
        print('AO', ob.name, 'avg %.3f min %.3f' % (sum(v) / len(v), min(v)))
    for t in tmp: bpy.data.objects.remove(t, do_unlink=True)

def export(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    path = os.path.join(OUT, name + '.glb')
    bpy.ops.export_scene.gltf(filepath=path, use_selection=True, export_format='GLB', export_yup=True,
                              export_vertex_color='ACTIVE', export_all_vertex_colors=False, export_apply=True)
    print('exported', path)

# ============================================================
# 1. 柱子：鼓形柱础（石）+ 有收分的柱身（朱漆）+ 顶上一圈
# ============================================================
def column():
    reset()
    base = lathe('col_base', [(0.0, 0.0), (0.30, 0.0), (0.31, 0.03), (0.30, 0.05), (0.27, 0.06), (0.29, 0.10), (0.30, 0.14), (0.29, 0.18), (0.25, 0.21), (0.215, 0.23), (0.0, 0.23)], 48)
    link(base, 'stone_base')
    shaft = lathe('col_shaft', [(0.0, 0.23), (0.19, 0.23), (0.185, 0.26), (0.18, 0.4), (0.172, 2.6), (0.165, 4.05), (0.18, 4.08), (0.19, 4.12), (0.0, 4.12)], 40)
    link(shaft, 'lacquer')
    for o in (base, shaft): subdivide_for_ao(o, 1)
    bake_ao([base, shaft])
    export('column', [base, shaft])

# ============================================================
# 2. 门框：倒角的门框料 + 上角的雀替（卷草曲线）+ 圆润的门槛
#    尺寸按侧门：洞口宽 1.2、高 2.4，墙厚 0.3
# ============================================================
def door_frame():
    reset()
    W, Hh, D = 1.2, 2.4, 0.34
    parts = []
    parts.append(rbox('jambL', 0.1, D, Hh + 0.1, (-W / 2 - 0.05, 0, (Hh + 0.1) / 2), 0.025, 4))
    parts.append(rbox('jambR', 0.1, D, Hh + 0.1, (W / 2 + 0.05, 0, (Hh + 0.1) / 2), 0.025, 4))
    parts.append(rbox('lintel', W + 0.36, D + 0.02, 0.14, (0, 0, Hh + 0.07), 0.03, 4))
    parts.append(rbox('sill', W + 0.2, D + 0.04, 0.16, (0, 0, 0.08), 0.04, 5))
    # 雀替：从门框上角伸出来的卷草形托木（前后两面各一对）
    curve = []
    for i in range(0, 31):
        t = i / 30
        x = 0.38 * (1 - t) - 0.07 * math.sin(math.pi * t) + 0.012 * math.sin(3 * math.pi * t)
        z = -0.32 * t + 0.07 * math.sin(math.pi * t) + 0.012 * math.sin(3 * math.pi * t)
        curve.append((x, z))
    prof = [(0.0, 0.0)] + curve
    for s in (-1, 1):
        pts = [(x, z) for (x, z) in prof] if s < 0 else [(-x, z) for (x, z) in reversed(prof)]
        for fy in (-1, 1):
            q = extrude_profile("queti", pts, 0.05, (s * W / 2, fy * (D / 2 - 0.035), Hh), bevel=0.008)
            parts.append(q)
    for o in parts: link(o, 'wood_dark')
    frame = join(parts, 'door_frame')
    subdivide_for_ao(frame, 1)
    bake_ao([frame])
    export('door_frame', [frame])

# ============================================================
# 3. 供桌：翘头案。案面两端翘起，四条腿带马蹄足，牙板有卷云
#    尺寸：长 2.9，深 0.8，高 1.0（与原来一致，碰撞不变）
# ============================================================
def altar():
    reset()
    L, Dd, Ht = 2.9, 0.8, 1.0
    parts = []
    top = rbox('top', L, Dd, 0.07, (0, 0, Ht - 0.035), 0.02, 4); parts.append(top)
    # 两端翘头
    for s in (-1, 1):
        prof = [(0, 0), (0.22, 0), (0.24, 0.03), (0.2, 0.07), (0.12, 0.09), (0.0, 0.06)]
        q = extrude_profile('qiaotou', [(s * x, z) for (x, z) in prof] if s > 0 else [(s * x, z) for (x, z) in reversed(prof)], Dd - 0.04,
                            (s * (L / 2 - 0.22), 0, Ht), bevel=0.01)
        parts.append(q)
    # 腿：方材倒圆角，下端外翻成马蹄足
    for sx in (-1, 1):
        for sy in (-1, 1):
            leg = rbox('leg', 0.085, 0.085, Ht - 0.12, (sx * (L / 2 - 0.16), sy * (Dd / 2 - 0.08), (Ht - 0.12) / 2 + 0.05), 0.02, 3)
            parts.append(leg)
            foot = lathe('foot', [(0.0, 0.0), (0.065, 0.0), (0.07, 0.02), (0.055, 0.05), (0.048, 0.07), (0.0, 0.07)], 16)
            foot.location = (sx * (L / 2 - 0.16), sy * (Dd / 2 - 0.08), 0)
            parts.append(foot)
    # 牙板：前后两条，下沿是起伏的卷云
    for sy in (-1, 1):
        pts = [(-L / 2 + 0.22, 0)]
        n = 60
        for i in range(n + 1):
            x = -L / 2 + 0.22 + (L - 0.44) * i / n
            z = -0.14 - 0.035 * math.cos(i / n * math.pi * 10) ** 2 - (0.05 if abs(x) < 0.25 else 0)
            pts.append((x, z))
        pts.append((L / 2 - 0.22, 0))
        apron = extrude_profile('apron', pts, 0.03, (0, sy * (Dd / 2 - 0.06), Ht - 0.07), bevel=0.006)
        parts.append(apron)
    for o in parts: link(o, 'altar_lacquer')
    ob = join(parts, 'altar')
    subdivide_for_ao(ob, 1)
    bake_ao([ob])
    export('altar', [ob])

# ============================================================
# 4. 牌位：底座 + 圆顶的牌身 + 帽顶
# ============================================================
def tablet():
    reset()
    parts = []
    parts.append(rbox('base', 0.17, 0.09, 0.06, (0, 0, 0.03), 0.012, 3))
    parts.append(rbox('base2', 0.14, 0.07, 0.03, (0, 0, 0.075), 0.008, 3))
    # 牌身：上端半圆
    pts = [(-0.065, 0.09), (0.065, 0.09)]
    for i in range(0, 21):
        a = math.pi * i / 20
        pts.append((0.065 * math.cos(a), 0.47 + 0.065 * math.sin(a)))
    body = extrude_profile('body', pts, 0.035, (0, 0, 0), bevel=0.006); parts.append(body)
    # 帽顶：一顶小小的云头
    cap = lathe('cap', [(0.0, 0.0), (0.025, 0.0), (0.03, 0.02), (0.012, 0.05), (0.0, 0.06)], 16)
    cap.location = (0, 0, 0.53); parts.append(cap)
    for o in parts: link(o, 'altar_lacquer')
    ob = join(parts, 'tablet')
    subdivide_for_ao(ob, 1)
    bake_ao([ob])
    export('tablet', [ob])

# ============================================================
# 5. 格扇（门、窗）：真正有厚度的木格，倒角；门的下段是裙板，中间起一块凸起的板心
#    Blender：x 宽，z 高（0 到 H），y 厚
# ============================================================
def lattice(name, W, H, board, cols, rows):
    reset()
    parts = []
    fw, fd = 0.07, 0.06
    parts.append(rbox('stileL', fw, fd, H, (-W / 2 + fw / 2, 0, H / 2), 0.012, 3))
    parts.append(rbox('stileR', fw, fd, H, (W / 2 - fw / 2, 0, H / 2), 0.012, 3))
    parts.append(rbox('railT', W, fd, fw, (0, 0, H - fw / 2), 0.012, 3))
    parts.append(rbox('railB', W, fd, fw, (0, 0, fw / 2), 0.012, 3))
    z0 = fw
    if board > 0:
        zb = H * board
        parts.append(rbox('railM', W, fd, fw, (0, 0, zb), 0.012, 3))
        parts.append(rbox('panel', W - 2 * fw, 0.025, zb - fw * 1.5, (0, 0, (zb + fw / 2) / 2 + fw / 4), 0.004, 2))
        for fy in (-1, 1):  # 板心：前后两面各一块凸起的方板
            parts.append(rbox('heart', W - 2 * fw - 0.16, 0.02, zb - fw * 1.5 - 0.16, (0, fy * 0.018, (zb + fw / 2) / 2 + fw / 4), 0.012, 3))
        z0 = zb + fw / 2
    z1 = H - fw
    bw, bd = 0.024, 0.045
    for i in range(1, cols):
        x = -W / 2 + fw + (W - 2 * fw) * i / cols
        parts.append(rbox('bv', bw, bd, z1 - z0, (x, 0, (z0 + z1) / 2), 0.006, 2))
    for j in range(1, rows):
        z = z0 + (z1 - z0) * j / rows
        parts.append(rbox('bh', W - 2 * fw, bd, bw, (0, 0, z), 0.006, 2))
    for o in parts: link(o, 'wood_dark')
    ob = join(parts, name)
    bake_ao([ob], ground=False)
    export(name, [ob])

def lattice_door(): lattice('lattice_door', 1.2, 2.4, 0.36, 6, 8)
def lattice_window(): lattice('lattice_window', 1.3, 1.35, 0, 7, 7)

# ============================================================
# 6. 前堂大梁：圆角大料，两端下面托着雀替（x 长，z 高，居中）
# ============================================================
def beam():
    reset()
    L = 6.4
    parts = [rbox('beam', L, 0.3, 0.36, (0, 0, 0), 0.05, 5)]
    curve = []
    for i in range(0, 31):
        t = i / 30
        x = 0.55 * (1 - t) - 0.08 * math.sin(math.pi * t) + 0.015 * math.sin(3 * math.pi * t)
        z = -0.4 * t + 0.08 * math.sin(math.pi * t) + 0.015 * math.sin(3 * math.pi * t)
        curve.append((x, z))
    prof = [(0.0, 0.0)] + curve
    for s in (-1, 1):
        pts = [(x, z) for (x, z) in prof] if s < 0 else [(-x, z) for (x, z) in reversed(prof)]
        parts.append(extrude_profile('queti', pts, 0.1, (s * L / 2, 0, -0.18), bevel=0.01))
    for o in parts: link(o, 'wood_dark')
    ob = join(parts, 'beam')
    subdivide_for_ao(ob, 1)
    bake_ao([ob], ground=False)
    export('beam', [ob])

# ============================================================
# 7. 牌位架：底座、下柜（正中留出暗格的洞口）、台面、后背板、立柱、顶上带卷草檐口
#    以架子中心为原点；Blender 的 -y 是正面（游戏里朝南）
# ============================================================
def rack():
    reset()
    Wd, Dp = 2.6, 0.36
    P = []
    P.append(rbox('plinth', Wd + 0.1, Dp + 0.06, 0.08, (0, 0, 0.04), 0.015, 3))
    fy = -Dp / 2 + 0.015
    hw, hz0, hz1 = 0.23, 0.36, 0.74   # 暗格洞口（与游戏里的暗格门对齐：中心 0.55 高，宽 0.46）
    P.append(rbox('frontL', Wd / 2 - hw, 0.03, 0.92, (-(hw + (Wd / 2 - hw) / 2), fy, 0.54), 0.01, 2))
    P.append(rbox('frontR', Wd / 2 - hw, 0.03, 0.92, ((hw + (Wd / 2 - hw) / 2), fy, 0.54), 0.01, 2))
    P.append(rbox('frontT', 2 * hw, 0.03, 1.0 - hz1, (0, fy, (hz1 + 1.0) / 2), 0.01, 2))
    P.append(rbox('frontB', 2 * hw, 0.03, hz0 - 0.08, (0, fy, (0.08 + hz0) / 2), 0.01, 2))
    for sx in (-1, 1):  # 前脸上的两块凸起板心
        P.append(rbox('heart', Wd / 2 - hw - 0.2, 0.02, 0.6, (sx * (hw + (Wd / 2 - hw) / 2), fy - 0.016, 0.54), 0.015, 3))
    P.append(rbox('sideL', 0.03, Dp, 1.9, (-Wd / 2 + 0.015, 0, 0.95), 0.008, 2))
    P.append(rbox('sideR', 0.03, Dp, 1.9, (Wd / 2 - 0.015, 0, 0.95), 0.008, 2))
    P.append(rbox('back', Wd, 0.03, 1.9, (0, Dp / 2 - 0.015, 0.95), 0.008, 2))
    P.append(rbox('shelf', Wd + 0.04, Dp + 0.04, 0.045, (0, -0.02, 1.0), 0.012, 3))
    P.append(rbox('step', Wd - 0.2, 0.16, 0.12, (0, 0.08, 1.08), 0.012, 3))
    for sx in (-1, 1):
        P.append(rbox('post', 0.06, 0.06, 0.92, (sx * (Wd / 2 - 0.03), -Dp / 2 + 0.05, 1.46), 0.015, 3))
    P.append(rbox('canopy', Wd + 0.2, Dp + 0.16, 0.06, (0, 0, 1.92), 0.02, 4))
    # 檐口下沿的卷草
    pts = [(-Wd / 2 - 0.08, 0)]
    n = 80
    for i in range(n + 1):
        x = -Wd / 2 - 0.08 + (Wd + 0.16) * i / n
        z = -0.1 - 0.035 * abs(math.sin(i / n * math.pi * 9)) - (0.04 if abs(x) < 0.3 else 0)
        pts.append((x, z))
    pts.append((Wd / 2 + 0.08, 0))
    P.append(extrude_profile('valance', pts, 0.025, (0, -Dp / 2 - 0.05, 1.89), bevel=0.005))
    for sx in (-1, 1):  # 两头翘起的耳
        prof = [(0, 0), (0.16, 0), (0.18, 0.04), (0.14, 0.09), (0.06, 0.1), (0.0, 0.06)]
        P.append(extrude_profile('ear', [(sx * x, z) for (x, z) in prof] if sx > 0 else [(sx * x, z) for (x, z) in reversed(prof)], Dp + 0.1,
                                 (sx * (Wd / 2 - 0.08), 0, 1.95), bevel=0.008))
    for o in P: link(o, 'altar_lacquer')
    ob = join(P, 'rack')
    subdivide_for_ao(ob, 1)
    bake_ao([ob])
    export('rack', [ob])

ALL = (column, door_frame, altar, tablet, lattice_door, lattice_window, beam, rack)
ONLY = os.environ.get("ONLY", "")
for fn in [f for f in ALL if not ONLY or f.__name__ in ONLY.split(",")]:
    try:
        fn()
    except Exception as e:
        import traceback; traceback.print_exc(); print('FAILED', fn.__name__, e)
