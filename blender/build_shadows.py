# 家人的影子：在 Blender 里用 metaball 捏出人形（侧面），摆好各种动作，渲成纯黑剪影 PNG。
# 游戏里把剪影贴在墙上、糊一点边，就是墙上的影子；换帧就能“动”起来（剪灯芯、端着灯芯走过去……）。
# 家人从不以真人出现，只有影子。
# 用法：/Applications/Blender.app/Contents/MacOS/Blender -b -P blender/build_shadows.py -- <输出目录>
import bpy, math, sys, os
from mathutils import Vector

OUT = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp/shadows'
os.makedirs(OUT, exist_ok=True)
RES = 640

# 身体尺寸（米）：大腿、小腿、躯干、脖子、头半径、上臂、前臂、四肢粗、躯干粗、画框边长
DIM = {
    'man':   dict(th=0.46, sh=0.45, to=0.56, ne=0.07, hr=0.122, ua=0.31, fa=0.29, lr=0.074, tr=0.215, frame=2.1),
    'woman': dict(th=0.42, sh=0.41, to=0.50, ne=0.07, hr=0.112, ua=0.28, fa=0.26, lr=0.06, tr=0.175, frame=2.0),
    'old':   dict(th=0.42, sh=0.41, to=0.50, ne=0.06, hr=0.115, ua=0.29, fa=0.27, lr=0.06, tr=0.185, frame=2.0),
    'child': dict(th=0.27, sh=0.27, to=0.34, ne=0.05, hr=0.128, ua=0.19, fa=0.17, lr=0.064, tr=0.16, frame=1.4),
}

# 动作：躯干前倾 lean、头前探 head、前腿/后腿（髋角, 膝弯）、近手/远手（肩角, 肘弯）。角度单位：度，0 = 竖直向下，正 = 向前
POSES = {
    'stand':  dict(lean=3,  head=5,  fl=(3, 0),   bl=(-3, 0),  na=(6, 8),    fa=(-4, 6)),
    'walk1':  dict(lean=6,  head=6,  fl=(22, 6),  bl=(-18, 14), na=(-18, 10), fa=(20, 20)),
    'walk2':  dict(lean=6,  head=6,  fl=(-8, 25), bl=(10, 3),  na=(16, 22),  fa=(-14, 8)),
    'reach':  dict(lean=14, head=12, fl=(10, 4),  bl=(-10, 6), na=(72, 22),  fa=(10, 30)),
    'snip_open':  dict(lean=16, head=18, fl=(10, 4), bl=(-10, 6), na=(64, 40), fa=(58, 58), sc=1),
    'snip_close': dict(lean=16, head=18, fl=(10, 4), bl=(-10, 6), na=(64, 42), fa=(58, 60), sc=0),
    'carry':  dict(lean=8,  head=8,  fl=(16, 8),  bl=(-14, 12), na=(58, 40),  fa=(-6, 10), wick=1),
    'attach': dict(lean=18, head=16, fl=(10, 4),  bl=(-10, 6), na=(70, 34),  fa=(62, 50), wick=1),
    'bow':    dict(lean=34, head=20, fl=(4, 0),   bl=(-4, 0),  na=(52, 80),  fa=(50, 84)),
    'kneel':  dict(lean=4,  head=10, kneel=1,     na=(40, 96),  fa=(38, 100)),
    'kneel_cut': dict(lean=10, head=14, kneel=1,  na=(66, 30),  fa=(60, 56), sc=1),
    'sit':    dict(lean=6,  head=8,  sit=1,       na=(30, 60),  fa=(26, 64)),
    'peek':   dict(lean=4,  head=4,  fl=(3, 0),   bl=(-3, 0),  na=(40, 70),  fa=(38, 74)),
}
WHO = {
    'old':   ['stand', 'walk1', 'walk2', 'bow', 'reach', 'snip_open', 'snip_close', 'sit', 'kneel'],
    'man':   ['stand', 'walk1', 'walk2', 'reach', 'snip_open', 'snip_close', 'carry', 'attach', 'kneel'],
    'woman': ['stand', 'walk1', 'walk2', 'reach', 'snip_open', 'snip_close', 'carry', 'attach', 'kneel', 'kneel_cut'],
    'child': ['stand', 'walk1', 'walk2', 'reach', 'snip_open', 'snip_close', 'carry', 'attach', 'peek'],
}
# 祖父的“人设”：佝偻
HUNCH = {'old': 26, 'man': 0, 'woman': 0, 'child': 0}

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_WORKBENCH'
    sh = sc.display.shading; sh.light = 'FLAT'; sh.color_type = 'SINGLE'; sh.single_color = (0, 0, 0)
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = RES
    sc.view_settings.view_transform = 'Standard'

def d2(a):
    r = math.radians(a); return Vector((math.sin(r), 0, -math.cos(r)))   # 0 = 向下，正 = 向前（+x）

class Fig:
    def __init__(self):
        self.mb = bpy.data.metaballs.new('fig'); self.mb.resolution = 0.012; self.mb.threshold = 0.6
        self.meshes = []
    def ball(self, p, r, sx=1, sy=1, sz=1):
        e = self.mb.elements.new(); e.type = 'ELLIPSOID'; e.co = p; e.radius = r; e.size_x, e.size_y, e.size_z = sx, sy, sz
    def cap(self, a, b, r0, r1=None):
        r1 = r0 if r1 is None else r1; n = max(2, int((b - a).length / (min(r0, r1) * 0.6)))
        for i in range(n + 1):
            t = i / n; self.ball(a.lerp(b, t), r0 + (r1 - r0) * t)
    def robe(self, a, b, r0, r1):
        n = max(3, int((b - a).length / 0.022))
        for i in range(n + 1):
            t = i / n; self.ball(a.lerp(b, t), r0 + (r1 - r0) * t, 1, 1, 0.35)
    def stick(self, a, b, r):     # 硬的细东西（拐杖、剪刀、灯芯）用网格，不融进身体
        d = b - a; bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=d.length, location=(a + b) / 2)
        o = bpy.context.active_object; o.rotation_euler = d.to_track_quat('Z', 'Y').to_euler(); self.meshes.append(o)
    def done(self):
        o = bpy.data.objects.new('fig', self.mb); bpy.context.collection.objects.link(o)
        return o

def build(kind, pose):
    D = DIM[kind]; P = POSES[pose]; f = Fig()
    hip = Vector((0, 0, 0))
    lean = P['lean'] + HUNCH[kind] * (0.6 if pose in ('stand', 'walk1', 'walk2', 'peek') else 0.35)
    # 腿
    legs = []
    if P.get('kneel'):
        k1 = hip + d2(8) * D['th']; f1 = k1 + d2(-88) * D['sh']        # 跪：小腿平贴地面往后
        legs = [(k1, f1), (k1 + Vector((0, 0.05, 0)), f1 + Vector((0, 0.05, 0)))]
    elif P.get('sit'):
        k1 = hip + d2(84) * D['th']; f1 = k1 + d2(4) * D['sh']
        legs = [(k1, f1), (k1, f1)]
    else:
        for (ha, kb) in (P['fl'], P['bl']):
            k = hip + d2(ha) * D['th']; ft = k + d2(ha - kb) * D['sh']; legs.append((k, ft))
    # 躯干、头
    up = Vector((math.sin(math.radians(lean)), 0, math.cos(math.radians(lean))))
    chest = hip + up * D['to']
    hu = Vector((math.sin(math.radians(lean + P['head'])), 0, math.cos(math.radians(lean + P['head']))))
    neck = chest + hu * D['ne']; head = neck + hu * D['hr'] * 1.05
    sh_ = chest - up * 0.04
    if kind == 'old': f.ball(chest - up * 0.1 - Vector((0.05, 0, 0)), D['tr'] * 1.1)   # 驼起来的背
    # 衣服 + 身体
    if kind in ('man', 'old'):     # 长衫：一直到脚踝，下摆略散开
        f.cap(hip + up * 0.05, chest, D['tr'] * 1.05, D['tr'] * (1.15 if kind == 'man' else 0.95))
        feet = [l[1] for l in legs]; ank = (feet[0] + feet[1]) / 2 + Vector((0, 0, 0.1))
        f.robe(hip, ank, D['tr'] * 1.0, D['tr'] * 1.3 if not P.get('kneel') else D['tr'] * 1.05)
    elif kind == 'woman':          # 袄裙：上身短袄，腰收，裙子往下散开
        f.cap(hip + up * 0.12, chest, D['tr'] * 0.85, D['tr'] * 1.0)
        f.ball(hip + up * 0.1, D['tr'] * 1.1, 1.2, 1, 0.8)
        feet = [l[1] for l in legs]; ank = (feet[0] + feet[1]) / 2 + Vector((0, 0, 0.06))
        f.robe(hip, ank, D['tr'] * 1.0, D['tr'] * 1.55 if not P.get('kneel') else D['tr'] * 1.15)
    else:                          # 孩子：短袄 + 裤腿
        f.cap(hip, chest, D['tr'] * 1.1, D['tr'] * 1.05)
    for (k, ft) in legs:
        f.cap(hip, k, D['lr'] * 1.15, D['lr']); f.cap(k, ft, D['lr'], D['lr'] * 0.8)
        f.ball(ft + Vector((0.05 if not P.get('kneel') else -0.03, 0, 0.0)), D['lr'] * 1.1, 1.6, 1, 0.7)   # 鞋
    f.cap(chest, neck, D['hr'] * 0.45)
    f.ball(head, D['hr'] * 1.1, 1.0, 1, 1.12)                                                               # 头
    hd = Vector((math.cos(math.radians(lean + P['head'])), 0, -math.sin(math.radians(lean + P['head']))))   # 脸朝的方向
    f.ball(head + hd * D['hr'] * 0.85 - hu * D['hr'] * 0.15, D['hr'] * 0.28)                                # 鼻
    if kind == 'old':
        f.ball(head + hu * D['hr'] * 0.55, D['hr'] * 1.05, 1.05, 1, 0.55)                                   # 瓜皮帽
        f.ball(head + hu * D['hr'] * 1.05, D['hr'] * 0.25)                                                  # 帽顶的结
        b0 = head + hd * D['hr'] * 0.55 - hu * D['hr'] * 0.7
        f.cap(b0, b0 + hd * 0.09 - hu * 0.26, D['hr'] * 0.5, D['hr'] * 0.1)                                # 山羊胡
    if kind == 'man':
        f.ball(head + hu * D['hr'] * 0.6 - hd * D['hr'] * 0.1, D['hr'] * 1.02, 1.05, 1, 0.5)               # 头巾/帽
    if kind == 'woman':
        f.ball(head - hd * D['hr'] * 0.95 + hu * D['hr'] * 0.25, D['hr'] * 0.55)                            # 脑后的发髻
        f.stick(head - hd * D['hr'] * 1.2 + hu * D['hr'] * 0.3, head - hd * D['hr'] * 0.6 + hu * D['hr'] * 0.55, 0.006)   # 发簪
    if kind == 'child':
        f.ball(head + hu * D['hr'] * 0.95 - hd * D['hr'] * 0.12, D['hr'] * 0.46)                            # 两个小鬏鬏
        f.ball(head + hu * D['hr'] * 1.12 - hd * D['hr'] * 0.18, D['hr'] * 0.3)
    # 手臂
    hands = []
    for (a, e) in (P['na'], P['fa']):
        el = sh_ + d2(a) * D['ua']; hn = el + d2(a + e) * D['fa']
        f.cap(sh_, el, D['lr'] * 1.05, D['lr'] * 0.95); f.cap(el, hn, D['lr'] * 0.9, D['lr'] * 0.75)
        f.ball(hn, D['lr'] * 1.0); hands.append((el, hn))
    hn = hands[0][1]; fdir = (hands[0][1] - hands[0][0]).normalized()
    if 'sc' in P:                                    # 剪刀：两片刀刃，张开 / 合上
        ang = 26 if P['sc'] else 4
        for s in (1, -1):
            r = math.radians(s * ang / 2); dvec = Vector((fdir.x * math.cos(r) - fdir.z * math.sin(r), 0, fdir.x * math.sin(r) + fdir.z * math.cos(r)))
            f.stick(hn, hn + dvec * 0.11, 0.006)
    if P.get('wick'):                                # 捏着一截剪下来的灯芯
        f.stick(hn + fdir * 0.02, hn + fdir * 0.02 + Vector((0.01, 0, 0.06)), 0.004)
    if kind == 'old' and pose in ('stand', 'walk1', 'walk2', 'sit'):   # 拐杖
        f.stick(hands[1][1], Vector((hands[1][1].x + 0.06, 0, -2)), 0.012)
    fig = f.done()
    return fig, f.meshes

def render(kind, pose):
    reset()
    fig, sticks = build(kind, pose)
    bpy.context.view_layer.update()
    # 脚踩地：整体平移，最低点到 0
    activate = bpy.context.view_layer.objects
    bpy.ops.object.select_all(action='DESELECT'); fig.select_set(True); activate.active = fig
    bpy.ops.object.convert(target='MESH'); body = bpy.context.active_object
    allo = [body] + sticks
    zmin = min(min((o.matrix_world @ v.co).z for v in o.data.vertices) for o in [body])
    for o in allo: o.location.z -= zmin
    # 拐杖等穿到地下的部分没关系：画框底边就是地面
    S = DIM[kind]['frame']
    cd = bpy.data.cameras.new('c'); cd.type = 'ORTHO'; cd.ortho_scale = S
    cam = bpy.data.objects.new('c', cd); bpy.context.collection.objects.link(cam)
    cam.location = (0.15 * S, -10, S / 2 - 0.02 * S); cam.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.scene.camera = cam
    bpy.context.scene.render.filepath = os.path.join(OUT, f'{kind}_{pose}.png')
    bpy.ops.render.render(write_still=True)

for kind, poses in WHO.items():
    for pose in poses:
        try: render(kind, pose)
        except Exception as e:
            import traceback; traceback.print_exc(); print('失败', kind, pose, e)
# 父子相认：父亲跪下、抱住孩子（两个人叠成一个影子）
print('完成')
