# 第二代道具：蜡烛、烛台、牌位、正门。
# 和 build_assets.py 不同：这里的材质也在 Blender 里做（程序化节点），再烘焙成真正的贴图
# （颜色 × AO、粗糙度、法线、自发光），随 glb 一起导出，游戏里直接用，不再用代码画的贴图。
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b -P blender/build_props.py -- <输出目录>
#   ONLY=candles,tablets,gate  只做其中几样；PREVIEW=1 顺便渲一张预览图
import bpy, bmesh, math, sys, os, random
import numpy as np
from mathutils import Vector, noise, Quaternion

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp/props'
os.makedirs(OUT, exist_ok=True)
TEXDIR = os.path.join(OUT, 'tex'); os.makedirs(TEXDIR, exist_ok=True)
PREVIEW = os.environ.get('PREVIEW')

# ---------------------------------------------------------------- 基础
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 64
    try:
        prefs = bpy.context.preferences.addons['cycles'].preferences
        prefs.compute_device_type = 'METAL'; prefs.get_devices()
        for d in prefs.devices: d.use = True
        sc.cycles.device = 'GPU'
    except Exception as e:
        print('GPU 不可用，用 CPU', e)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    w.node_tree.nodes['Background'].inputs[1].default_value = 1.0

def obj_from_bm(name, bm):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    ob = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(ob)
    return ob

def activate(ob):
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob

def apply_mod(ob, kind, **kw):
    activate(ob); m = ob.modifiers.new(kind.lower(), kind)
    for k, v in kw.items(): setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)

def smooth(ob):
    for p in ob.data.polygons: p.use_smooth = True

def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join(); ob = bpy.context.active_object; ob.name = name
    return ob

def uv_unwrap(ob, margin=0.012):
    activate(ob); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=margin, scale_to_bounds=False)
    bpy.ops.object.mode_set(mode='OBJECT')

def n3(v, s=1.0, seed=0.0):
    return noise.noise(Vector((v[0] * s + seed, v[1] * s - seed * 0.7, v[2] * s + seed * 1.3)))

# ---------------------------------------------------------------- 节点小工具
class NB:
    """给材质搭节点的小工具。"""
    def __init__(self, m):
        m.use_nodes = True; self.t = m.node_tree; self.n = self.t.nodes; self.l = self.t.links
        for x in list(self.n): self.n.remove(x)
        self.out = self.n.new('ShaderNodeOutputMaterial'); self.bsdf = self.n.new('ShaderNodeBsdfPrincipled')
        self.link(self.bsdf, 'BSDF', self.out, 'Surface')
        self.coord = self.n.new('ShaderNodeTexCoord'); self.geo = self.n.new('ShaderNodeNewGeometry')
    def link(self, a, ao, b, bi):
        so = a.outputs[ao] if isinstance(ao, (int, str)) else ao
        si = b.inputs[bi] if isinstance(bi, (int, str)) else bi
        self.l.new(so, si)
    def sock(self, node, ident, out=False):
        for s in (node.outputs if out else node.inputs):
            if s.identifier == ident: return s
        raise KeyError(ident)
    def noise(self, scale, detail=6, rough=0.55, vec=None, dims='3D'):
        x = self.n.new('ShaderNodeTexNoise'); x.inputs['Scale'].default_value = scale
        x.inputs['Detail'].default_value = detail; x.inputs['Roughness'].default_value = rough
        self.link(vec or self.coord.outputs['Object'], 0, x, 'Vector') if False else self.l.new(vec or self.coord.outputs['Object'], x.inputs['Vector'])
        return x.outputs['Fac']
    def voronoi_edge(self, scale, vec=None):
        x = self.n.new('ShaderNodeTexVoronoi'); x.feature = 'DISTANCE_TO_EDGE'; x.inputs['Scale'].default_value = scale
        self.l.new(vec or self.coord.outputs['Object'], x.inputs['Vector'])
        return x.outputs['Distance']
    def ramp(self, fac, stops):
        """stops: [(pos, (r,g,b)) 或 (pos, v)]"""
        r = self.n.new('ShaderNodeValToRGB'); cr = r.color_ramp
        for i, (p, c) in enumerate(stops):
            e = cr.elements[i] if i < 2 else cr.elements.new(p)
            e.position = p; c = (c, c, c) if isinstance(c, (int, float)) else c; e.color = (c[0], c[1], c[2], 1)
        self.l.new(fac, r.inputs['Fac'])
        return r.outputs['Color']
    def math(self, op, a, b=None, clamp=True):
        x = self.n.new('ShaderNodeMath'); x.operation = op; x.use_clamp = clamp
        for i, v in enumerate((a, b)):
            if v is None: continue
            if isinstance(v, (int, float)): x.inputs[i].default_value = v
            else: self.l.new(v, x.inputs[i])
        return x.outputs[0]
    def mix(self, a, b, fac, blend='MIX'):
        x = self.n.new('ShaderNodeMix'); x.data_type = 'RGBA'; x.blend_type = blend
        for ident, v in (('A_Color', a), ('B_Color', b)):
            s = self.sock(x, ident)
            if isinstance(v, tuple): s.default_value = (v[0], v[1], v[2], 1)
            else: self.l.new(v, s)
        f = self.sock(x, 'Factor_Float')
        if isinstance(fac, (int, float)): f.default_value = fac
        else: self.l.new(fac, f)
        return self.sock(x, 'Result_Color', out=True)
    def sep(self, vec):
        x = self.n.new('ShaderNodeSeparateXYZ'); self.l.new(vec, x.inputs[0]); return x.outputs
    def bump(self, height, strength=0.3, dist=0.002, normal=None):
        x = self.n.new('ShaderNodeBump'); x.inputs['Strength'].default_value = strength; x.inputs['Distance'].default_value = dist
        self.l.new(height, x.inputs['Height'])
        if normal: self.l.new(normal, x.inputs['Normal'])
        return x.outputs['Normal']
    def set(self, name, v):
        s = self.bsdf.inputs[name]
        if isinstance(v, (int, float)): s.default_value = v
        elif isinstance(v, tuple): s.default_value = (v[0], v[1], v[2], 1)
        else: self.l.new(v, s)

# ---------------------------------------------------------------- 烘焙
def new_img(name, size, data=False):
    img = bpy.data.images.new(name, size, size, alpha=False, float_buffer=False)
    if data: img.colorspace_settings.name = 'Non-Color'
    return img

def bake_set(ob, size, emit=False, ao_floor=0.42, ao_dist=0.05, ground=False):
    """把物体上所有材质烘成一套贴图，再换成只用贴图的简单材质，导出给游戏用。"""
    sc = bpy.context.scene; sc.render.bake.margin = 6
    mats = [s.material for s in ob.material_slots]
    imgs = {k: new_img(ob.name + '_' + k, size, data=(k in ('rough', 'normal', 'ao'))) for k in ('col', 'rough', 'normal', 'ao') + (('emit',) if emit else ())}
    nodes = {}
    for m in mats:
        nd = m.node_tree.nodes.new('ShaderNodeTexImage'); nodes[m.name] = nd
        for x in m.node_tree.nodes: x.select = False
        nd.select = True; m.node_tree.nodes.active = nd
    def bake(kind, img, samples=4, **kw):
        sc.cycles.samples = samples
        for m in mats: nodes[m.name].image = img
        activate(ob); bpy.ops.object.bake(type=kind, target='IMAGE_TEXTURES', use_clear=True, **kw)
    tmp = []
    if ground:
        bpy.ops.mesh.primitive_plane_add(size=6, location=(0, 0, -0.0005)); tmp.append(bpy.context.active_object)
    sc.world.light_settings.distance = ao_dist
    bake('DIFFUSE', imgs['col'], samples=4, pass_filter={'COLOR'})
    bake('ROUGHNESS', imgs['rough'], samples=4)
    bake('NORMAL', imgs['normal'], samples=4, normal_space='TANGENT')
    bake('AO', imgs['ao'], samples=24)
    if emit: bake('EMIT', imgs['emit'], samples=4)
    for t in tmp: bpy.data.objects.remove(t, do_unlink=True)
    # 颜色 × AO（缝里暗下去，但留底子）
    c = np.array(imgs['col'].pixels[:], dtype=np.float32).reshape(-1, 4)
    a = np.array(imgs['ao'].pixels[:], dtype=np.float32).reshape(-1, 4)[:, :1]
    c[:, :3] *= ao_floor + (1 - ao_floor) * a
    imgs['col'].pixels = c.ravel().tolist()
    for k, img in imgs.items():
        if k == 'ao': continue
        img.filepath_raw = os.path.join(TEXDIR, img.name + '.png'); img.file_format = 'PNG'; img.save()
    # 换成导出用的材质
    final = bpy.data.materials.new('baked_' + ob.name); nb = NB(final)
    def tex(img, data=False):
        t = nb.n.new('ShaderNodeTexImage'); t.image = img
        if data: img.colorspace_settings.name = 'Non-Color'
        return t
    nb.link(tex(imgs['col']), 'Color', nb.bsdf, 'Base Color')
    nb.link(tex(imgs['rough'], True), 'Color', nb.bsdf, 'Roughness')
    nm = nb.n.new('ShaderNodeNormalMap'); nb.link(tex(imgs['normal'], True), 'Color', nm, 'Color'); nb.link(nm, 'Normal', nb.bsdf, 'Normal')
    if emit:
        nb.link(tex(imgs['emit']), 'Color', nb.bsdf, 'Emission Color'); nb.bsdf.inputs['Emission Strength'].default_value = 1.0
    nb.bsdf.inputs['Metallic'].default_value = ob.get('metal', 0.0)
    ob.data.materials.clear(); ob.data.materials.append(final)
    return final

def export(name, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs: o.select_set(True)
    path = os.path.join(OUT, name + '.glb')
    kw = dict(filepath=path, use_selection=True, export_format='GLB', export_yup=True, export_apply=True, export_image_format='JPEG', export_extras=True)
    try: bpy.ops.export_scene.gltf(export_jpeg_quality=88, **kw)
    except TypeError: bpy.ops.export_scene.gltf(**kw)
    print('导出', path, os.path.getsize(path) // 1024, 'KB')

def preview(objs, name, cam_loc, look, lights=((0.25, -0.35, 0.55, 60),), size=(640, 500), lens=60):
    """用 Cycles 渲一张预览（暖色点光，像烛光），看看效果再进游戏。"""
    if not PREVIEW: return
    sc = bpy.context.scene; sc.render.resolution_x, sc.render.resolution_y = size; sc.cycles.samples = 32
    sc.cycles.use_denoising = True
    sc.world.node_tree.nodes['Background'].inputs[1].default_value = 0.03
    sc.view_settings.view_transform = 'AgX'
    bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0, 0)); floor = bpy.context.active_object
    fm = bpy.data.materials.new('pv_floor'); fm.use_nodes = True; fm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.08, 0.07, 0.06, 1)
    floor.data.materials.append(fm)
    bpy.ops.mesh.primitive_plane_add(size=4, location=(0, 0.5, 1), rotation=(math.pi / 2, 0, 0)); wall = bpy.context.active_object
    wm = bpy.data.materials.new('pv_wall'); wm.use_nodes = True; wm.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.35, 0.3, 0.25, 1)
    wall.data.materials.append(wm)
    for (x, y, z, e) in lights:
        ld = bpy.data.lights.new('pv', 'POINT'); ld.energy = e; ld.color = (1.0, 0.62, 0.32); ld.shadow_soft_size = 0.02
        lo = bpy.data.objects.new('pvl', ld); lo.location = (x, y, z); bpy.context.collection.objects.link(lo)
    cd = bpy.data.cameras.new('cam'); cd.lens = lens; co = bpy.data.objects.new('cam', cd); bpy.context.collection.objects.link(co)
    co.location = cam_loc; d = Vector(look) - Vector(cam_loc); co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); sc.camera = co
    sc.render.filepath = os.path.join(OUT, 'preview_' + name + '.png'); bpy.ops.render.render(write_still=True)
    print('预览', sc.render.filepath)

# ================================================================ 蜡烛
def wax_material(name):
    m = bpy.data.materials.new(name); nb = NB(m)
    co = nb.coord.outputs['Object']
    big = nb.noise(9, 5, 0.5); fine = nb.noise(60, 8, 0.6)
    base = nb.ramp(big, [(0.3, (0.21, 0.010, 0.008)), (0.7, (0.34, 0.018, 0.012))])          # 深红、发暗，不是鲜红
    # 凸出来的蜡泪更透、更亮；凹进去的地方积着灰
    pt = nb.geo.outputs['Pointiness']
    convex = nb.math('MULTIPLY', nb.math('SUBTRACT', pt, 0.5), 5.0)
    base = nb.mix(base, (0.46, 0.03, 0.02), nb.math("MULTIPLY", convex, 0.4))
    concave = nb.math('MULTIPLY', nb.math('SUBTRACT', 0.5, pt), 4.0)
    base = nb.mix(base, (0.07, 0.02, 0.016), nb.math('MULTIPLY', concave, 0.6))
    # 越往下越脏：烟灰、手摸过的油泥
    z = nb.sep(co)[2]
    low = nb.math('SUBTRACT', 1.0, nb.math('MULTIPLY', z, 9.0))
    base = nb.mix(base, (0.09, 0.025, 0.02), nb.math('MULTIPLY', low, 0.45))
    # 朝上的面落了一层灰
    up = nb.math('MULTIPLY', nb.math('SUBTRACT', nb.sep(nb.geo.outputs['Normal'])[2], 0.75), 4.0)
    dust = nb.math('MULTIPLY', up, nb.math('MULTIPLY', fine, 0.7))
    base = nb.mix(base, (0.32, 0.27, 0.23), nb.math('MULTIPLY', dust, 0.35))
    nb.set('Base Color', base)
    nb.set('Roughness', nb.math('ADD', 0.32, nb.math('MULTIPLY', fine, 0.3)))
    mp = nb.n.new('ShaderNodeMapping'); nb.l.new(co, mp.inputs['Vector']); mp.inputs['Scale'].default_value = (40, 40, 3)
    flow = nb.noise(8, 6, 0.6, vec=mp.outputs['Vector'])                                   # 竖向的流淌纹
    nb.set('Normal', nb.bump(nb.math('ADD', nb.math('ADD', nb.math('MULTIPLY', fine, 0.5), nb.math('MULTIPLY', flow, 0.7), clamp=False), nb.math('MULTIPLY', big, 0.3), clamp=False), 0.3, 0.0015))
    return m

def wax_glow_material(name, h):
    """烘“自发光”用：靠近火苗的那一圈蜡被烛光照透，发橙。"""
    m = bpy.data.materials.new(name); nb = NB(m)
    z = nb.sep(nb.coord.outputs['Object'])[2]
    k = nb.math('POWER', nb.math('MULTIPLY', nb.math('SUBTRACT', z, h - 0.045), 1.0 / 0.045), 2.0)
    col = nb.ramp(k, [(0.0, (0, 0, 0)), (0.6, (0.12, 0.015, 0.005)), (1.0, (0.42, 0.09, 0.03))])
    em = nb.n.new('ShaderNodeEmission'); nb.l.new(col, em.inputs['Color']); nb.l.new(em.outputs[0], nb.out.inputs['Surface'])
    return m

def candle_body(r, rimh, melt, crater, seed, nA=96, nT=110):
    """烛身：一张参数曲面。t 从底边走上侧壁，翻过烧软的唇口，再落进中间的火坑。"""
    rnd = random.Random(seed); bm = bmesh.new()
    notch_a = rnd.uniform(0, 2 * math.pi)      # 蜡最先塌下去的那一侧
    def rim(a):
        d = math.atan2(math.sin(a - notch_a), math.cos(a - notch_a))
        sag = math.exp(-(d * d) / 0.35) * melt                    # 一侧塌下去
        wob = n3((math.cos(a), math.sin(a), 0), 1.7, seed) * melt * 0.35
        return rimh - sag + wob
    rows = []
    for j in range(nT + 1):
        t = j / nT; row = []
        for i in range(nA):
            a = 2 * math.pi * i / nA; ca, sa = math.cos(a), math.sin(a)
            R = r * (1 + 0.035 * n3((ca, sa, 0), 1.3, seed + 3) + 0.02 * n3((ca * 3, sa * 3, 0), 1, seed + 7))
            top = rim(a)
            if t <= 0.7:            # 侧壁：从底到唇口，带一点不均匀的鼓胀
                s = t / 0.7; zz = s * top
                rr = R * (1 + 0.025 * n3((ca, sa, zz * 12), 1, seed + 11))
            elif t <= 0.8:          # 唇口：圆滚滚地翻过去，往里收
                s = (t - 0.7) / 0.1; ang = s * math.pi * 0.9
                lip = r * 0.11 * (0.7 + 0.6 * abs(n3((ca, sa, 1), 2.1, seed + 5)))
                rr = R - lip + lip * math.cos(ang); zz = top + lip * math.sin(ang) * 0.55
            else:                   # 火坑：往中间、往下凹
                s = (t - 0.8) / 0.2
                lip = r * 0.11
                rr = (R - 2 * lip * 0.95) * (1 - s)
                depth = crater * (0.75 + 0.5 * abs(n3((ca, sa, 2), 1.5, seed + 9)))
                zz = top + lip * 0.1 - depth * math.sin(s * math.pi * 0.5) ** 0.8
            row.append(bm.verts.new((rr * ca, rr * sa, zz)))
        rows.append(row)
    for j in range(nT):
        for i in range(nA):
            k = (i + 1) % nA
            bm.faces.new((rows[j][i], rows[j][k], rows[j + 1][k], rows[j + 1][i]))
    c = bm.verts.new((0, 0, 0)); [bm.faces.new((rows[0][(i + 1) % nA], rows[0][i], c)) for i in range(nA)]
    bmesh.ops.remove_doubles(bm, verts=rows[-1], dist=1e-5)
    ob = obj_from_bm('wax', bm)
    return ob, rim, notch_a

def candle_drips(r, rim, notch_a, n, seed, pool=0.0, overflow=0, holder_r=0.108):
    """蜡泪：用 metaball 一节一节堆出来，粗细不匀，末端挂一颗；底下再积一摊。"""
    rnd = random.Random(seed + 100)
    mb = bpy.data.metaballs.new('drips'); mb.resolution = 0.0016; mb.threshold = 0.6
    def ball(x, y, z, rad, sx=1, sy=1, sz=1, a=None):
        e = mb.elements.new(); e.type = 'ELLIPSOID'; e.co = (x, y, z); e.radius = rad
        e.size_x, e.size_y, e.size_z = sx, sy, sz
        if a is not None: e.rotation = Quaternion((0, 0, 1), a)   # 局部 x 朝外：沿径向压扁
    for k in range(int(n * 1.6)):
        # 大多从塌下去的那一侧淌下来
        a = notch_a + rnd.gauss(0, 0.55) if rnd.random() < 0.75 else rnd.uniform(0, 2 * math.pi)
        z0 = rim(a) - 0.002; L = rnd.uniform(0.15, 1.0) * z0
        if rnd.random() < 0.35: L = z0 + 0.003          # 有几条一直淌到底
        w = rnd.uniform(0.004, 0.012) if rnd.random() < 0.7 else rnd.uniform(0.012, 0.02)
        steps = max(4, int(L / 0.003))
        for s in range(steps + 1):
            f = s / steps; z = z0 - f * L
            aa = a + 0.06 * math.sin(f * 7 + k) + 0.05 * n3((f, k, 0), 3, seed)
            th = w * (1.15 - 0.6 * f) * (0.75 + 0.5 * abs(n3((f * 5, k, 1), 1, seed)))
            rr = r * (1 + 0.035 * n3((math.cos(aa), math.sin(aa), 0), 1.3, seed + 3)) + th * 0.08
            ball(rr * math.cos(aa), rr * math.sin(aa), z, th * 1.5, 0.38, 1.25, 1.9, aa)
        # 末端那一颗
        if L < z0:
            aa = a; rr = r + w * 0.25; ball(rr * math.cos(aa), rr * math.sin(aa), z0 - L - w * 0.6, w * 1.7, 0.55, 1.1, 1.3, aa)
    for k in range(int(10 + n)):   # 塌口一侧：唇口外面糊着一圈厚蜡
        a = notch_a + rnd.gauss(0, 0.7); z = rim(a) - rnd.uniform(0.002, 0.02)
        ball(r * 1.01 * math.cos(a), r * 1.01 * math.sin(a), z, rnd.uniform(0.006, 0.012), 0.45, 1.4, 1.2, a)
    if pool > 0:   # 烛台盘里积的一摊，边上不规则
        for k in range(18):
            a = 2 * math.pi * k / 18 + rnd.uniform(-0.15, 0.15)
            rr = r * (1.0 + pool * rnd.uniform(0.35, 1.0))
            ball(rr * math.cos(a) * 0.7, rr * math.sin(a) * 0.7, 0.004, r * 0.45, 1.4, 1.4, 0.35)
        for k in range(overflow):   # 漫出盘沿、挂下去的（盘沿半径 0.105）
            a = notch_a + rnd.gauss(0, 0.9); z = 0.0
            for s in range(10):
                f = s / 9; rr = holder_r * (0.92 + 0.12 * min(1, f * 3))
                ball(rr * math.cos(a), rr * math.sin(a), -f * rnd.uniform(0.02, 0.05), 0.006 * (1 - 0.4 * f), 1, 1, 1.4)
    o = bpy.data.objects.new('drips', mb); bpy.context.collection.objects.link(o)
    activate(o); bpy.ops.object.convert(target='MESH')
    return bpy.context.active_object

def make_candle(name, r, h, melt, crater, ndrips, pool, overflow, seed):
    reset()
    body, rim, notch = candle_body(r, h, melt, crater, seed)
    drips = candle_drips(r, rim, notch, ndrips, seed, pool, overflow)
    wax = join([body, drips], 'wax')
    apply_mod(wax, 'REMESH', mode='VOXEL', voxel_size=0.0011, adaptivity=0.0)    # 烛身和蜡泪熔成一块
    apply_mod(wax, 'SMOOTH', factor=0.6, iterations=3)
    apply_mod(wax, 'DECIMATE', ratio=max(0.04, 9000 / max(1, len(wax.data.polygons))))
    smooth(wax)
    wax.data.materials.append(wax_material('wax_proc'))
    uv_unwrap(wax)
    bake_set(wax, 1024, ao_floor=0.5, ao_dist=0.02)
    # 自发光（靠近火苗那一截透亮）另外烘一张，接到导出材质上
    glow = wax_glow_material('glow', h); final = wax.data.materials[0]
    wax.data.materials.clear(); wax.data.materials.append(glow)
    img = new_img(name + '_emit', 512); nd = glow.node_tree.nodes.new('ShaderNodeTexImage'); nd.image = img
    glow.node_tree.nodes.active = nd; activate(wax); bpy.ops.object.bake(type='EMIT', target='IMAGE_TEXTURES', use_clear=True)
    img.filepath_raw = os.path.join(TEXDIR, img.name + '.png'); img.file_format = 'PNG'; img.save()
    wax.data.materials.clear(); wax.data.materials.append(final)
    nb_t = final.node_tree; t = nb_t.nodes.new('ShaderNodeTexImage'); t.image = img
    bsdf = nb_t.nodes['Principled BSDF']; nb_t.links.new(t.outputs['Color'], bsdf.inputs['Emission Color']); bsdf.inputs['Emission Strength'].default_value = 1.0
    final.name = 'baked_wax'
    # 烛芯：烧弯了、发黑；顶端位置记一个空物体，游戏里把火苗放在那儿
    tipz = h - crater * 0.6
    bpy.ops.curve.primitive_bezier_curve_add(location=(0, 0, 0)); cv = bpy.context.active_object
    sp = cv.data.splines[0]; p0, p1 = sp.bezier_points
    p0.co = (0, 0, tipz - 0.006); p0.handle_left = (0, 0, tipz - 0.01); p0.handle_right = (0, 0, tipz + 0.004)
    p1.co = (0.004, 0.001, tipz + 0.016); p1.handle_left = (0.0, 0.0, tipz + 0.012); p1.handle_right = (0.006, 0.001, tipz + 0.02)
    cv.data.bevel_depth = 0.0012; cv.data.bevel_resolution = 2
    activate(cv); bpy.ops.object.convert(target='MESH'); wick = bpy.context.active_object; wick.name = 'wick'
    wm = bpy.data.materials.new('wick'); wm.use_nodes = True; bp = wm.node_tree.nodes['Principled BSDF']
    bp.inputs['Base Color'].default_value = (0.02, 0.015, 0.012, 1); bp.inputs['Roughness'].default_value = 0.9
    wick.data.materials.append(wm)
    tip = bpy.data.objects.new('flame_tip', None); tip.location = (0.004, 0.001, tipz + 0.017); bpy.context.collection.objects.link(tip)
    preview([wax, wick], name, (0.2, -0.55, h * 0.75 + 0.08), (0, 0, h * 0.48), lights=((0.0, -0.02, h + 0.05, 1.5), (0.35, -0.6, 0.7, 10.0)), lens=55)
    export(name, [wax, wick, tip])

def candles():
    #            名字       半径   高度   塌陷   火坑   蜡泪 积蜡 漫出 种子
    make_candle('candle_a', 0.044, 0.30, 0.020, 0.016, 7, 0.5, 2, 3)    # 新点不久，一侧开始塌
    make_candle('candle_b', 0.044, 0.22, 0.045, 0.020, 11, 0.9, 4, 17)  # 烧了一阵，一边塌得厉害，蜡泪淌到底
    make_candle('candle_c', 0.046, 0.11, 0.030, 0.014, 9, 1.3, 6, 29)   # 快烧完的一截，底下一大摊

# ================================================================ 烛台（锡镴，发暗、有锈斑）
def candlestick():
    reset()
    STICK = [(0, 0), (0.1, 0), (0.105, 0.012), (0.08, 0.03), (0.04, 0.06), (0.03, 0.1), (0.05, 0.13), (0.03, 0.16), (0.022, 0.26), (0.045, 0.29), (0.025, 0.31), (0.1, 0.33), (0.105, 0.345), (0.03, 0.35), (0.012, 0.35)]
    bm = bmesh.new(); seg = 64; rings = []
    for (rr, z) in STICK:
        rings.append([bm.verts.new((rr * math.cos(2 * math.pi * i / seg) * (1 + 0.012 * n3((math.cos(2 * math.pi * i / seg), math.sin(2 * math.pi * i / seg), z * 8), 1, 4)),
                                    rr * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for k in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg; bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    ob = obj_from_bm('stick', bm)
    apply_mod(ob, 'SUBSURF', levels=1); smooth(ob)
    m = bpy.data.materials.new('pewter_proc'); nb = NB(m)
    fine = nb.noise(80, 6); big = nb.noise(6, 4)
    base = nb.ramp(big, [(0.35, (0.30, 0.27, 0.21)), (0.7, (0.42, 0.38, 0.30))])
    pt = nb.geo.outputs['Pointiness']
    dark = nb.math('MULTIPLY', nb.math('SUBTRACT', 0.5, pt), 5.0)
    base = nb.mix(base, (0.06, 0.055, 0.045), nb.math('MULTIPLY', dark, 0.8))            # 凹处发黑
    patina = nb.math('MULTIPLY', nb.math('SUBTRACT', nb.noise(14, 3), 0.58), 6.0)
    base = nb.mix(base, (0.14, 0.17, 0.12), nb.math('MULTIPLY', patina, 0.5))             # 星星点点的铜绿
    shine = nb.math('MULTIPLY', nb.math('SUBTRACT', pt, 0.52), 6.0)
    base = nb.mix(base, (0.62, 0.56, 0.44), nb.math('MULTIPLY', shine, 0.6))              # 常被摸的边发亮
    nb.set('Base Color', base); nb.set('Metallic', 0.75)
    nb.set('Roughness', nb.math('ADD', 0.38, nb.math('MULTIPLY', fine, 0.35)))
    nb.set('Normal', nb.bump(fine, 0.2, 0.001))
    ob.data.materials.append(m); ob['metal'] = 0.75
    uv_unwrap(ob); bake_set(ob, 1024, ao_floor=0.45, ao_dist=0.04, ground=True)
    ob.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.7
    preview([ob], 'candlestick', (0.35, -0.6, 0.35), (0, 0, 0.18))
    export('candlestick', [ob])

# ================================================================ 牌位
def lacquer_material(name, seed, red=False):
    """老漆：黑里透红，龟裂，边角磨出底下的红漆和木头，朝上的面一层灰。"""
    m = bpy.data.materials.new(name); nb = NB(m)
    co = nb.coord.outputs['Object']
    big = nb.noise(4 + seed % 3, 5); fine = nb.noise(70, 8)
    c0 = (0.06, 0.014, 0.011) if red else (0.03, 0.021, 0.017)
    c1 = (0.14, 0.03, 0.02) if red else (0.07, 0.048, 0.036)
    base = nb.ramp(big, [(0.3, c0), (0.75, c1)])
    crack = nb.voronoi_edge(38 + seed * 3)                      # 龟裂
    cr = nb.math("LESS_THAN", crack, 0.05)
    base = nb.mix(base, (0.008, 0.005, 0.004), nb.math("MULTIPLY", cr, 0.9))
    pt = nb.geo.outputs['Pointiness']
    wear = nb.math("MULTIPLY", nb.math("SUBTRACT", pt, 0.51), 15.0)
    wear = nb.math('MULTIPLY', wear, nb.math('ADD', 0.4, nb.noise(25, 4)))
    base = nb.mix(base, (0.30, 0.05, 0.03), nb.math('MULTIPLY', wear, 0.8))               # 磨出朱红底漆
    base = nb.mix(base, (0.26, 0.17, 0.10), nb.math('MULTIPLY', nb.math('SUBTRACT', wear, 0.6), 1.5))   # 再磨就露木头
    up = nb.math('MULTIPLY', nb.math('SUBTRACT', nb.sep(nb.geo.outputs['Normal'])[2], 0.6), 3.0)
    dust = nb.math('MULTIPLY', up, nb.math('ADD', 0.35, nb.math('MULTIPLY', nb.noise(18, 5), 0.9)))
    base = nb.mix(base, (0.38, 0.35, 0.31), nb.math("MULTIPLY", dust, 0.85))
    nb.set('Base Color', base)
    nb.set('Roughness', nb.math('ADD', nb.math('MULTIPLY', dust, 0.4), nb.math('ADD', 0.28, nb.math('MULTIPLY', fine, 0.25))))
    nb.set('Normal', nb.bump(nb.math('ADD', nb.math('MULTIPLY', cr, -0.6), nb.math('MULTIPLY', fine, 0.3), clamp=False), 0.35, 0.001))
    return m

def gold_material(name):
    m = bpy.data.materials.new(name); nb = NB(m)
    fine = nb.noise(90, 6); flake = nb.noise(30, 5)
    base = nb.ramp(fine, [(0.3, (0.32, 0.22, 0.07)), (0.75, (0.55, 0.40, 0.14))])
    lost = nb.math('GREATER_THAN', flake, 0.58)                                            # 金箔剥落，露出黑漆
    base = nb.mix(base, (0.03, 0.02, 0.016), nb.math('MULTIPLY', lost, 0.85))
    nb.set('Base Color', base); nb.set('Metallic', nb.math('SUBTRACT', 0.8, nb.math('MULTIPLY', lost, 0.8)))
    nb.set('Roughness', nb.math('ADD', 0.35, nb.math('MULTIPLY', lost, 0.4)))
    return m

def extrude(name, pts, depth, y=0.0, bevel=0.004, segs=2):
    bm = bmesh.new()
    f = [bm.verts.new((x, y - depth / 2, z)) for (x, z) in pts]
    b = [bm.verts.new((x, y + depth / 2, z)) for (x, z) in pts]
    bm.faces.new(f); bm.faces.new(list(reversed(b)))
    for i in range(len(pts)):
        j = (i + 1) % len(pts); bm.faces.new((f[i], b[i], b[j], f[j]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm)
    if bevel: apply_mod(ob, 'BEVEL', width=bevel, segments=segs, limit_method='ANGLE')
    return ob

def tablet_shape(kind, W, H, D, rnd):
    """牌身轮廓（x 宽, z 高），底边 z=0。kind: round 圆首 / cloud 云头 / flat 平顶带帽 / small 孩子的小牌"""
    hw = W / 2
    if kind in ('round', 'small'):
        pts = [(-hw, 0), (hw, 0)] + [(hw * math.cos(math.pi * i / 24), H - hw + hw * math.sin(math.pi * i / 24)) for i in range(25)]
    elif kind == 'cloud':
        pts = [(-hw, 0), (hw, 0), (hw, H * 0.8)]
        for i in range(41):
            u = i / 40; x = hw - W * u
            z = H * 0.8 + H * 0.2 * (0.55 + 0.45 * math.cos((u - 0.5) * math.pi)) * (0.82 + 0.18 * abs(math.cos(u * math.pi * 3)))
            pts.append((x, z))
        pts.append((-hw, H * 0.8))
    else:  # flat
        pts = [(-hw, 0), (hw, 0), (hw, H), (-hw, H)]
    return pts

def make_tablet(name, kind, seed, W=0.13, H=0.5, D=0.034, red=False):
    reset(); rnd = random.Random(seed); P = []
    # 台座：两三层，层层收进，边角圆
    bw = W * 1.35; z = 0
    for (k, (sw, sh)) in enumerate([(bw, 0.035), (bw * 0.88, 0.03), (W * 1.08, 0.025)]):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, z + sh / 2)); o = bpy.context.active_object
        o.scale = (sw, D * (1.9 - k * 0.3), sh); bpy.ops.object.transform_apply(scale=True)
        apply_mod(o, 'BEVEL', width=0.006, segments=3, limit_method='ANGLE'); P.append(o); z += sh
    body = extrude('body', [(x, zz + z) for (x, zz) in tablet_shape(kind, W, H, D, rnd)], D, bevel=0.005, segs=3); P.append(body)
    # 正面一圈凸起的边框（描金），中间是写字的平面
    fw = 0.009; inner = [(-W / 2 + fw, z + 0.03), (W / 2 - fw, z + 0.03), (W / 2 - fw, z + H * 0.78), (-W / 2 + fw, z + H * 0.78)]
    frame_out = [(-W / 2 + 0.004, z + 0.02), (W / 2 - 0.004, z + 0.02), (W / 2 - 0.004, z + H * 0.79), (-W / 2 + 0.004, z + H * 0.79)]
    bars = []   # 边框：四根细条（不用布尔运算，可靠）
    x0, x1, z0, z1 = -W / 2 + 0.004, W / 2 - 0.004, z + 0.02, z + H * 0.79
    for (cx, cz, sx, sz) in (((x0 + x1) / 2, z0 + fw / 2, x1 - x0, fw), ((x0 + x1) / 2, z1 - fw / 2, x1 - x0, fw), (x0 + fw / 2, (z0 + z1) / 2, fw, z1 - z0), (x1 - fw / 2, (z0 + z1) / 2, fw, z1 - z0)):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, -D / 2 - 0.002, cz)); o = bpy.context.active_object
        o.scale = (sx, 0.004, sz); bpy.ops.object.transform_apply(scale=True)
        apply_mod(o, 'BEVEL', width=0.0012, segments=1, limit_method='ANGLE'); bars.append(o)
    fr = join(bars, 'frame')
    if kind == 'flat':   # 平顶上加一顶两头微翘的小帽
        cap = extrude('cap', [(-W * 0.72, 0), (W * 0.72, 0), (W * 0.62, 0.02), (W * 0.2, 0.034), (-W * 0.2, 0.034), (-W * 0.62, 0.02)], D * 1.6, bevel=0.003)
        cap.location.z = z + H; P.append(cap)
    lac = lacquer_material('lac', seed, red); gold = gold_material('gold')
    ob = join(P, 'tablet'); ob.data.materials.append(lac)
    fr.data.materials.clear(); fr.data.materials.append(gold)
    for p in fr.data.polygons: p.material_index = 0      # 布尔运算会多出一个空材质槽，统一成描金
    ob2 = join([ob, fr], "tablet")
    # 磕掉一个角、整体微微翘
    for v in ob2.data.vertices:
        v.co.x += 0.0015 * n3(v.co, 9, seed); v.co.y += 0.0012 * n3(v.co, 7, seed + 2)
    apply_mod(ob2, 'SUBSURF', levels=1, subdivision_type='SIMPLE')
    smooth(ob2); uv_unwrap(ob2, 0.01)
    bake_set(ob2, 1024, ao_floor=0.4, ao_dist=0.03, ground=True)
    ob2.data.materials[0].name = 'baked_' + name
    face = bpy.data.objects.new('face', None); face.location = (0, -D / 2 - 0.002, z + 0.03 + (H * 0.75) / 2); bpy.context.collection.objects.link(face)
    face['w'] = W - 2 * fw; face['h'] = H * 0.75
    preview([ob2], name, (0.32, -0.95, z + H * 0.62), (0, 0, z + H * 0.42), lights=((0.2, -0.45, 0.55, 8.0), (-0.25, -0.35, 0.25, 2.5)), lens=50)
    export(name, [ob2, face])

def tablets():
    make_tablet('tablet_round', 'round', 11, W=0.14, H=0.52)
    make_tablet('tablet_cloud', 'cloud', 23, W=0.15, H=0.55, red=True)
    make_tablet('tablet_flat', 'flat', 37, W=0.13, H=0.5)
    make_tablet('tablet_small', 'small', 41, W=0.1, H=0.36)

# ================================================================ 正门：一扇门板（另一扇在游戏里镜像）
def gate():
    reset(); W, H, T = 0.92, 2.8, 0.09; P = []; rnd = random.Random(5)
    # 竖向拼板：板与板之间是企口，只留一道浅槽，不透光
    n = 5; pw = W / n
    for i in range(n):
        x = -W / 2 + pw * (i + 0.5); dz = rnd.uniform(-0.004, 0.004)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, H / 2 + dz)); o = bpy.context.active_object
        o.scale = (pw, T, H - 0.006)   # 板与板严丝合缝（缝只是倒角形成的浅槽，不透光）
        bpy.ops.object.transform_apply(scale=True)
        apply_mod(o, 'BEVEL', width=0.004, segments=2, limit_method='ANGLE')
        for v in o.data.vertices: v.co.y += 0.002 * n3((v.co.x * 4, i, v.co.z * 2), 1, 3)   # 板面微微不平
        P.append(o)
    # 门里面（朝向前堂）三道穿带
    for zb in (0.45, 1.45, 2.4):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -T / 2 - 0.018, zb)); o = bpy.context.active_object
        o.scale = (W - 0.06, 0.036, 0.11); bpy.ops.object.transform_apply(scale=True)
        apply_mod(o, 'BEVEL', width=0.008, segments=2, limit_method='ANGLE'); P.append(o)
    # 门外面（朝天井）五行门钉
    for row in range(5):
        for c in range(3):
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.022, location=(-W / 2 + 0.2 + c * 0.24, T / 2 + 0.004, 0.55 + row * 0.45), segments=16, ring_count=8)
            o = bpy.context.active_object; o.scale.y = 0.55; bpy.ops.object.transform_apply(scale=True); P.append(o)
    lac = bpy.data.materials.new('door_proc'); nb = NB(lac)
    co = nb.coord.outputs['Object']; zc = nb.sep(co)[2]
    grain = nb.noise(3, 6, 0.6, vec=None)
    big = nb.noise(2.5, 5); fine = nb.noise(55, 8)
    # 木纹：竖向拉长的噪声
    sc = nb.n.new('ShaderNodeMapping'); nb.l.new(co, sc.inputs['Vector']); sc.inputs['Scale'].default_value = (14, 14, 0.6)
    wood = nb.noise(6, 8, 0.6, vec=sc.outputs['Vector'])
    woodc = nb.ramp(wood, [(0.3, (0.055, 0.046, 0.038)), (0.7, (0.11, 0.092, 0.075))])          # 风吹日晒发灰的木头
    paint = nb.ramp(big, [(0.3, (0.085, 0.016, 0.013)), (0.7, (0.15, 0.028, 0.02))])       # 被烟火熏暗、褪了色的朱漆
    ms = nb.n.new('ShaderNodeMapping'); nb.l.new(co, ms.inputs['Vector']); ms.inputs['Scale'].default_value = (38, 38, 1.2)
    streak = nb.noise(3, 4, 0.5, vec=ms.outputs['Vector'])                                   # 雨水、日晒留下的竖向褪色
    paint = nb.mix(paint, (0.05, 0.02, 0.017), nb.math('MULTIPLY', nb.math('SUBTRACT', streak, 0.45), 1.2))
    pt = nb.geo.outputs['Pointiness']
    edge = nb.math('MULTIPLY', nb.math('SUBTRACT', pt, 0.5), 10.0)                           # 板缝、边角
    lowz = nb.math('MULTIPLY', nb.math('SUBTRACT', 0.9, zc), 0.6)                            # 越往下越掉漆
    flake = nb.noise(22, 12, 0.72)
    peel = nb.math('GREATER_THAN', nb.math('ADD', nb.math('ADD', flake, nb.math('MULTIPLY', edge, 0.25), clamp=False), nb.math('MULTIPLY', lowz, 0.2), clamp=False), 0.75)
    rim = nb.math('MULTIPLY', nb.math('GREATER_THAN', nb.math('ADD', nb.math('ADD', flake, nb.math('MULTIPLY', edge, 0.25), clamp=False), nb.math('MULTIPLY', lowz, 0.2), clamp=False), 0.72), nb.math('SUBTRACT', 1.0, peel))
    base = nb.mix(paint, woodc, peel)                                                       # 掉漆处露出发灰的木头
    base = nb.mix(base, (0.2, 0.06, 0.04), nb.math('MULTIPLY', rim, 0.5))                   # 起翘的漆边稍亮
    grime = nb.math('MULTIPLY', nb.math('SUBTRACT', 0.7, zc), 0.6)
    base = nb.mix(base, (0.035, 0.028, 0.022), nb.math('MULTIPLY', grime, 0.7))             # 底下一截泥污
    nb.set('Base Color', base)
    nb.set('Roughness', nb.math('ADD', 0.5, nb.math('MULTIPLY', peel, 0.3)))
    nb.set('Normal', nb.bump(nb.math('ADD', nb.math('MULTIPLY', wood, 0.5), nb.math('MULTIPLY', peel, 0.4), clamp=False), 0.4, 0.002))
    ob = join(P, 'gate_leaf'); ob.data.materials.append(lac)
    uv_unwrap(ob, 0.006); bake_set(ob, 1024, ao_floor=0.45, ao_dist=0.08)
    ob.data.materials[0].name = 'baked_gate'
    preview([ob], 'gate', (0.6, -2.2, 1.5), (0, 0, 1.4), lights=((0.3, -1.0, 1.8, 22.0),))
    export('gate_leaf', [ob])

# ================================================================ 一捆香烛（第 2 天从西厢香烛柜里取出来）
def incense_bundle():
    reset(); rnd = random.Random(8); P = []
    # 六支细红烛，长短粗细略有不同，横着捆在一起（x 方向是烛身）
    for k in range(6):
        r = rnd.uniform(0.0085, 0.0105); L = rnd.uniform(0.25, 0.29)
        yy = (k % 3 - 1) * 0.0195 + rnd.uniform(-0.0015, 0.0015); zz = (k // 3) * 0.018 + r
        bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=L, vertices=20, location=(rnd.uniform(-0.01, 0.01), yy, zz), rotation=(0, math.pi / 2, 0))
        o = bpy.context.active_object
        for v in o.data.vertices: v.co.x += 0.0006 * n3(v.co, 40, k); v.co.y += 0.0006 * n3(v.co, 37, k + 3)
        apply_mod(o, 'BEVEL', width=0.003, segments=2, limit_method='ANGLE'); P.append(o)
    wax = join(P, 'candles'); smooth(wax); wax.data.materials.append(wax_material('wax_b'))
    # 一把香：细竹签，暗红的香身
    S = []
    for k in range(14):
        a = rnd.uniform(0, 2 * math.pi); rr = rnd.uniform(0, 0.012)
        bpy.ops.mesh.primitive_cylinder_add(radius=0.0022, depth=0.32, vertices=6, location=(rnd.uniform(-0.01, 0.01) + 0.03, 0.05 + rr * math.cos(a), 0.022 + rr * math.sin(a)), rotation=(0, math.pi / 2 + rnd.uniform(-0.03, 0.03), rnd.uniform(-0.03, 0.03)))
        S.append(bpy.context.active_object)
    sticks = join(S, 'sticks')
    sm = bpy.data.materials.new('incense_proc'); nb = NB(sm)
    xx = nb.sep(nb.coord.outputs['Object'])[0]
    col = nb.ramp(nb.math('MULTIPLY', nb.math('ADD', xx, 0.16, clamp=False), 3.1), [(0.0, (0.5, 0.38, 0.22)), (0.16, (0.46, 0.35, 0.2)), (0.18, (0.13, 0.035, 0.022)), (1.0, (0.17, 0.045, 0.028))])
    nb.set('Base Color', col); nb.set('Roughness', 0.85); sticks.data.materials.append(sm)
    # 两道红纸腰封
    B = []
    for xb in (-0.06, 0.06):
        bpy.ops.mesh.primitive_cylinder_add(radius=0.034, depth=0.022, vertices=32, end_fill_type='NOTHING', location=(xb, 0.012, 0.019), rotation=(0, math.pi / 2, 0))
        o = bpy.context.active_object; o.scale = (1, 1.45, 0.78); bpy.ops.object.transform_apply(scale=True)
        apply_mod(o, 'SOLIDIFY', thickness=0.0015); B.append(o)        # 薄薄一圈红纸
    band = join(B, 'band')
    pm = bpy.data.materials.new('paper_proc'); nb = NB(pm)
    f2 = nb.noise(60, 6)
    nb.set('Base Color', nb.ramp(f2, [(0.3, (0.32, 0.03, 0.02)), (0.7, (0.42, 0.05, 0.03))])); nb.set('Roughness', 0.9)
    band.data.materials.append(pm)
    ob = join([wax, sticks, band], 'incense_bundle')
    apply_mod(ob, 'SUBSURF', levels=1, subdivision_type='SIMPLE'); smooth(ob)
    uv_unwrap(ob, 0.01); bake_set(ob, 1024, ao_floor=0.45, ao_dist=0.02, ground=True)
    ob.data.materials[0].name = 'baked_incense'
    preview([ob], 'incense_bundle', (0.25, -0.45, 0.28), (0, 0.02, 0.03), lights=((0.15, -0.3, 0.4, 6.0),))
    export('incense_bundle', [ob])

# ================================================================ 通用古铜材质
def bronze_material(name, seed=1, darker=False):
    m = bpy.data.materials.new(name); nb = NB(m)
    fine = nb.noise(95, 7); big = nb.noise(8 + seed % 5, 5)
    c0 = (0.11, 0.082, 0.042) if darker else (0.17, 0.125, 0.062)
    c1 = (0.24, 0.18, 0.092) if darker else (0.33, 0.245, 0.125)
    base = nb.ramp(big, [(0.3, c0), (0.75, c1)])
    pt = nb.geo.outputs['Pointiness']
    dark = nb.math('MULTIPLY', nb.math('SUBTRACT', 0.5, pt), 6.0)
    base = nb.mix(base, (0.035, 0.028, 0.018), nb.math('MULTIPLY', dark, 0.85))             # 凹槽发黑积垢
    patina = nb.math('MULTIPLY', nb.math('SUBTRACT', nb.noise(16 + seed, 4), 0.57), 6.5)
    base = nb.mix(base, (0.10, 0.16, 0.11), nb.math('MULTIPLY', patina, 0.55))              # 岁月铜绿
    shine = nb.math('MULTIPLY', nb.math('SUBTRACT', pt, 0.515), 8.0)
    base = nb.mix(base, (0.56, 0.44, 0.22), nb.math('MULTIPLY', shine, 0.65))               # 常被擦拭的棱边发金
    nb.set('Base Color', base); nb.set('Metallic', 0.8)
    nb.set('Roughness', nb.math('ADD', 0.34, nb.math('MULTIPLY', fine, 0.34)))
    nb.set('Normal', nb.bump(nb.math('ADD', nb.math('MULTIPLY', fine, 0.6), nb.math('MULTIPLY', big, 0.4), clamp=False), 0.24, 0.0012))
    return m

# ================================================================ 寿灯（主角道具：古铜莲座油灯）
def life_lamp():
    reset()
    # 旋转体灯身（高约 0.305m，灯盏半径 0.118m，与原 world.js 尺寸严格对齐）
    prof = [
        (0.0, 0.0), (0.092, 0.0), (0.095, 0.010), (0.088, 0.022), (0.072, 0.030),
        (0.068, 0.040), (0.050, 0.052), (0.028, 0.068), (0.024, 0.095),
        (0.034, 0.118), (0.044, 0.140), (0.042, 0.158), (0.026, 0.178),
        (0.022, 0.212), (0.032, 0.232), (0.052, 0.245), (0.088, 0.264),
        (0.115, 0.286), (0.120, 0.298), (0.115, 0.304), (0.106, 0.300),
        (0.096, 0.284), (0.062, 0.264), (0.025, 0.256), (0.0, 0.255)
    ]
    bm = bmesh.new(); seg = 64; rings = []
    for (rr, z) in prof:
        ring = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            # 底座加一圈 12 瓣浅莲瓣起伏，灯盏边缘带极轻的手工锤打不平整
            petal = (1 + 0.045 * math.cos(12 * a)) if 0.018 <= z <= 0.048 else 1.0
            hand = 1 + 0.010 * n3((math.cos(a), math.sin(a), z * 10), 1.4, 7)
            r2 = rr * petal * hand
            ring.append(bm.verts.new((r2 * math.cos(a), r2 * math.sin(a), z)))
        rings.append(ring)
    for k in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg; bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    body = obj_from_bm('lamp_body', bm)
    # 灯嘴/灯芯铜托（偏 x=+0.026 处，与旧灯芯位置一致）
    bpy.ops.mesh.primitive_cylinder_add(radius=0.013, depth=0.032, vertices=24, location=(0.026, 0.0, 0.285))
    holder = bpy.context.active_object
    apply_mod(holder, 'BEVEL', width=0.0025, segments=2, limit_method='ANGLE')
    ob = join([body, holder], 'life_lamp')
    apply_mod(ob, 'SUBSURF', levels=1); smooth(ob)
    ob.data.materials.append(bronze_material('lamp_bronze', seed=3))
    ob['metal'] = 0.78
    uv_unwrap(ob, 0.012); bake_set(ob, 1024, ao_floor=0.42, ao_dist=0.04, ground=True)
    ob.data.materials[0].name = 'baked_life_lamp'
    ob.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.78

    # 深琥珀油面：低粗糙度微反烛光，绝不发白
    bpy.ops.mesh.primitive_cylinder_add(radius=0.098, depth=0.008, vertices=48, location=(0, 0, 0.289))
    oil = bpy.context.active_object; oil.name = 'oil_pool'; smooth(oil)
    om = bpy.data.materials.new('baked_oil'); om.use_nodes = True
    obp = om.node_tree.nodes['Principled BSDF']
    obp.inputs['Base Color'].default_value = (0.028, 0.015, 0.005, 1)
    obp.inputs['Roughness'].default_value = 0.08
    obp.inputs['Metallic'].default_value = 0.05
    oil.data.materials.append(om)

    # 浸油的棉灯芯（微弯）+ 火苗挂点
    bpy.ops.curve.primitive_bezier_curve_add(location=(0, 0, 0)); cv = bpy.context.active_object
    sp = cv.data.splines[0]; p0, p1 = sp.bezier_points
    p0.co = (0.026, 0, 0.288); p0.handle_left = (0.026, 0, 0.280); p0.handle_right = (0.026, 0, 0.304)
    p1.co = (0.032, 0.002, 0.324); p1.handle_left = (0.028, 0.001, 0.314); p1.handle_right = (0.035, 0.003, 0.330)
    cv.data.bevel_depth = 0.0024; cv.data.bevel_resolution = 3
    activate(cv); bpy.ops.object.convert(target='MESH'); wick = bpy.context.active_object; wick.name = 'wick'
    wm = bpy.data.materials.new('wick'); wm.use_nodes = True
    wp = wm.node_tree.nodes['Principled BSDF']
    wp.inputs['Base Color'].default_value = (0.04, 0.028, 0.018, 1); wp.inputs['Roughness'].default_value = 0.92
    wick.data.materials.append(wm)

    tip = bpy.data.objects.new('flame_tip', None); tip.location = (0.032, 0.002, 0.328); bpy.context.collection.objects.link(tip)
    preview([ob, oil, wick], 'life_lamp', (0.28, -0.45, 0.38), (0, 0, 0.17), lights=((0.03, -0.02, 0.38, 3.0), (0.35, -0.5, 0.55, 16.0)), lens=55)
    export('life_lamp', [ob, oil, wick, tip])

# ================================================================ 供桌铜香炉（三足双耳宣德炉 + 真实香灰 + 三炷香）
def incense_burner():
    reset()
    # 炉身旋转体（口沿外翻、鼓腹收腰，高约 0.11m，半径约 0.105m）
    prof = [
        (0.0, 0.024), (0.052, 0.024), (0.078, 0.034), (0.098, 0.056),
        (0.103, 0.078), (0.095, 0.096), (0.106, 0.108), (0.108, 0.114),
        (0.096, 0.114), (0.088, 0.102), (0.084, 0.072), (0.0, 0.068)
    ]
    bm = bmesh.new(); seg = 56; rings = []
    for (rr, z) in prof:
        rings.append([bm.verts.new((rr * math.cos(2 * math.pi * i / seg) * (1 + 0.008 * n3((math.cos(2 * math.pi * i / seg), math.sin(2 * math.pi * i / seg), z * 12), 1.5, 12)),
                                    rr * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for k in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg; bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    parts = [obj_from_bm('censer_body', bm)]
    # 三只微微外撇的兽足
    for k in range(3):
        a = k * 2 * math.pi / 3 + 0.35
        bpy.ops.mesh.primitive_cone_add(vertices=16, radius1=0.011, radius2=0.019, depth=0.044, location=(math.cos(a) * 0.066, math.sin(a) * 0.066, 0.022))
        leg = bpy.context.active_object
        leg.rotation_euler = (math.sin(a) * 0.16, -math.cos(a) * 0.16, 0)
        parts.append(leg)
    # 两侧冲天桥耳
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.022, minor_radius=0.0065, major_segments=24, minor_segments=12,
                                         location=(sx * 0.104, 0.0, 0.094), rotation=(math.pi / 2, 0, 0))
        parts.append(bpy.context.active_object)
    ob = join(parts, 'incense_burner')
    apply_mod(ob, 'SUBSURF', levels=1); smooth(ob)
    ob.data.materials.append(bronze_material('censer_bronze', seed=9, darker=True))
    ob['metal'] = 0.72
    uv_unwrap(ob, 0.012); bake_set(ob, 1024, ao_floor=0.40, ao_dist=0.035, ground=True)
    ob.data.materials[0].name = 'baked_incense_burner'
    ob.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.72

    # 炉内微隆的灰白色斑驳香灰（高粗糙度、偏暗灰，不会被头顶灯照得像白盘子）
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.088, segments=32, ring_count=16, location=(0, 0, 0.088))
    ash = bpy.context.active_object; ash.name = 'ash_bed'
    ash.scale = (1.0, 1.0, 0.22); bpy.ops.object.transform_apply(scale=True)
    for v in ash.data.vertices:
        v.co.z += 0.004 * n3(v.co, 45, 5)
    smooth(ash)
    am = bpy.data.materials.new('ash_proc'); nb = NB(am)
    n1 = nb.noise(65, 8, 0.7); n2 = nb.noise(18, 5, 0.5)
    col = nb.ramp(n1, [(0.25, (0.14, 0.132, 0.122)), (0.75, (0.28, 0.265, 0.245))])
    col = nb.mix(col, (0.08, 0.075, 0.07), nb.math('MULTIPLY', n2, 0.45))
    nb.set('Base Color', col); nb.set('Roughness', 0.98); nb.set('Normal', nb.bump(n1, 0.45, 0.003))
    ash.data.materials.append(am)
    uv_unwrap(ash, 0.015); bake_set(ash, 512, ao_floor=0.45, ao_dist=0.03)
    ash.data.materials[0].name = 'baked_ash'

    # 三炷立香 + 微弱火星
    S = []; E = []
    for k in range(3):
        dx = (k - 1) * 0.022; tilt = (k - 1) * 0.075
        bpy.ops.mesh.primitive_cylinder_add(radius=0.0024, depth=0.175, vertices=8, location=(dx, 0, 0.185), rotation=(0, tilt, 0))
        S.append(bpy.context.active_object)
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.0032, segments=8, ring_count=6, location=(dx + math.sin(tilt) * 0.088, 0, 0.185 + math.cos(tilt) * 0.088))
        E.append(bpy.context.active_object)
    sticks = join(S, 'sticks'); sm = bpy.data.materials.new('baked_sticks'); sm.use_nodes = True
    sbp = sm.node_tree.nodes['Principled BSDF']; sbp.inputs['Base Color'].default_value = (0.18, 0.065, 0.028, 1); sbp.inputs['Roughness'].default_value = 0.88
    sticks.data.materials.append(sm)
    embers = join(E, 'embers'); em = bpy.data.materials.new('baked_ember'); em.use_nodes = True
    ebp = em.node_tree.nodes['Principled BSDF']; ebp.inputs['Base Color'].default_value = (0.9, 0.22, 0.04, 1)
    ebp.inputs['Emission Color'].default_value = (1.0, 0.30, 0.05, 1); ebp.inputs['Emission Strength'].default_value = 2.6
    embers.data.materials.append(em)

    preview([ob, ash, sticks, embers], 'incense_burner', (0.24, -0.38, 0.28), (0, 0, 0.11), lights=((0.2, -0.35, 0.45, 14.0),), lens=55)
    export('incense_burner', [ob, ash, sticks, embers])

# ================================================================ 旧草编蒲团（细密草绳编织 + 中间跪凹痕迹）
def cushion():
    reset()
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.285, segments=64, ring_count=32, location=(0, 0, 0.072))
    ob = bpy.context.active_object; ob.name = 'cushion'
    ob.scale = (1.0, 1.0, 0.255); bpy.ops.object.transform_apply(scale=True)
    for v in ob.data.vertices:
        r = math.hypot(v.co.x, v.co.y); a = math.atan2(v.co.y, v.co.x)
        if v.co.z < 0.015:
            v.co.z = 0.002 + max(0.0, v.co.z) * 0.2
        else:
            dent = -0.015 * math.exp(-(r / 0.14) ** 2)
            coil = 0.0014 * math.sin(r * 280.0 + a * 2.0)
            wob = 0.0028 * n3((v.co.x * 6, v.co.y * 6, 0.3), 1.4, 21)
            v.co.z += dent + coil + wob
        rad_jit = 1 + 0.015 * n3((math.cos(a), math.sin(a), v.co.z * 8), 2.0, 13)
        v.co.x *= rad_jit; v.co.y *= rad_jit
    smooth(ob)
    m = bpy.data.materials.new('straw_proc'); nb = NB(m)
    co = nb.coord.outputs['Object']
    # 细密草绳圈 + 交叉细草纤维（柔和过渡，不显靶心）
    wav = nb.n.new('ShaderNodeTexWave'); wav.wave_type = 'RINGS'; wav.rings_direction = 'Z'
    wav.inputs['Scale'].default_value = 26.0; wav.inputs['Distortion'].default_value = 4.5; wav.inputs['Detail'].default_value = 6.0
    nb.l.new(co, wav.inputs['Vector'])
    fine = nb.noise(140, 10, 0.72); big = nb.noise(8, 5, 0.55)
    weave = nb.math('ADD', nb.math('MULTIPLY', wav.outputs['Fac'], 0.45), nb.math('MULTIPLY', fine, 0.55))
    base = nb.ramp(weave, [(0.2, (0.12, 0.082, 0.038)), (0.55, (0.185, 0.132, 0.062)), (0.88, (0.24, 0.175, 0.088))])
    base = nb.mix(base, (0.085, 0.058, 0.030), nb.math('MULTIPLY', big, 0.4))
    vec_len = nb.n.new('ShaderNodeVectorMath'); vec_len.operation = 'LENGTH'; nb.l.new(co, vec_len.inputs[0])
    center_wear = nb.math('SUBTRACT', 1.0, nb.math('MULTIPLY', vec_len.outputs['Value'], 4.0))
    base = nb.mix(base, (0.068, 0.046, 0.024), nb.math('MULTIPLY', center_wear, 0.5))
    nb.set('Base Color', base)
    nb.set('Roughness', nb.math('ADD', 0.84, nb.math('MULTIPLY', fine, 0.15)))
    nb.set('Normal', nb.bump(nb.math('ADD', nb.math('MULTIPLY', wav.outputs['Fac'], 0.5), nb.math('MULTIPLY', fine, 0.75), clamp=False), 0.55, 0.003))
    ob.data.materials.append(m)
    uv_unwrap(ob, 0.012); bake_set(ob, 1024, ao_floor=0.48, ao_dist=0.05, ground=True)
    ob.data.materials[0].name = 'baked_cushion'
    preview([ob], 'cushion', (0.45, -0.65, 0.48), (0, 0, 0.06), lights=((0.3, -0.4, 0.6, 18.0),), lens=50)
    export('cushion', [ob])

# ================================================================ 通用老榆木材质
def old_wood_material(name, seed=1, dark=False):
    m = bpy.data.materials.new(name); nb = NB(m)
    co = nb.coord.outputs['Object']
    mp = nb.n.new('ShaderNodeMapping'); nb.l.new(co, mp.inputs['Vector']); mp.inputs['Scale'].default_value = (1.5, 10.0, 10.0)
    grain = nb.noise(6 + seed % 3, 8, 0.65, vec=mp.outputs['Vector'])
    big = nb.noise(3.5, 5, 0.55); fine = nb.noise(75, 7, 0.6)
    c0 = (0.048, 0.026, 0.014) if dark else (0.10, 0.055, 0.026)
    c1 = (0.115, 0.065, 0.032) if dark else (0.21, 0.125, 0.058)
    base = nb.ramp(grain, [(0.25, c0), (0.78, c1)])
    base = nb.mix(base, (0.035, 0.020, 0.012), nb.math('MULTIPLY', big, 0.35))
    pt = nb.geo.outputs['Pointiness']
    wear = nb.math('MULTIPLY', nb.math('SUBTRACT', pt, 0.51), 12.0)
    base = nb.mix(base, (0.28, 0.18, 0.09), nb.math('MULTIPLY', wear, 0.45))
    up = nb.math('MULTIPLY', nb.math('SUBTRACT', nb.sep(nb.geo.outputs['Normal'])[2], 0.72), 3.5)
    base = nb.mix(base, (0.30, 0.27, 0.23), nb.math('MULTIPLY', up, 0.38))                   # 顶面浮灰
    nb.set('Base Color', base)
    nb.set('Roughness', nb.math('ADD', 0.58, nb.math('MULTIPLY', fine, 0.28)))
    nb.set('Normal', nb.bump(nb.math('ADD', nb.math('MULTIPLY', grain, 0.7), nb.math('MULTIPLY', fine, 0.3), clamp=False), 0.32, 0.002))
    return m

# ================================================================ 老包铜木箱（画像箱 / 祖父木箱 / 阁楼小木箱共用，箱盖单独命名方便动画开合）
def wood_chest():
    reset()
    W, D, H = 0.80, 0.50, 0.48
    # 箱身 + 底座压条 + 四角铜包边 + 提手
    body_parts = []
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, H / 2))
    c = bpy.context.active_object; c.scale = (W, D, H); bpy.ops.object.transform_apply(scale=True)
    apply_mod(c, 'BEVEL', width=0.012, segments=2, limit_method='ANGLE'); body_parts.append(c)
    # 底部四脚裙座
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.025))
    b = bpy.context.active_object; b.scale = (W + 0.02, D + 0.02, 0.05); bpy.ops.object.transform_apply(scale=True)
    apply_mod(b, 'BEVEL', width=0.006, segments=2, limit_method='ANGLE'); body_parts.append(b)
    # 两条加强木楞
    for sx in (-0.26, 0.26):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(sx, 0, H / 2))
        s = bpy.context.active_object; s.scale = (0.045, D + 0.014, H - 0.04); bpy.ops.object.transform_apply(scale=True)
        apply_mod(s, 'BEVEL', width=0.004, segments=1, limit_method='ANGLE'); body_parts.append(s)
    # 四角铜包角 + 前面铜锁牌
    brass_parts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            for sz in (0.07, H - 0.05):
                bpy.ops.mesh.primitive_cube_add(size=1, location=(sx * (W / 2 - 0.015), sy * (D / 2 - 0.015), sz))
                p = bpy.context.active_object; p.scale = (0.055, 0.055, 0.055); bpy.ops.object.transform_apply(scale=True)
                apply_mod(p, 'BEVEL', width=0.003, segments=1, limit_method='ANGLE'); brass_parts.append(p)
    # 锁牌（在 -y 前面）
    bpy.ops.mesh.primitive_cylinder_add(radius=0.055, depth=0.012, vertices=24, location=(0, -D / 2 - 0.004, H - 0.06), rotation=(math.pi / 2, 0, 0))
    brass_parts.append(bpy.context.active_object)
    # 两侧铜拉环
    for sx in (-1, 1):
        bpy.ops.mesh.primitive_torus_add(major_radius=0.036, minor_radius=0.006, major_segments=20, minor_segments=10,
                                         location=(sx * (W / 2 + 0.012), 0, H * 0.62), rotation=(0, math.pi / 2, 0))
        brass_parts.append(bpy.context.active_object)

    wm = old_wood_material('chest_wood', seed=4); bm = bronze_material('chest_brass', seed=2)
    b_wood = join(body_parts, 'chest_wood_p'); b_wood.data.materials.append(wm)
    b_metal = join(brass_parts, 'chest_metal_p'); b_metal.data.materials.append(bm)
    chest_body = join([b_wood, b_metal], 'chest_body')
    smooth(chest_body); uv_unwrap(chest_body, 0.01)
    bake_set(chest_body, 1024, ao_floor=0.42, ao_dist=0.08, ground=True)
    chest_body.data.materials[0].name = 'baked_chest_body'

    # 箱盖（单独物体，原点设在后缘铰链 (0, +D/2, H) 处，方便绕 X 轴掀开）
    lid_parts = []
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, H + 0.035))
    ld = bpy.context.active_object; ld.scale = (W + 0.025, D + 0.025, 0.07); bpy.ops.object.transform_apply(scale=True)
    apply_mod(ld, 'BEVEL', width=0.012, segments=2, limit_method='ANGLE'); lid_parts.append(ld)
    lid_brass = []
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, -D / 2 - 0.015, H + 0.005))
    hp = bpy.context.active_object; hp.scale = (0.035, 0.012, 0.075); bpy.ops.object.transform_apply(scale=True)
    lid_brass.append(hp)
    lw = join(lid_parts, 'lid_w'); lw.data.materials.append(old_wood_material('lid_wood', seed=5))
    lm = join(lid_brass, 'lid_m'); lm.data.materials.append(bronze_material('lid_brass', seed=6))
    chest_lid = join([lw, lm], 'chest_lid')
    # 把原点挪到后方铰链处 (0, +D/2, H)
    for v in chest_lid.data.vertices:
        v.co.y -= D / 2; v.co.z -= H
    chest_lid.location = (0, D / 2, H)
    smooth(chest_lid); uv_unwrap(chest_lid, 0.012)
    bake_set(chest_lid, 512, ao_floor=0.45, ao_dist=0.05)
    chest_lid.data.materials[0].name = 'baked_chest_lid'

    preview([chest_body, chest_lid], 'wood_chest', (0.75, -1.15, 0.72), (0, 0, 0.26), lights=((0.4, -0.8, 0.9, 30.0),), lens=50)
    export('wood_chest', [chest_body, chest_lid])

# ================================================================ 阁楼粗陶灰罐（装满十二年灯芯灰）
def ash_jar():
    reset()
    prof = [
        (0.0, 0.0), (0.095, 0.0), (0.105, 0.025), (0.138, 0.095),
        (0.152, 0.165), (0.145, 0.225), (0.118, 0.268), (0.126, 0.292),
        (0.130, 0.304), (0.116, 0.306), (0.106, 0.275), (0.112, 0.235), (0.0, 0.220)
    ]
    bm = bmesh.new(); seg = 48; rings = []
    for (rr, z) in prof:
        rings.append([bm.verts.new((rr * math.cos(2 * math.pi * i / seg) * (1 + 0.015 * n3((math.cos(2 * math.pi * i / seg), math.sin(2 * math.pi * i / seg), z * 14), 1.5, 19)),
                                    rr * math.sin(2 * math.pi * i / seg), z)) for i in range(seg)])
    for k in range(len(rings) - 1):
        for i in range(seg):
            j = (i + 1) % seg; bm.faces.new((rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]))
    bm.faces.new(list(reversed(rings[0]))); bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm('ash_jar', bm)
    apply_mod(ob, 'SUBSURF', levels=1); smooth(ob)
    # 粗陶土质感：手拉坯横纹 + 烟熏暗斑
    m = bpy.data.materials.new('clay_proc'); nb = NB(m)
    co = nb.coord.outputs['Object']
    wav = nb.n.new('ShaderNodeTexWave'); wav.wave_type = 'BANDS'; wav.bands_direction = 'Z'
    wav.inputs['Scale'].default_value = 18.0; wav.inputs['Distortion'].default_value = 2.0
    nb.l.new(co, wav.inputs['Vector'])
    big = nb.noise(9, 6, 0.6); fine = nb.noise(90, 8, 0.7)
    base = nb.ramp(big, [(0.25, (0.11, 0.082, 0.062)), (0.75, (0.23, 0.175, 0.130))])
    base = nb.mix(base, (0.055, 0.045, 0.038), nb.math('MULTIPLY', nb.noise(5, 4), 0.45))
    nb.set('Base Color', base)
    nb.set('Roughness', nb.math('ADD', 0.76, nb.math('MULTIPLY', fine, 0.2)))
    nb.set('Normal', nb.bump(nb.math('ADD', nb.math('MULTIPLY', wav.outputs['Fac'], 0.45), nb.math('MULTIPLY', fine, 0.6), clamp=False), 0.35, 0.0025))
    ob.data.materials.append(m)
    uv_unwrap(ob, 0.012); bake_set(ob, 512, ao_floor=0.42, ao_dist=0.05, ground=True)
    ob.data.materials[0].name = 'baked_ash_jar'
    # 罐口黑灰灯芯灰堆
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.108, segments=24, ring_count=12, location=(0, 0, 0.268))
    ash = bpy.context.active_object; ash.name = 'wick_ash'
    ash.scale = (1.0, 1.0, 0.28); bpy.ops.object.transform_apply(scale=True)
    for v in ash.data.vertices: v.co.z += 0.005 * n3(v.co, 55, 8)
    smooth(ash)
    am = bpy.data.materials.new('baked_wick_ash'); am.use_nodes = True
    abp = am.node_tree.nodes['Principled BSDF']; abp.inputs['Base Color'].default_value = (0.075, 0.070, 0.065, 1); abp.inputs['Roughness'].default_value = 0.98
    ash.data.materials.append(am)
    preview([ob, ash], 'ash_jar', (0.35, -0.52, 0.36), (0, 0, 0.16), lights=((0.25, -0.4, 0.5, 16.0),), lens=55)
    export('ash_jar', [ob, ash])

# ================================================================ 阁楼旧棉袄（折叠好的七岁孩童暗靛蓝粗布棉袄）
def folded_coat():
    reset()
    parts = []
    # 主体折叠棉袄（Catmull-Clark 蓬松柔边 + 领口暗红滚边与三枚小盘扣）
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0.045))
    ob = bpy.context.active_object; ob.scale = (0.44, 0.30, 0.082); bpy.ops.object.transform_apply(scale=True)
    apply_mod(ob, 'BEVEL', width=0.024, segments=3, limit_method='ANGLE')
    apply_mod(ob, 'SUBSURF', levels=2)
    for v in ob.data.vertices:
        v.co.z += 0.004 * math.sin(v.co.x * 24.0 + v.co.y * 6.0) + 0.003 * n3(v.co, 16, 31)
    parts.append(ob)
    # 折在上面的小袖子
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.05, -0.02, 0.095), rotation=(0, 0, 0.14))
    sl = bpy.context.active_object; sl.scale = (0.31, 0.11, 0.036); bpy.ops.object.transform_apply(scale=True)
    apply_mod(sl, 'BEVEL', width=0.014, segments=2, limit_method='ANGLE')
    apply_mod(sl, 'SUBSURF', levels=1)
    parts.append(sl)
    # 前襟三枚小盘扣
    for k in range(3):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.009, segments=12, ring_count=8, location=(-0.10, -0.06 + k * 0.06, 0.088))
        btn = bpy.context.active_object; btn.scale = (1.6, 0.7, 0.5); bpy.ops.object.transform_apply(scale=True)
        parts.append(btn)
    coat = join(parts, 'folded_coat'); smooth(coat)
    m = bpy.data.materials.new('cloth_proc'); nb = NB(m)
    co = nb.coord.outputs['Object']
    fine = nb.noise(160, 8, 0.7); fold = nb.noise(12, 5, 0.55)
    base = nb.ramp(fold, [(0.25, (0.065, 0.072, 0.098)), (0.75, (0.125, 0.138, 0.172))])     # 洗旧的靛蓝土布
    base = nb.mix(base, (0.19, 0.165, 0.135), nb.math('MULTIPLY', nb.noise(24, 5), 0.22))      # 岁月的泛黄和浮尘
    nb.set('Base Color', base); nb.set('Roughness', 0.94); nb.set('Normal', nb.bump(fine, 0.35, 0.002))
    coat.data.materials.append(m)
    uv_unwrap(coat, 0.015); bake_set(coat, 512, ao_floor=0.45, ao_dist=0.04, ground=True)
    coat.data.materials[0].name = 'baked_folded_coat'
    preview([coat], 'folded_coat', (0.38, -0.50, 0.38), (0, 0, 0.05), lights=((0.2, -0.3, 0.5, 16.0),), lens=55)
    export('folded_coat', [coat])

# ================================================================ 墙里北斗木匣（正面真正浮雕出北斗七星铜钉与星线）
def beidou_box():
    reset()
    W, D, H = 0.50, 0.25, 0.45
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
    box = bpy.context.active_object; box.scale = (W, D, H); bpy.ops.object.transform_apply(scale=True)
    apply_mod(box, 'BEVEL', width=0.012, segments=2, limit_method='ANGLE')
    # 正面（Blender 的 +y 对应游戏内朝 -z 看向内间的那一面，两侧都刻上确保绝对看得见）
    stars_2d = [(-0.15, 0.08), (-0.09, 0.10), (-0.03, 0.07), (0.03, 0.03), (0.05, -0.05), (0.14, -0.06), (0.16, 0.02)]
    brass_parts = []
    for fy in (-1, 1):
        y = fy * (D / 2 + 0.003)
        # 外边框
        for (cx, cz, sx, sz) in ((0, H / 2 - 0.025, W - 0.05, 0.012), (0, -H / 2 + 0.025, W - 0.05, 0.012),
                                 (-W / 2 + 0.025, 0, 0.012, H - 0.05), (W / 2 - 0.025, 0, 0.012, H - 0.05)):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(cx, y, cz))
            fr = bpy.context.active_object; fr.scale = (sx, 0.008, sz); bpy.ops.object.transform_apply(scale=True)
            brass_parts.append(fr)
        # 北斗七星铜星钉 + 细连线
        for (sx, sz) in stars_2d:
            bpy.ops.mesh.primitive_uv_sphere_add(radius=0.012, segments=14, ring_count=8, location=(sx, y + fy * 0.003, sz))
            st = bpy.context.active_object; st.scale = (1, 0.45, 1); bpy.ops.object.transform_apply(scale=True)
            brass_parts.append(st)
        for i in range(len(stars_2d) - 1):
            x0, z0 = stars_2d[i]; x1, z1 = stars_2d[i + 1]
            L = math.hypot(x1 - x0, z1 - z0); ang = math.atan2(z1 - z0, x1 - x0)
            bpy.ops.mesh.primitive_cube_add(size=1, location=((x0 + x1) / 2, y, (z0 + z1) / 2), rotation=(0, -ang, 0))
            ln = bpy.context.active_object; ln.scale = (L, 0.006, 0.005); bpy.ops.object.transform_apply(scale=True)
            brass_parts.append(ln)
    box.data.materials.append(old_wood_material('bd_wood', seed=11, dark=True))
    br = join(brass_parts, 'bd_stars'); br.data.materials.append(bronze_material('bd_brass', seed=7))
    ob = join([box, br], 'beidou_box'); smooth(ob)
    uv_unwrap(ob, 0.012); bake_set(ob, 512, ao_floor=0.45, ao_dist=0.04)
    ob.data.materials[0].name = 'baked_beidou_box'
    preview([ob], 'beidou_box', (0.2, -0.75, 0.1), (0, 0, 0), lights=((0.2, -0.6, 0.35, 18.0),), lens=50)
    export('beidou_box', [ob])

# ================================================================ 前堂正中挂墙青铜八卦老铜镜（镜面乌沉模糊、照不出鬼魂人影）
def wall_mirror():
    reset()
    R_out = 0.44; R_in = 0.34
    # 1. 深色老木圆形挂框底座 + 顶部铜挂环
    wood_parts = []
    bpy.ops.mesh.primitive_cylinder_add(radius=R_out + 0.045, depth=0.042, vertices=64, location=(0, 0.012, 0), rotation=(math.pi / 2, 0, 0))
    back = bpy.context.active_object
    apply_mod(back, 'BEVEL', width=0.008, segments=3, limit_method='ANGLE')
    wood_parts.append(back)
    # 顶部挂耳木座
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0.012, R_out + 0.055))
    ear = bpy.context.active_object; ear.scale = (0.11, 0.036, 0.06); bpy.ops.object.transform_apply(scale=True)
    apply_mod(ear, 'BEVEL', width=0.008, segments=2, limit_method='ANGLE')
    wood_parts.append(ear)

    # 2. 青铜镜框（外圈厚棱 + 内圈凸弦 + 八卦三爻浮雕 + 顶部铜吊环）
    bronze_parts = []
    bpy.ops.mesh.primitive_torus_add(major_radius=R_out - 0.015, minor_radius=0.026, major_segments=64, minor_segments=16,
                                     location=(0, -0.012, 0), rotation=(math.pi / 2, 0, 0))
    bronze_parts.append(bpy.context.active_object)
    bpy.ops.mesh.primitive_torus_add(major_radius=R_in + 0.006, minor_radius=0.016, major_segments=64, minor_segments=14,
                                     location=(0, -0.016, 0), rotation=(math.pi / 2, 0, 0))
    bronze_parts.append(bpy.context.active_object)
    # 镜圈环形底盘（八卦浮雕所在的铜圈）
    bpy.ops.mesh.primitive_cylinder_add(radius=R_out - 0.01, depth=0.022, vertices=64, location=(0, -0.004, 0), rotation=(math.pi / 2, 0, 0))
    bronze_parts.append(bpy.context.active_object)
    # 八卦三爻浮雕（先天八卦：乾坤震巽坎离艮兑，8个方位每组3道铜条）
    trigrams = [
        (1, 1, 1), (0, 1, 1), (1, 0, 1), (0, 0, 1),
        (0, 0, 0), (1, 0, 0), (0, 1, 0), (1, 1, 0),
    ]
    for idx, bits in enumerate(trigrams):
        ang = idx * math.pi / 4.0
        for row, solid in enumerate(bits):
            rr = R_in + 0.030 + row * 0.018
            if solid:
                bpy.ops.mesh.primitive_cube_add(size=1, location=(math.sin(ang) * rr, -0.020, math.cos(ang) * rr), rotation=(0, ang, 0))
                bar = bpy.context.active_object; bar.scale = (0.095, 0.010, 0.009); bpy.ops.object.transform_apply(scale=True)
                bronze_parts.append(bar)
            else:
                for side in (-1, 1):
                    tx = math.sin(ang) * rr + math.cos(ang) * side * 0.029
                    tz = math.cos(ang) * rr - math.sin(ang) * side * 0.029
                    bpy.ops.mesh.primitive_cube_add(size=1, location=(tx, -0.020, tz), rotation=(0, ang, 0))
                    bar = bpy.context.active_object; bar.scale = (0.036, 0.010, 0.009); bpy.ops.object.transform_apply(scale=True)
                    bronze_parts.append(bar)
    # 八个方位间小铜乳钉
    for idx in range(8):
        ang = (idx + 0.5) * math.pi / 4.0; rr = (R_in + R_out) * 0.5
        bpy.ops.mesh.primitive_uv_sphere_add(radius=0.011, segments=12, ring_count=8, location=(math.sin(ang) * rr, -0.021, math.cos(ang) * rr))
        st = bpy.context.active_object; st.scale = (1, 0.5, 1); bpy.ops.object.transform_apply(scale=True)
        bronze_parts.append(st)
    # 顶部铜挂环
    bpy.ops.mesh.primitive_torus_add(major_radius=0.042, minor_radius=0.008, major_segments=24, minor_segments=10,
                                     location=(0, 0.002, R_out + 0.095), rotation=(math.pi / 2, 0, 0))
    bronze_parts.append(bpy.context.active_object)

    w_ob = join(wood_parts, 'mirror_wood'); w_ob.data.materials.append(old_wood_material('mirror_wood_m', seed=13, dark=True))
    b_ob = join(bronze_parts, 'mirror_bronze'); b_ob.data.materials.append(bronze_material('mirror_bronze_m', seed=5))
    frame = join([w_ob, b_ob], 'mirror_frame'); smooth(frame)
    uv_unwrap(frame, 0.008); bake_set(frame, 1024, ao_floor=0.40, ao_dist=0.05)
    frame.data.materials[0].name = 'baked_wall_mirror_frame'
    frame.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.62

    # 3. 镜面：微凸乌黑氧化铜镜面（边缘锈斑浓重、中间幽暗浑浊，反光却空无一人）
    bpy.ops.mesh.primitive_uv_sphere_add(radius=R_in + 0.002, segments=48, ring_count=20, location=(0, -0.015, 0))
    face = bpy.context.active_object; face.name = 'mirror_surface'
    face.scale = (1.0, 0.045, 1.0); bpy.ops.object.transform_apply(scale=True)
    smooth(face)
    mm = bpy.data.materials.new('mirror_surf_proc'); nb = NB(mm)
    co = nb.coord.outputs['Object']
    n1 = nb.noise(6.5, 6, 0.62); n2 = nb.noise(28, 7, 0.65)
    # 径向距离：边缘锈得发暗发绿，中心是幽深乌青铜灰（绝不照出人脸）
    rad = nb.n.new('ShaderNodeVectorMath'); rad.operation = 'LENGTH'; nb.l.new(co, rad.inputs[0])
    edge = nb.math('POWER', nb.math('MULTIPLY', rad.outputs['Value'], 2.8), 1.8)
    base = nb.ramp(n1, [(0.2, (0.045, 0.044, 0.036)), (0.75, (0.115, 0.102, 0.074))])
    base = nb.mix(base, (0.022, 0.028, 0.020), nb.math('MULTIPLY', edge, 0.85))
    # 淡淡的水银/铜氧化雾斑
    fog = nb.math('MULTIPLY', nb.math('SUBTRACT', n2, 0.45), 1.6)
    base = nb.mix(base, (0.16, 0.145, 0.105), nb.math('MULTIPLY', fog, 0.28))
    nb.set('Base Color', base); nb.set('Metallic', 0.88)
    nb.set('Roughness', nb.math('ADD', 0.22, nb.math('ADD', nb.math('MULTIPLY', edge, 0.45), nb.math('MULTIPLY', n2, 0.22))))
    nb.set('Normal', nb.bump(n2, 0.08, 0.0006))
    face.data.materials.append(mm); face['metal'] = 0.88
    uv_unwrap(face, 0.012); bake_set(face, 512, ao_floor=0.65, ao_dist=0.03)
    face.data.materials[0].name = 'baked_wall_mirror_face'
    face.data.materials[0].node_tree.nodes['Principled BSDF'].inputs['Metallic'].default_value = 0.88

    preview([frame, face], 'wall_mirror', (0.25, -1.25, 0.08), (0, 0, 0), lights=((0.35, -0.85, 0.35, 28.0), (-0.4, -0.8, -0.2, 12.0)), lens=50)
    export('wall_mirror', [frame, face])

ALL = {'candles': candles, 'incense': incense_bundle, 'candlestick': candlestick, 'tablets': tablets, 'gate': gate,
       'life_lamp': life_lamp, 'incense_burner': incense_burner, 'cushion': cushion,
       'wood_chest': wood_chest, 'ash_jar': ash_jar, 'folded_coat': folded_coat, 'beidou_box': beidou_box,
       'wall_mirror': wall_mirror}
ONLY = os.environ.get('ONLY', '')
for k, fn in ALL.items():
    if ONLY and k not in ONLY.split(','): continue
    try: fn()
    except Exception as e:
        import traceback; traceback.print_exc(); print('失败', k, e)
