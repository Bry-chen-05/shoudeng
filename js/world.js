// 整座沈家祠堂。单位：米。北 = -z。地面层 level 0，阁楼 level 1。
//  前堂  x[-3.2,3.2]  z[-3.2,3.2]   层高 4.2（供桌、匾、命灯、屏风、名册）
//  西厢  x[-7.0,-3.5] z[-1.4,2.6]   祭器房（香烛柜、旧灯台、竹竿、铁钎、画像箱）
//  东厢  x[3.5,7.0]   z[-1.4,2.6]   守祠小屋（祖父的床、你的铺盖、木箱）
//  后堂  x[-2.6,2.6]  z[-7.4,-3.5]  外间：牌位架、供台；内间（布帘后）：铜镜、暗格背面
//  阁楼  后堂正上方，地板 y=3.85
//  天井  x[-3.2,3.2]  z[3.5,8.6]    露天：井、大香炉、大门
window.G = window.G || {};
G.World = {
  build(scene, renderer) {
    const T = THREE, X = G.Tex;
    const W = 3.2, D = 3.2, H = 4.2, WD = W + 0.15, DD = D + 0.15;
    const colliders = [], updaters = [], refs = {}, flames = [], props = {};
    const root = new T.Group(); scene.add(root);
    const aniso = renderer.capabilities.getMaxAnisotropy();

    // ---------- 工具 ----------
    const langTexUpdaters = [];
    function tex(c, srgb = true) {
      const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping;
      if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = Math.min(8, aniso); return t;
    }
    function langTex(makeFn) {
      const t = tex(makeFn());
      langTexUpdaters.push(() => { t.image = makeFn(); t.needsUpdate = true; });
      return t;
    }
    function scaleBoxUV(g, w, h, d, unit) {
      const uv = g.attributes.uv; const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
      for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / unit, uv.getY(i) * dims[f][1] / unit); }
      uv.needsUpdate = true;
    }
    function col(x0, x1, z0, z1, level = 0) { const c = { minX: Math.min(x0, x1), maxX: Math.max(x0, x1), minZ: Math.min(z0, z1), maxZ: Math.max(z0, z1), level, off: false }; colliders.push(c); return c; }
    function box(w, h, d, mat, x, y, z, o = {}) {
      const g = new T.BoxGeometry(w, h, d); scaleBoxUV(g, w, h, d, o.unit || 1);
      const m = new T.Mesh(g, mat); m.position.set(x, y, z);
      m.castShadow = o.cast !== false; m.receiveShadow = true; (o.parent || root).add(m);
      if (o.collide) col(x - w / 2, x + w / 2, z - d / 2, z + d / 2, o.level || 0);
      return m;
    }
    function cyl(rt, rb, h, mat, x, y, z, o = {}) {
      const m = new T.Mesh(new T.CylinderGeometry(rt, rb, h, o.seg || 20, 1, !!o.open), mat);
      m.position.set(x, y, z); m.castShadow = o.cast !== false; m.receiveShadow = true; (o.parent || root).add(m);
      if (o.collide) col(x - rb, x + rb, z - rb, z + rb, o.level || 0);
      return m;
    }
    function plane(w, h, mat, x, y, z, ry = 0, o = {}) {
      const g = new T.PlaneGeometry(w, h, o.sx || 1, o.sy || 1);
      if (o.unit) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / o.unit, uv.getY(i) * h / o.unit); }
      const m = new T.Mesh(g, mat); m.position.set(x, y, z); m.rotation.y = ry;
      m.castShadow = !!o.cast; m.receiveShadow = o.receive !== false; (o.parent || root).add(m); return m;
    }
    function tag(obj, iid) { obj.traverse(o => { o.userData.iid = iid; }); return obj; }
    function group(x, y, z, par) { const g = new T.Group(); g.position.set(x, y, z); (par || root).add(g); return g; }
    function prop(id, obj, visible = true) { props[id] = obj; obj.visible = visible; return obj; }
    const V = (x, y, z) => new T.Vector3(x, y, z);

    // ---------- 材质 ----------
    const std = (o) => new T.MeshStandardMaterial(o);
    const cStone = X.stone(11), cPl = X.plaster();
    const cWoodD = X.wood(3, [30, 18, 10], [70, 42, 24]), cWoodL = X.wood(9, [66, 42, 22], [118, 82, 48]);
    const M = {
      stone: std({ map: tex(cStone), bumpMap: tex(cStone, false), bumpScale: 0.015, roughness: 0.86 }),
      court: std({ map: tex(X.stone(57, [150, 146, 138])), roughness: 0.9 }),
      plaster: std({ map: tex(cPl), roughness: 0.96 }),
      white: std({ map: tex(cPl), color: 0xe9e3d6, roughness: 0.95 }),
      woodD: std({ map: tex(cWoodD), bumpMap: tex(cWoodD, false), bumpScale: 0.006, roughness: 0.72 }),
      woodL: std({ map: tex(cWoodL), bumpMap: tex(cWoodL, false), bumpScale: 0.006, roughness: 0.65 }),
      lac: std({ map: tex(X.lacquer()), roughness: 0.42 }),
      altar: std({ map: tex(X.lacquer(29, [34, 10, 7], [70, 18, 12])), roughness: 0.35 }),
      bronze: std({ color: 0x5f4a2c, metalness: 0.85, roughness: 0.45 }),
      brass: std({ color: 0xb8924c, metalness: 0.9, roughness: 0.32 }),
      iron: std({ color: 0x2a2a2c, metalness: 0.7, roughness: 0.5 }),
      cloth: std({ map: tex(X.cloth()), roughness: 1, side: T.DoubleSide }),
      grey: std({ map: tex(X.stone(83, [120, 118, 112])), roughness: 0.9 }),
      tileCap: std({ color: 0x3b3e42, roughness: 0.8 }),
      tile: std({ map: tex(X.tiles()), roughness: 0.82, side: T.DoubleSide }),
      cushion: std({ color: 0x4e3820, roughness: 1 }),   // 旧蒲团：发暗的草黄（以前太亮，像年糕）
      redWax: std({ color: 0x8e1d14, roughness: 0.55 }),
      redPaper: std({ map: tex(X.lacquer(71, [150, 22, 16], [190, 40, 28])), roughness: 0.7 }),
      oil: std({ color: 0x1e1306, roughness: 0.12, metalness: 0.2 }),
      black: std({ color: 0x050403, roughness: 1 }),
      ink: std({ color: 0x0c0b0b, roughness: 0.4 }),
      ember: new T.MeshBasicMaterial({ color: 0xff5522 }),
      pageEdge: std({ color: 0xd9ccaa, roughness: 0.9 }),
      paper: std({ map: tex(X.paper(33)), roughness: 0.9 }),
      bamboo: std({ color: 0x8c7a3c, roughness: 0.6 }),
      quilt: std({ map: tex(X.cloth()), color: 0xb07a50, roughness: 1 }),
      bedCloth: std({ map: tex(X.paper(44)), color: 0xe0d3b0, roughness: 1, side: T.DoubleSide, transparent: true, opacity: 0.94 }),
      ceramic: std({ color: 0xd8d2c2, roughness: 0.3 }),
      snow: std({ map: tex(X.snow()), roughness: 0.9 }),
    };
    const flameTex = tex(X.flame()), glowTex = tex(X.glowDot()), noteTex = std({ map: tex(X.note()), roughness: 0.9 });

    // ---------- 墙 ----------
    function wall(axis, fixed, from, to, ops, o = {}) {
      const th = o.th || 0.3, Ht = o.H || H + 0.1, y0b = o.y0 || 0, mat = o.mat || M.plaster, lv = o.level || 0;
      let cur = from;
      const seg = (a, b, y0, y1) => {
        const len = b - a, hh = y1 - y0, c = (a + b) / 2, collide = y0 < 2 + y0b;
        if (axis === 'x') { box(len, hh, th, mat, c, y0b + y0 + hh / 2, fixed, { unit: 2.2 }); if (collide) col(a, b, fixed - th / 2, fixed + th / 2, lv); }
        else { box(th, hh, len, mat, fixed, y0b + y0 + hh / 2, c, { unit: 2.2 }); if (collide) col(fixed - th / 2, fixed + th / 2, a, b, lv); }
        if (o.dado && y0 === 0) {
          const dh = Math.min(0.95, y1);
          for (const s of (o.dado === 2 ? [-1, 1] : [o.dado])) {
            if (axis === 'x') box(len, dh, 0.04, M.woodD, c, y0b + dh / 2, fixed + s * (th / 2 + 0.02), { unit: 1 });
            else box(0.04, dh, len, M.woodD, fixed + s * (th / 2 + 0.02), y0b + dh / 2, c, { unit: 1 });
          }
        }
      };
      ops.slice().sort((a, b) => a.a - b.a).forEach(op => {
        if (op.a > cur) seg(cur, op.a, 0, Ht);
        if (op.bot) seg(op.a, op.b, 0, op.bot);
        if (op.top < Ht) seg(op.a, op.b, op.top, Ht);
        cur = op.b;
      });
      if (cur < to) seg(cur, to, 0, Ht);
    }
    function room(x0, x1, z0, z1, h, floorMat, ceilMat) {
      box(x1 - x0 + 0.3, 0.1, z1 - z0 + 0.3, floorMat, (x0 + x1) / 2, -0.05, (z0 + z1) / 2, { unit: 1.1, cast: false });
      if (ceilMat) box(x1 - x0 + 0.3, 0.1, z1 - z0 + 0.3, ceilMat, (x0 + x1) / 2, h + 0.05, (z0 + z1) / 2, { unit: 1.6, cast: false });
    }

    // =========================================================
    // 前堂
    // =========================================================
    room(-W, W, -D, D, H, M.stone, M.woodD);
    refs.oldBeams = [-1.4, 1.4].map(z => box(2 * W, 0.36, 0.3, M.woodD, 0, H - 0.2, z, { unit: 1.5 }));
    for (let x = -W + 0.25; x < W; x += 0.45) box(0.08, 0.08, 2 * D, M.woodL, x, H - 0.04, 0, { unit: 1.5, cast: false });
    for (const [x, z] of [[-W + 0.12, -D + 0.12], [W - 0.12, -D + 0.12], [-W + 0.12, D - 0.12], [W - 0.12, D - 0.12]]) {
      (refs.oldColumns = refs.oldColumns || []).push(cyl(0.17, 0.18, H, M.lac, x, H / 2, z, { collide: true }), cyl(0.26, 0.28, 0.2, M.grey, x, 0.1, z));
      (refs.columnSpots = refs.columnSpots || []).push([x, z]);
    }
    wall("x", -DD, -WD - 0.15, WD + 0.15, [{ a: -2.7, b: -1.6, top: 2.6 }], { dado: 1 });
    wall('x', DD, -WD - 0.15, WD + 0.15, [{ a: -0.9, b: 0.9, top: 2.8 }, { a: -2.55, b: -1.25, top: 2.35, bot: 1.0 }], { dado: -1 });
    wall('z', WD, -DD, DD, [{ a: 0.0, b: 1.2, top: 2.4 }], { dado: -1 });
    wall('z', -WD, -DD, DD, [{ a: 0.0, b: 1.2, top: 2.4 }], { dado: 1 });
    box(2 * W, 0.14, 0.05, M.woodD, 0, 3.0, -D + 0.02, { unit: 1.5, cast: false });

    // 前堂 → 后堂 的布帘
    const CX = -2.15; const curtainGeo = new T.PlaneGeometry(1.16, 2.64, 10, 16);
    const curtain = new T.Mesh(curtainGeo, M.cloth); curtain.position.set(CX, 1.32, -DD + 0.02); curtain.castShadow = true; curtain.receiveShadow = true;
    root.add(curtain); tag(curtain, 'curtain');
    const cPos = curtainGeo.attributes.position, cBase = Float32Array.from(cPos.array);
    refs.curtainCol = col(-2.7, -1.6, -DD - 0.2, -D + 0.05);
    let curtainOpen = 0;
    updaters.push((t, dt) => {
      for (let i = 0; i < cPos.count; i++) {
        const x = cBase[i * 3], y = cBase[i * 3 + 1]; const k = (1.32 - y) / 2.64;
        cPos.setZ(i, Math.sin(x * 3.6 + t * 0.9) * 0.02 * k + Math.sin(x * 8 + t * 1.7) * 0.008 * k);
      }
      cPos.needsUpdate = true; curtainGeo.computeVertexNormals();
      const s = curtain.scale.x + ((curtainOpen ? 0.18 : 1) - curtain.scale.x) * Math.min(1, dt * 3);
      curtain.scale.x = s; curtain.position.x = CX - (1 - s) * 0.45;
    });
    const gap = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffa860, transparent: true, opacity: 0.32, depthWrite: false, blending: T.AdditiveBlending }));
    gap.position.set(CX, 0.04, -D + 0.02); gap.scale.set(1.0, 0.22, 1); root.add(gap); refs.gap = gap;

    tag(plane(0.27, 1.62, std({ map: tex(X.couplet('灯火相传承祖德')), roughness: 0.85, alphaTest: 0.4, side: T.DoubleSide }), -1.12, 1.62, -D + 0.02), 'couplet');
    tag(plane(0.27, 1.62, std({ map: tex(X.couplet('香烟不断佑儿孙')), roughness: 0.85, alphaTest: 0.4, side: T.DoubleSide }), 1.12, 1.62, -D + 0.02), 'couplet');
    // 前堂正中挂墙老铜镜（对联之间、匾额之下：只隐约映出烛火与暗影，绝不照出鬼魂人影）
    const hallMirror = group(0, 2.08, -D + 0.045); refs.hallMirrorGroup = hallMirror;
    const hmOld = [
      cyl(0.45, 0.45, 0.04, M.woodD, 0, 0, -0.01, { parent: hallMirror, seg: 36 }),
      cyl(0.35, 0.35, 0.03, std({ color: 0x201d16, metalness: 0.85, roughness: 0.25 }), 0, 0, 0.01, { parent: hallMirror, seg: 36 }),
    ];
    hmOld.forEach(m => { m.rotation.x = Math.PI / 2; });
    refs.hallMirrorOld = hmOld;
    // 红色挂绳（从铜镜挂环连到上方壁梁）
    cyl(0.006, 0.006, 0.44, std({ color: 0x6a140e, roughness: 0.9 }), 0, 0.72, -0.005, { parent: hallMirror, seg: 6, cast: false });
    // 镜面上极淡的烛火倒影（四点微光随供桌命灯轻轻晃动，镜中却空无一人）
    const hmGlows = [-0.14, -0.048, 0.048, 0.14].map((gx, i) => {
      const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffa652, transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending }));
      sp.position.set(gx, -0.14 + Math.abs(gx) * 0.08, 0.042); sp.scale.set(0.095, 0.14, 1); hallMirror.add(sp);
      return { sp, ph: i * 1.7 + 0.5 };
    });
    // 镜面上极淡的幽雾（主角是鬼，铜镜里永远只有晃动的烛火与一片冷雾，照不出清晰人影）
    const hmMist = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xbcd4dc, transparent: true, opacity: 0.11, depthWrite: false }));
    hmMist.position.set(0, 0.02, 0.046); hmMist.scale.set(0.46, 0.46, 1); hallMirror.add(hmMist);
    updaters.push((t) => {
      const col = refs.flameBlue ? 0x4ca8ff : 0xffa652;
      for (const g of hmGlows) {
        const f = 0.82 + Math.sin(t * 7.5 + g.ph) * 0.14 + Math.sin(t * 15.2 + g.ph) * 0.08;
        g.sp.material.color.setHex(col);
        g.sp.material.opacity = (refs.flameBlue ? 0.28 : 0.20) * f;
        g.sp.scale.set(0.09 * f, 0.135 * f, 1);
      }
      hmMist.position.x = Math.sin(t * 0.42) * 0.032;
      hmMist.position.y = 0.02 + Math.cos(t * 0.31) * 0.022;
      hmMist.material.opacity = (refs.flameBlue ? 0.18 : 0.105) + Math.sin(t * 0.65) * 0.032;
      const ms = 0.44 + Math.sin(t * 0.48) * 0.04;
      hmMist.scale.set(ms, ms * 1.05, 1);
    });
    tag(hallMirror, 'hallMirror');
    const plaqueG = group(0, 3.45, -D + 0.05);
    box(2.36, 0.88, 0.08, M.altar, 0, 0, 0, { parent: plaqueG });
    plane(2.24, 0.79, std({ map: tex(X.plaque()), roughness: 0.4, metalness: 0.15 }), 0, 0, 0.045, 0, { parent: plaqueG });
    plaqueG.rotation.x = 0.1; tag(plaqueG, 'plaque');

    // 供桌
    const AZ = -D + 0.72;
    const altar = group(0, 0, AZ);
    box(2.9, 0.07, 0.8, M.altar, 0, 0.965, 0, { parent: altar });
    box(2.86, 0.04, 0.84, M.altar, 0, 0.995, 0, { parent: altar, unit: 2 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.09, 0.93, 0.09, M.altar, sx * 1.36, 0.465, sz * 0.33, { parent: altar });
    box(2.74, 0.2, 0.04, M.altar, 0, 0.83, 0.39, { parent: altar });
    box(0.04, 0.2, 0.7, M.altar, -1.36, 0.83, 0, { parent: altar }); box(0.04, 0.2, 0.7, M.altar, 1.36, 0.83, 0, { parent: altar });
    box(2.74, 0.05, 0.05, M.altar, 0, 0.12, 0.33, { parent: altar });
    box(2.64, 0.012, 0.01, M.brass, 0, 0.92, 0.415, { parent: altar, cast: false });
    col(-1.5, 1.5, -D, AZ + 0.48);
    refs.oldAltar = altar.children.slice(); refs.altarGroup = altar;
    const drawer = group(0, 0.83, 0.41, altar); refs.drawer = drawer;
    box(0.56, 0.16, 0.035, M.woodD, 0, 0, 0, { parent: drawer });
    box(0.52, 0.13, 0.45, M.woodD, 0, 0, -0.25, { parent: drawer });
    const ring = new T.Mesh(new T.TorusGeometry(0.03, 0.006, 8, 24), M.brass); ring.position.set(0, -0.025, 0.03); drawer.add(ring);
    box(0.08, 0.05, 0.01, M.brass, 0, 0.035, 0.022, { parent: drawer });
    const key = group(0.08, 0.075, -0.22, drawer); prop('key', key);
    const kr = new T.Mesh(new T.TorusGeometry(0.022, 0.006, 8, 20), M.brass); kr.rotation.x = Math.PI / 2; key.add(kr);
    box(0.012, 0.008, 0.09, M.brass, 0, 0, -0.065, { parent: key });
    tag(drawer, 'drawer');
    refs.drawerOpen = 0;
    updaters.push((t, dt) => { drawer.position.z += (0.41 + (refs.drawerOpen ? 0.32 : 0) - drawer.position.z) * Math.min(1, dt * 5); });
    // 供桌底下（第 4 天扫尘）：弟弟藏的剪刀、小钥匙、全家福
    const under = group(0.4, 0.02, AZ - 0.05); prop('underStash', under, false);
    plane(0.3, 0.22, std({ map: tex(X.kidDrawing()), roughness: 0.9 }), 0, 0.005, 0, 0, { parent: under }).rotation.x = -Math.PI / 2;
    box(0.03, 0.01, 0.1, M.iron, 0.25, 0.01, 0.05, { parent: under });
    const underHit = box(2.6, 0.5, 0.6, new T.MeshBasicMaterial({ visible: false }), 0, 0.3, AZ, { cast: false }); tag(underHit, 'underAltar'); prop('underHit', underHit, false);

    // 火焰
    function addFlame(par, x, y, z, s, light) {
      const f = new T.Sprite(new T.SpriteMaterial({ map: flameTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      f.position.set(x, y, z); f.scale.set(0.045 * s, 0.1 * s, 1); par.add(f);
      const h = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xffb070, transparent: true, opacity: 0.32, depthWrite: false, blending: T.AdditiveBlending }));
      h.position.set(x, y, z); h.scale.set(0.5 * s, 0.5 * s, 1); par.add(h);
      const rec = { f, h, s, ph: Math.random() * 10, light: light || null, base: light ? light.intensity : 0, boost: 1 };
      flames.push(rec); return rec;
    }
    refs.flameLean = 0; refs.flameBlue = 0; refs.gust = 0;
    // 偶尔一阵穿堂风：所有火苗一起压低、摇晃，光线跟着一暗
    let nextGust = 8, gustT = -10;
    updaters.push((t) => { if (t > nextGust) { gustT = t; nextGust = t + 12 + Math.random() * 16; } const k = t - gustT; refs.gust = k < 2.6 ? Math.sin(Math.min(1, k / 2.6) * Math.PI) : 0; });
    updaters.push((t) => {
      const bl = refs.flameBlue || 0;
      for (const r of flames) {
        const n = Math.sin(t * 11 + r.ph) * 0.5 + Math.sin(t * 23.7 + r.ph * 2) * 0.3 + Math.sin(t * 5.1 + r.ph) * 0.4 + refs.gust * (Math.sin(t * 31 + r.ph) * 1.2 - 0.9);
        if (r.f) {
          r.f.scale.set(0.045 * r.s * (1 - n * 0.06), 0.1 * r.s * r.boost * (1 + n * 0.12), 1); r.h.material.opacity = (0.3 + n * 0.04) * Math.min(1.6, r.boost);
          r.f.material.rotation = refs.flameLean + refs.gust * 0.4 * Math.sin(t * 4.3 + r.ph);
          r.f.material.color.setRGB(bl ? 0.18 : 2.6, bl ? 1.55 : 2.2, bl ? 5.2 : 1.8);
          r.h.material.color.setRGB(bl ? 0.16 : 1.3, bl ? 0.76 : 0.78, bl ? 2.5 : 0.42);
        }
        if (r.light) {
          r.light.intensity = r.base * (1 + n * 0.12);
          if (r.light === refs.lampLight) r.light.color.setHex(bl ? 0x4ca8ff : 0xffa252);
        }
      }
    });
    // 四盏命灯
    const LAMP_X = [-0.75, -0.25, 0.25, 0.75], NAMES = ['沈老', '沈德', '柳氏', '沈安'];
    refs.lamps = [];
    LAMP_X.forEach((lx, i) => {
      const lg = group(lx, 1.015, AZ - 0.12);
      const oldParts = [
        cyl(0.07, 0.09, 0.04, M.bronze, 0, 0.02, 0, { parent: lg, seg: 24 }),
        cyl(0.02, 0.026, 0.2, M.bronze, 0, 0.14, 0, { parent: lg }),
      ];
      const knot = new T.Mesh(new T.SphereGeometry(0.035, 16, 10), M.bronze); knot.position.y = 0.15; knot.scale.y = 0.6; lg.add(knot); oldParts.push(knot);
      oldParts.push(cyl(0.115, 0.05, 0.06, M.bronze, 0, 0.27, 0, { parent: lg, seg: 28 }));
      const oil = new T.Mesh(new T.CircleGeometry(0.105, 28), M.oil); oil.rotation.x = -Math.PI / 2; oil.position.y = 0.296; lg.add(oil); oldParts.push(oil);
      oldParts.push(cyl(0.004, 0.005, 0.03, M.ink, 0.03, 0.31, 0, { parent: lg, seg: 6 }));
      const fl = addFlame(lg, 0.03, 0.36, 0, 1.0);
      const tm = plane(0.065, 0.17, std({ map: langTex(() => X.nameTag(NAMES[i])), roughness: 0.6 }), 0, 0.085, 0.16, 0, { parent: lg }); tm.rotation.x = -0.18;
      cyl(0.14, 0.14, 0.4, new T.MeshBasicMaterial({ visible: false }), 0, 0.2, 0, { parent: lg, cast: false });   // 略放宽命灯点击判定，斜角不误点背后对联
      tag(lg, 'lamp' + i);
      refs.lamps.push({ group: lg, flame: fl, oldParts, pos: V(lx, 1.3, AZ - 0.12), iid: 'lamp' + i });
    });
    const lampLight = new T.PointLight(0xffa252, 2.6, 6, 2); lampLight.position.set(0, 1.78, AZ - 0.05); root.add(lampLight);   // 放高、往后一点：以前正压在香炉头顶，把香炉照得像一盏灯
    flames.push({ f: null, h: null, s: 0, ph: 1.3, light: lampLight, base: 2.6 }); refs.lampLight = lampLight;
    // 中式锡镴烛台 + 描金红烛（旋转体做出烛台的曲线）
    const pewter = std({ color: 0x8a7a5a, metalness: 0.75, roughness: 0.38 });
    const candleMat = std({ map: tex(X.candleBody()), roughness: 0.5 });
    const waxDrip = std({ color: 0x9c1a12, roughness: 0.45 });
    const lathe = (pts, mat, seg = 28) => { const m = new T.Mesh(new T.LatheGeometry(pts.map(([r, y]) => new T.Vector2(r, y)), seg), mat); m.castShadow = true; m.receiveShadow = true; return m; };
    const STICK = [[0, 0], [0.1, 0], [0.105, 0.012], [0.08, 0.03], [0.04, 0.06], [0.03, 0.1], [0.05, 0.13], [0.03, 0.16], [0.022, 0.26], [0.045, 0.29], [0.025, 0.31], [0.1, 0.33], [0.105, 0.345], [0.03, 0.35], [0.012, 0.35]];
    // 烛身：旋转体，顶上被烧得微微凹下去，边缘圆润；靠近火苗的蜡透着光
    const CANDLE = [[0, 0.35], [0.044, 0.35], [0.0435, 0.358], [0.042, 0.42], [0.041, 0.52], [0.0402, 0.6], [0.0392, 0.632], [0.0372, 0.648], [0.033, 0.654], [0.026, 0.651], [0.016, 0.645], [0.006, 0.642], [0, 0.642]];
    const waxGlow = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 128; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.18, '#a04020'); gr.addColorStop(0.5, '#200604'); gr.addColorStop(1, '#000000'); g.fillStyle = gr; g.fillRect(0, 0, 4, 128); return new T.CanvasTexture(c); })();
    const candleMat2 = std({ map: tex(X.candleBody()), roughness: 0.32, emissive: 0xff7038, emissiveMap: waxGlow, emissiveIntensity: 0.55 });
    const waxSoft = std({ color: 0x9a1810, roughness: 0.3, emissive: 0x3a0804, emissiveIntensity: 0.6 });
    const sphereG = new T.SphereGeometry(1, 14, 12);
    function softCandle(cg) {
      const body = lathe(CANDLE, candleMat2, 40); cg.add(body);
      // 蜡泪：一条条水滴形，挂在烛身上，末端一颗圆珠
      for (let k = 0; k < 7; k++) {
        const a = k * 0.95 + 0.3, l = 0.035 + ((k * 37) % 5) * 0.018, r = 0.0405;
        const d = new T.Mesh(sphereG, waxSoft); d.scale.set(0.0075, l / 2, 0.0075); d.position.set(Math.cos(a) * r, 0.648 - l / 2, Math.sin(a) * r); cg.add(d);
        const bead = new T.Mesh(sphereG, waxSoft); bead.scale.setScalar(0.0095); bead.position.set(Math.cos(a) * (r + 0.002), 0.648 - l, Math.sin(a) * (r + 0.002)); cg.add(bead);
      }
      // 烛台盘里积着的一摊蜡
      const pool = new T.Mesh(sphereG, waxSoft); pool.scale.set(0.068, 0.012, 0.068); pool.position.y = 0.352; cg.add(pool);
      // 烛芯：微微弯，顶端一点红
      const wick = cyl(0.0025, 0.003, 0.022, M.ink, 0.002, 0.654, 0, { parent: cg, seg: 5, cast: false }); wick.rotation.z = 0.25;
      const tip = new T.Mesh(new T.SphereGeometry(0.003, 6, 4), M.ember); tip.position.set(-0.001, 0.665, 0); cg.add(tip);
    }
    refs.candles = [];   // 每一支蜡烛：模型载入后换成 Blender 做的（烛身随机三种之一，随机转个角度）
    function chineseCandle(par, x, y, z, s, lightI, tagId) {
      const cg = group(x, y, z, par); cg.scale.setScalar(s);
      cg.add(lathe(STICK, pewter));
      softCandle(cg);
      const cl = new T.PointLight(0xff9a48, lightI, 3.5, 2); cl.position.set(0, 0.75, 0.05); cg.add(cl);
      const fl = addFlame(cg, 0, 0.695, 0, 1.3, cl); cg.userData.light = cl;
      refs.candles.push({ cg, flame: fl, light: cl, variant: null });
      if (tagId) tag(cg, tagId);
      return cg;
    }
    // 供桌上的两支红烛：接替原来的落地烛台，投出会晃的影子；左边高、右边塌了一半，不左右对称
    for (const sx of [-1, 1]) {
      chineseCandle(root, sx * 1.18 + (sx > 0 ? 0.04 : 0), 1.015, AZ - 0.1 + (sx > 0 ? 0.05 : 0), 1.0, 2.1, 'candle');
      const c = refs.candles[refs.candles.length - 1]; c.variant = sx < 0 ? 0 : 1; c.shake = true;
      const L = c.light; L.castShadow = true; L.shadow.mapSize.set(512, 512); L.shadow.bias = -0.002; L.shadow.normalBias = 0.035; L.shadow.radius = 3; L.shadow.camera.near = 0.05; L.distance = 6;
    }
    // 偏暗的房间里各点上几支蜡烛：自己找东西时至少看得清大概
    const roomCandle = (x, y, z, s, I, lv = 0) => { const g = chineseCandle(root, x, y, z, s, I * 2.5); if (s > 1.2) col(x - 0.18, x + 0.18, z - 0.18, z + 0.18, lv); return g; };
    roomCandle(-5.55, 0.805, -1.12, 0.8, 1.1);          // 西厢：桌上
    roomCandle(-6.72, 1.5, 0.15, 0.75, 0.9);           // 西厢：香烛柜顶
    refs.eastCandle = roomCandle(3.85, 0, 2.3, 1.9, 1.2);   // 东厢：铺盖边的落地烛台（睡觉时吹灭）
    roomCandle(6.8, 0, 1.65, 1.9, 1.3);                 // 东厢：木箱旁边的落地烛台
    roomCandle(4.1, 0, -0.95, 1.6, 1.0);               // 东厢：祖父床头的落地烛台
    roomCandle(0.25, 0.745, -4.66, 0.7, 0.9);          // 后堂：供台一角
    roomCandle(0.75, 0, -7.05, 1.7, 0.9);              // 后堂内间
    roomCandle(0.7, 3.85, -5.2, 1.0, 1.0, 1);            // 阁楼地上
    // 主角手里的烛台：挂在镜头上，画面右下角，火光轻轻晃；过场和躲藏时收起来
    {
      const hand = new T.Group(); refs.hand = hand;
      const dish = lathe([[0, 0], [0.075, 0], [0.08, 0.012], [0.03, 0.02], [0.022, 0.03], [0.0, 0.03]], pewter, 24); hand.add(dish);
      const handle = new T.Mesh(new T.TorusGeometry(0.022, 0.005, 8, 16, Math.PI * 1.3), pewter); handle.position.set(0.075, 0.01, 0); handle.rotation.y = Math.PI / 2; hand.add(handle);
      const cb = new T.Group(); cb.scale.setScalar(0.42); cb.position.y = 0.03 - 0.35 * 0.42; hand.add(cb); softCandle(cb);
      const hl = new T.PointLight(0xffa860, 9.0, 10, 1.6); hl.position.set(0, 0.32, 0.05); hand.add(hl);
      const hf = addFlame(cb, 0, 0.695, 0, 1.3, hl); hand.userData = { light: hl, base: 9.0 };
      hand.traverse(o => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; } });
    }

    // （供桌前原来那两座左右对称的大落地烛台已去掉，太刻意；光和影子交给供桌上的两支红烛）
    // 投影子的烛火会晃：位置随火苗轻轻抖，墙上的影子跟着摆
    updaters.push((t) => {
      for (const [i, c] of refs.candles.entries()) {
        if (!c.shake) continue; const L = c.light, b = c.lightBase || (c.lightBase = L.position.clone());
        L.position.set(b.x + Math.sin(t * 9.3 + i) * 0.012 * (1 + refs.gust * 4), b.y + Math.sin(t * 13.1 + i) * 0.006, b.z + Math.cos(t * 7.7 + i) * 0.01 * (1 + refs.gust * 4));
      }
    });
    // 后堂牌位架上的一排小蜡烛
    // 牌位架顶上的几支小蜡烛：疏密不匀，高矮不一（不排成一排）
    [[-1.55, -5.36, 0.55, 0.5, 2], [-1.12, -5.27, 0.5, 0, 0], [-0.05, -5.34, 0.58, 0.5, 1], [0.66, -5.3, 0.52, 0.4, 2]].forEach(([x, z, s, I, v]) => { chineseCandle(root, x, 1.95, z, s, I); refs.candles[refs.candles.length - 1].variant = v; });
    const burner = group(0, 1.015, AZ + 0.2); refs.burnerGroup = burner;
    { const pr = [[0, 0.02], [0.06, 0.02], [0.085, 0.035], [0.098, 0.07], [0.104, 0.1], [0.096, 0.104], [0.09, 0.095], [0, 0.095]].map(([x, y]) => new T.Vector2(x, y));
      const body = new T.Mesh(new T.LatheGeometry(pr, 28), std({ color: 0x4a3a24, roughness: 0.55, metalness: 0.45 })); body.castShadow = true; burner.add(body);
      for (let k = 0; k < 3; k++) { const a = k * 2.094 + 0.3; cyl(0.012, 0.008, 0.03, std({ color: 0x4a3a24, roughness: 0.55, metalness: 0.45 }), Math.cos(a) * 0.06, 0.012, Math.sin(a) * 0.06, { parent: burner, seg: 8 }); }
      const ash = cyl(0.088, 0.088, 0.006, std({ color: 0x5e5a54, roughness: 1 }), 0, 0.094, 0, { parent: burner, seg: 28 }); ash.receiveShadow = true; }
    for (let k = 0; k < 3; k++) { const st = cyl(0.0025, 0.0025, 0.16, std({ color: 0x8a3a1a }), (k - 1) * 0.025, 0.19, 0, { parent: burner, seg: 4, cast: false }); st.rotation.z = (k - 1) * 0.08; }
    tag(burner, 'incense');
    // 第 2 天取来的香烛（摆上供桌）
    prop('altarCandles', box(0.3, 0.05, 0.08, M.redWax, -0.55, 1.04, AZ + 0.28), false);
    // 第 9 天：守岁名单（红纸）
    prop('redList', tag(plane(0.32, 0.22, M.redPaper, 0.6, 1.12, AZ + 0.3, 0), 'redList'), false).rotation.x = -0.35; // 斜靠着立在供桌上，孩子的视线也看得见

    refs.oldCushions = []; refs.cushionSpots = [];
    for (const sx of [-0.45, 0.45]) {
      const c = new T.Mesh(new T.SphereGeometry(0.28, 32, 16), M.cushion); c.scale.set(1, 0.28, 1); c.position.set(sx, 0.07, AZ + 1.05);
      c.castShadow = c.receiveShadow = true; root.add(c);
      refs.oldCushions.push(c); refs.cushionSpots.push([sx, 0, AZ + 1.05]);
    }
    // 第 2 天：蒲团上的血手帕
    prop('kerchief', tag(plane(0.18, 0.18, std({ color: 0xd8d0c0, map: tex(X.paper(8)), roughness: 1 }), 0.45, 0.15, AZ + 1.0, 0), 'kerchief'), false).rotation.x = -Math.PI / 2;
    // 第 3 天：小年饭的饭桌
    const dinner = group(0, 0, 0.9); prop('dinner', dinner, false);
    box(1.3, 0.05, 0.8, M.woodL, 0, 0.7, 0, { parent: dinner });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, 0.68, 0.05, M.woodL, sx * 0.58, 0.34, sz * 0.33, { parent: dinner });
    [[-0.35, -0.2], [0.35, -0.2], [-0.35, 0.2], [0.35, 0.2]].forEach(([x, z]) => cyl(0.07, 0.045, 0.06, M.ceramic, x, 0.755, z, { parent: dinner, seg: 16 }));
    tag(dinner, 'dinner'); refs.dinnerCol = col(-0.7, 0.7, 0.45, 1.35); refs.dinnerCol.off = true;

    // 屏风（东北角）+ 屏风后的小孩影子
    const screen = group(2.3, 0, -1.25); screen.rotation.y = -0.85;
    const inkMats = [301, 302, 303].map(s => std({ map: tex(X.inkScreen(s)), roughness: 0.95, side: T.DoubleSide }));
    const pw = 0.6, ph = 1.7;
    for (let i = 0; i < 3; i++) {
      const pg = group((i - 1) * pw * 0.97, 0, i === 1 ? -0.1 : 0, screen); pg.rotation.y = i === 1 ? 0 : (i === 0 ? -0.32 : 0.32);
      box(pw, 0.045, 0.045, M.woodD, 0, ph + 0.12, 0, { parent: pg }); box(pw, 0.045, 0.045, M.woodD, 0, 0.3, 0, { parent: pg });
      box(0.045, ph + 0.14, 0.045, M.woodD, -pw / 2, (ph + 0.14) / 2, 0, { parent: pg }); box(0.045, ph + 0.14, 0.045, M.woodD, pw / 2, (ph + 0.14) / 2, 0, { parent: pg });
      box(pw, 0.2, 0.03, M.woodD, 0, 0.19, 0, { parent: pg });
      plane(pw - 0.045, ph - 0.22, inkMats[i], 0, 0.3 + (ph - 0.18) / 2, 0, 0, { parent: pg });
      if (i === 1) {
        const boyMat = new T.MeshBasicMaterial({ map: tex(X.silhouette('boy')), transparent: true, opacity: 0, depthWrite: false });
        const boy = plane(0.6, 1.2, boyMat, 0.03, 0.9, 0.012, 0, { parent: pg, receive: false });
        refs.boyOpacity = 0;
        updaters.push((t, dt) => { boyMat.opacity += (refs.boyOpacity - boyMat.opacity) * Math.min(1, dt * 2.5); boy.position.x = 0.03 + Math.sin(t * 0.7) * 0.012; });
      }
    }
    tag(screen, 'screen'); col(1.75, 2.95, -2.0, -0.5);
    refs.screenPos = V(2.3, 1.1, -1.25);

    // 案几与名册
    const desk = group(W - 0.3, 0, 2.15);
    box(0.48, 0.05, 1.1, M.woodL, 0, 0.76, 0, { parent: desk });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, 0.74, 0.05, M.woodL, sx * 0.19, 0.37, sz * 0.48, { parent: desk });
    const book = group(-0.02, 0.785, -0.12, desk); book.rotation.y = 0.12;
    box(0.22, 0.03, 0.3, M.pageEdge, 0, 0.015, 0, { parent: book });
    const bookTop = plane(0.225, 0.305, std({ map: langTex(() => X.bookCover()), roughness: 0.9 }), 0, 0.033, 0, 0, { parent: book });
    bookTop.rotation.x = -Math.PI / 2;
    box(0.12, 0.025, 0.18, M.ink, 0.02, 0.797, 0.28, { parent: desk });
    tag(desk, 'registry'); col(W - 0.58, W, 1.55, 2.75);
    refs.deskPos = V(W - 0.32, 0.8, 2.03);

    // 规矩木板（正门东侧）：第 6 天 3D 撕掉第二条；第 7 天被风吹翻，露出背面的草稿
    const rb = group(1.95, 1.62, D - 0.03); rb.rotation.y = Math.PI;
    box(1.08, 0.9, 0.05, M.woodD, 0, 0, -0.01, { parent: rb });
    const ruleFace = plane(1.0, 0.82, std({ map: langTex(() => X.ruleBoard()), roughness: 0.85 }), 0, 0, 0.02, 0, { parent: rb });
    const tornMat = std({ map: langTex(() => X.ruleTornTex()), roughness: 0.9 });
    const torn = plane(1, 1, tornMat, 0.055, 0, 0.024, 0, { parent: rb }); prop('ruleTorn', torn, false);
    // 第 6 天 3D 撕纸演出用的独立可弯折纸条（平时隐藏，演完隐藏）
    const peelGeo = new T.PlaneGeometry(1, 1, 12, 16);
    const peelBasePos = peelGeo.attributes.position.array.slice();
    const peelMat = std({ map: langTex(() => X.ruleStripTex()), roughness: 0.88, side: T.DoubleSide, transparent: true, opacity: 1 });
    const peelMesh = new T.Mesh(peelGeo, peelMat);
    peelMesh.position.set(0.055, 0, 0.029); peelMesh.visible = false; rb.add(peelMesh);
    const syncRuleTorn = () => {
      const r = X.rule2Rect();
      torn.scale.set(r.w, r.h, 1); torn.position.set(r.lx, r.ly, 0.024);
      peelMesh.scale.set(r.w, r.h, 1); peelMesh.position.set(r.lx, r.ly, 0.029);
    };
    syncRuleTorn();
    langTexUpdaters.push(syncRuleTorn);
    function setRulePeel(k) {
      const pos = peelGeo.attributes.position;
      if (k < 0) {
        peelMesh.visible = false; peelMat.opacity = 1;
        for (let i = 0; i < pos.count; i++) pos.setXYZ(i, peelBasePos[i * 3], peelBasePos[i * 3 + 1], peelBasePos[i * 3 + 2]);
        pos.needsUpdate = true; peelGeo.computeVertexNormals();
        syncRuleTorn(); return;
      }
      const r = X.rule2Rect(), en = !!(window.G && G.I18N && G.I18N.isEn);
      peelMesh.visible = true;
      const p = Math.max(0, Math.min(1, k));
      // 撕到 0.72 以后完全脱离木板、顺势飘落淡出
      const detach = Math.max(0, (p - 0.72) / 0.28);
      const dropY = -detach * detach * 0.42;
      const dropZ = detach * 0.14;
      const tiltX = (en ? -1 : 1) * detach * 0.04;
      peelMesh.position.set(r.lx + tiltX, r.ly + dropY, 0.029 + dropZ);
      peelMat.opacity = Math.max(0, 1 - detach * 1.15);
      const front = 0.5 - p * 1.18;
      for (let i = 0; i < pos.count; i++) {
        const bx = peelBasePos[i * 3], by = peelBasePos[i * 3 + 1];
        let x = bx, y = by, z = 0;
        if (en) {
          // 英文横排：从右侧掀角向左一路撕开、向外卷起并微微垂落
          const d = Math.max(0, bx - front);
          if (d > 0) {
            const ang = Math.min(Math.PI * 0.78, d * 2.1);
            x = bx - d * (1 - Math.cos(ang)) * 0.36;
            z = Math.sin(ang) * (0.14 + d * 0.18) / Math.max(0.1, r.w) * 0.72;
            y = by - d * d * 0.42 + Math.sin(p * 9 + by * 4) * 0.03 * d;
          }
        } else {
          // 中文竖排：从上方掀头自上而下撕开、向前卷曲垂落
          const d = Math.max(0, by - front);
          if (d > 0) {
            const ang = Math.min(Math.PI * 0.82, d * 2.2);
            y = by - d * (1 - Math.cos(ang)) * 0.42;
            z = Math.sin(ang) * (0.15 + d * 0.16);
            x = bx + Math.sin(d * 3.5) * 0.07 * d;
          }
        }
        pos.setXYZ(i, x, y, z);
      }
      pos.needsUpdate = true; peelGeo.computeVertexNormals();
    }
    tag(rb, 'rules'); refs.ruleBoard = rb; refs.rulesPos = V(1.95, 1.62, D);
    { const rl = new T.PointLight(0xffd29a, 0.9, 2.8, 2); rl.position.set(1.55, 2.1, D - 0.55); root.add(rl); }   // 门边木板上一点暖光：第一件事要找它，别藏在黑角落里

    // 东厢门（可开）与西厢门（可开）
    function latticeDoor(x, dir, opt, iid) {
      const lat = X.lattice(opt);
      const mat = std({ map: tex(lat.map), roughness: 0.9, side: T.DoubleSide, emissive: opt.glow ? 0xffffff : 0x000000, emissiveMap: lat.emissive ? tex(lat.emissive) : null, emissiveIntensity: opt.glow ? 0.5 : 0 });
      const pivot = group(x, 0, 0);
      const paperP = plane(1.2, 2.4, mat, 0, 1.2, 0.6, Math.PI / 2 * dir, { parent: pivot });
      let matOpen = null;
      if (opt.oldman) { const l2 = X.lattice(Object.assign({}, opt, { oldman: false })); matOpen = mat.clone(); matOpen.map = tex(l2.map); if (l2.emissive) matOpen.emissiveMap = tex(l2.emissive); }
      (refs.latticeDoors = refs.latticeDoors || []).push({ pivot, dir, iid });
      box(0.06, 2.4, 0.05, M.woodD, 0, 1.2, 0.03, { parent: pivot }); box(0.06, 2.4, 0.05, M.woodD, 0, 1.2, 1.17, { parent: pivot });
      box(0.08, 0.08, 1.32, M.woodD, x, 2.44, 0.6); box(0.22, 0.08, 1.24, M.woodD, x, 0.04, 0.6);
      tag(pivot, iid);
      const c = col(x - 0.2, x + 0.2, 0, 1.2);
      const st = { open: 0, pivot, col: c, mat };
      updaters.push((t, dt) => {
        pivot.rotation.y += ((st.open ? 1.45 * -dir : 0) - pivot.rotation.y) * Math.min(1, dt * 1.6);
        if (matOpen) paperP.material = Math.abs(pivot.rotation.y) > 0.12 ? matOpen : mat;
      });
      return st;
    }
    refs.east = latticeDoor(WD, -1, { door: true, oldman: true, glow: "#ffc27a", seed: 5, noGrid: true }, "dongxiang");
    refs.west = latticeDoor(-WD, 1, { door: true, seed: 8, noGrid: true }, "xixiang");
    const padlock = group(0.06, 1.1, 1.06, refs.west.pivot); prop('padlock', padlock);
    box(0.03, 0.09, 0.12, M.brass, 0, 0, 0, { parent: padlock });
    refs.eastDoorPos = V(WD, 1.4, 0.6); refs.westDoorPos = V(-WD, 1.3, 0.6);

    // 正门：两扇，往天井方向打开
    refs.main = { open: 0, leaves: [] };
    for (const sx of [-1, 1]) {
      const pv = group(sx * 0.9, 0, DD - 0.02);
      box(0.89, 2.8, 0.1, M.lac, -sx * 0.445, 1.4, 0, { parent: pv, unit: 1.5 });
      const r = new T.Mesh(new T.TorusGeometry(0.06, 0.01, 8, 24), M.brass); r.position.set(-sx * 0.76, 1.3, -0.07); pv.add(r);
      for (let row = 0; row < 5; row++) for (let c = 0; c < 3; c++) { const s = new T.Mesh(new T.SphereGeometry(0.018, 8, 6), M.brass); s.position.set(-sx * (0.2 + c * 0.22), 0.55 + row * 0.45, -0.055); s.scale.z = 0.5; pv.add(s); }
      refs.main.leaves.push({ pv, sx });
    }
    const bar = box(1.7, 0.09, 0.09, M.woodD, 0, 1.15, DD - 0.12); prop('doorBar', bar);
    const slitMat = new T.MeshBasicMaterial({ color: 0xfff0d0 }); refs.slitMat = slitMat;
    prop('slit', plane(0.012, 2.72, slitMat, 0, 1.4, DD - 0.075, Math.PI, { receive: false }));
    box(1.9, 0.2, 0.32, M.woodD, 0, 0.1, DD, { unit: 1 });
    const gateG = group(0, 0, 0); plane(1.8, 2.8, new T.MeshBasicMaterial({ visible: false }), 0, 1.4, DD - 0.15, Math.PI, { parent: gateG }); tag(gateG, 'gate'); refs.gateHit = gateG;
    refs.main.col = col(-0.9, 0.9, D - 0.05, DD + 0.2);
    updaters.push((t, dt) => { for (const l of refs.main.leaves) l.pv.rotation.y += ((refs.main.open ? l.sx * 1.5 : 0) - l.pv.rotation.y) * Math.min(1, dt * 1.4); });
    refs.gatePos = V(0, 1.4, D);

    // 格子窗
    const winLat = X.lattice({ door: false, seed: 12, holes: true });
    const winMat = std({ map: tex(winLat.map), alphaTest: 0.5, side: T.DoubleSide, roughness: 0.85 });
    refs.oldWindow = tag(plane(1.3, 1.35, winMat, -1.9, 1.675, DD, Math.PI, { cast: true }), "window");
    const paperGlowMat = new T.MeshBasicMaterial({ color: 0xfff3dc, transparent: true, opacity: 0.42, depthWrite: false, side: T.DoubleSide });
    tag(plane(1.3, 1.35, paperGlowMat, -1.9, 1.675, DD + 0.08, Math.PI, { receive: false }), "window"); refs.paperGlow = paperGlowMat;
    box(1.42, 0.07, 0.4, M.woodD, -1.9, 1.0, DD); box(1.42, 0.07, 0.4, M.woodD, -1.9, 2.35, DD);

    // =========================================================
    // 西厢 · 祭器房
    // =========================================================
    const WH = 3.2;
    room(-7.0, -3.5, -1.4, 2.6, WH, M.stone, M.woodD);
    wall('x', -1.55, -7.3, -3.35, [], { H: WH + 0.1, dado: 1 });
    wall('x', 2.75, -7.3, -3.35, [], { H: WH + 0.1, dado: -1 });
    wall('z', -7.15, -1.55, 2.75, [], { H: WH + 0.1, dado: 1 });
    box(3.6, 0.3, 0.26, M.woodD, -5.25, WH - 0.15, 0.6, { unit: 1.5 });
    // 香烛柜（两位数铜字锁）
    const cab = group(-6.78, 0, 0.6);
    // 空心的柜子（背板、两侧、顶、底、中间一层隔板），柜门一开能看见里面
    box(0.03, 1.5, 1.3, M.woodD, -0.21, 0.75, 0, { parent: cab, unit: 1.2 });
    for (const sz of [-0.635, 0.635]) box(0.45, 1.5, 0.03, M.woodD, 0, 0.75, sz, { parent: cab, unit: 1.2 });
    box(0.45, 0.03, 1.3, M.woodD, 0, 1.485, 0, { parent: cab, unit: 1.2 }); box(0.45, 0.06, 1.3, M.woodD, 0, 0.03, 0, { parent: cab, unit: 1.2 });
    box(0.42, 0.03, 1.24, M.woodD, -0.01, 0.95, 0, { parent: cab, unit: 1.2 });
    const cabHit = box(0.46, 1.5, 1.3, new T.MeshBasicMaterial({ visible: false }), 0, 0.75, 0, { parent: cab, cast: false });   // 点柜子哪儿都算
    const cabDoor = group(0.23, 0, -0.62, cab); refs.cabDoor = cabDoor;
    box(0.03, 1.3, 1.22, M.woodL, 0, 0.8, 0.61, { parent: cabDoor });
    box(0.02, 0.06, 0.09, M.brass, 0.02, 0.85, 1.12, { parent: cabDoor });
    prop('cabCandles', box(0.12, 0.08, 0.45, M.redWax, 0.02, 1.005, 0.1, { parent: cab }));   // 隔板上（载入后换成 Blender 做的那捆）
    tag(cab, 'cabinet'); col(-7.05, -6.5, -0.1, 1.3);
    refs.cabLight = new T.PointLight(0xffb878, 0, 2.2, 2); refs.cabLight.position.set(-6.45, 1.32, 0.6); root.add(refs.cabLight);
    refs.cabOpen = 0; updaters.push((t, dt) => {
      cabDoor.rotation.y += ((refs.cabOpen ? 1.6 : 0) - cabDoor.rotation.y) * Math.min(1, dt * 3);
      if (refs.cabOpen && refs.cabLight.intensity < 0.85) refs.cabLight.intensity += (0.85 - refs.cabLight.intensity) * Math.min(1, dt * 3);
    });
    // 旧灯台（底下压着纸条一）
    const tbl = group(-5.0, 0, -1.0);
    box(1.2, 0.05, 0.6, M.woodL, 0, 0.78, 0, { parent: tbl });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, 0.76, 0.05, M.woodL, sx * 0.55, 0.38, sz * 0.25, { parent: tbl });
    const oldLamp = group(-0.25, 0.805, 0, tbl);
    cyl(0.09, 0.11, 0.03, M.bronze, 0, 0.015, 0, { parent: oldLamp }); cyl(0.015, 0.02, 0.35, M.bronze, 0, 0.2, 0, { parent: oldLamp }); cyl(0.1, 0.05, 0.05, M.bronze, 0, 0.38, 0, { parent: oldLamp });
    tag(oldLamp, 'oldLamp');
    prop('note1', plane(0.1, 0.07, noteTex, -0.12, 0.807, 0.12, 0, { parent: tbl })).rotation.x = -Math.PI / 2;
    const basket = group(0.35, 0.805, 0, tbl); cyl(0.14, 0.11, 0.1, M.bamboo, 0, 0.05, 0, { parent: basket }); box(0.12, 0.01, 0.04, M.iron, 0, 0.1, 0, { parent: basket }); tag(basket, 'basket');
    col(-5.65, -4.35, -1.35, -0.65);
    // 长竹竿、铁钎、扫帚（放宽点击盒，移离箱盖，墙钉留在墙上不粘到手持铁钎）
    const poleG = group(-6.85, 1.45, 1.65); poleG.rotation.z = 0.1; prop('pole', poleG);
    cyl(0.02, 0.02, 3.0, M.bamboo, 0, 0, 0, { parent: poleG });
    // 竿头缠着一圈浸满灯油、烤得发黑的旧麻布（第 6 天与内间铜钩焦麻丝呼应）
    cyl(0.032, 0.028, 0.14, std({ color: 0x261c14, roughness: 0.92 }), 0, 1.41, 0, { parent: poleG, seg: 12 });
    box(0.24, 2.8, 0.24, new T.MeshBasicMaterial({ visible: false }), 0, 0, 0, { parent: poleG, cast: false });
    tag(poleG, 'pole');
    box(0.04, 0.06, 0.04, M.woodD, -5.25, 1.55, 2.58); box(0.04, 0.06, 0.04, M.woodD, -4.75, 1.55, 2.58);
    const rodG = group(-5.0, 1.5, 2.58); prop('rod', rodG);
    const rodM = cyl(0.014, 0.01, 0.84, std({ color: 0x767c84, metalness: 0.72, roughness: 0.42 }), 0, 0, 0, { parent: rodG }); rodM.rotation.z = Math.PI / 2;
    box(0.95, 0.36, 0.28, new T.MeshBasicMaterial({ visible: false }), 0, 0, 0, { parent: rodG, cast: false });
    tag(rodG, 'rod');
    const broom = group(-3.95, 0, 2.35); prop('broom', broom);
    { const tilt = group(0, 0, 0, broom); tilt.rotation.z = -0.15; tilt.position.x = -0.12;
      cyl(0.014, 0.016, 1.15, M.bamboo, 0, 0.88, 0, { parent: tilt });                       // 竹杆
      const head = cyl(0.035, 0.13, 0.34, std({ color: 0x8a7650, roughness: 1 }), 0, 0.17, 0, { parent: tilt, seg: 14 }); head.scale.z = 0.35;   // 扁扁的一把高粱穗
      cyl(0.03, 0.03, 0.05, std({ color: 0x5a2a1a, roughness: 0.9 }), 0, 0.33, 0, { parent: tilt }); }   // 捆扎的红绳
    tag(broom, 'broom');
    // 画像箱（第 4 天用小钥匙开）
    const trunk = group(-6.1, 0, 2.15); refs.trunkGroup = trunk;
    box(0.9, 0.5, 0.5, M.lac, 0, 0.25, 0, { parent: trunk });
    const trunkLid = group(0, 0.5, -0.25, trunk); box(0.92, 0.08, 0.52, M.lac, 0, 0.04, 0.25, { parent: trunkLid }); refs.trunkLid = trunkLid;
    prop('trunkLock', box(0.06, 0.08, 0.02, M.brass, 0, 0.42, 0.26, { parent: trunk }));
    tag(trunk, 'trunk'); col(-6.6, -5.6, 1.88, 2.45);
    refs.trunkOpen = 0; updaters.push((t, dt) => {
      const target = refs.trunkOpen ? -1.2 : 0;
      trunkLid.rotation.x += (target - trunkLid.rotation.x) * Math.min(1, dt * 3);
      if (refs.trunkModelLid) refs.trunkModelLid.rotation.x += (target - refs.trunkModelLid.rotation.x) * Math.min(1, dt * 3);
    });
    const westLight = new T.PointLight(0xc8d2e0, 0.9, 6, 2); westLight.position.set(-5.2, 2.7, 0.6); root.add(westLight); refs.westLight = westLight;

    // =========================================================
    // 东厢 · 守祠小屋
    // =========================================================
    room(3.5, 7.0, -1.4, 2.6, WH, M.stone, M.woodD);
    wall('x', -1.55, 3.35, 7.3, [], { H: WH + 0.1, dado: 1 });
    wall('x', 2.75, 3.35, 7.3, [], { H: WH + 0.1, dado: -1 });
    wall('z', 7.15, -1.55, 2.75, [], { H: WH + 0.1, dado: -1 });
    box(3.6, 0.3, 0.26, M.woodD, 5.25, WH - 0.15, 0.6, { unit: 1.5 });
    // 祖父的床与帐子（补上床垫、枕头、被褥与卧病轮廓，收紧判定区不抢右侧木箱准星）
    const bed = group(5.7, 0, -0.8);
    box(2.4, 0.45, 1.0, M.woodD, 0, 0.225, 0, { parent: bed });
    box(2.26, 0.08, 0.92, std({ color: 0x6f5e48, roughness: 0.96 }), 0, 0.49, 0, { parent: bed });   // 床褥
    const bedPillow = new T.Mesh(new T.CapsuleGeometry(0.075, 0.36, 6, 12), std({ color: 0x8e7c64, roughness: 0.95 }));
    bedPillow.rotation.x = Math.PI / 2; bedPillow.scale.set(1.1, 1, 0.72); bedPillow.position.set(-0.82, 0.57, 0); bed.add(bedPillow);
    const bedQuilt = box(1.58, 0.16, 0.84, std({ color: 0x2d3a4b, roughness: 0.95 }), 0.2, 0.60, 0, { parent: bed });
    const bedMound = new T.Mesh(new T.CapsuleGeometry(0.17, 0.92, 8, 14), std({ color: 0x263344, roughness: 0.96 }));
    bedMound.rotation.z = Math.PI / 2; bedMound.scale.set(1, 1, 0.85); bedMound.position.set(0.18, 0.69, 0.02); bed.add(bedMound);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, 2.0, 0.05, M.woodD, sx * 1.18, 1.0, sz * 0.48, { parent: bed });
    box(2.4, 0.05, 1.0, M.woodD, 0, 2.0, 0, { parent: bed });
    plane(2.3, 1.5, M.bedCloth, 0, 1.25, 0.5, 0, { parent: bed });
    plane(1.0, 1.5, M.bedCloth, -1.18, 1.25, 0, Math.PI / 2, { parent: bed }); plane(1.0, 1.5, M.bedCloth, 1.18, 1.25, 0, Math.PI / 2, { parent: bed });
    const gpMat = new T.MeshBasicMaterial({ map: tex(X.person('oldsit')), transparent: true, opacity: 0.65, depthWrite: false });
    const gpLieMat = new T.MeshBasicMaterial({ map: tex(X.person('oldlie')), transparent: true, opacity: 0, depthWrite: false });
    const gpSit = plane(0.7, 1.4, gpMat, -0.3, 1.15, 0.51, 0, { parent: bed, receive: false });
    const gpLie = plane(1.6, 0.8, gpLieMat, 0.1, 0.82, 0.51, 0, { parent: bed, receive: false });
    refs.grandpa = { mode: 'sit', sitMat: gpMat, lieMat: gpLieMat };
    updaters.push((t, dt) => {
      const g = refs.grandpa; const k = Math.min(1, dt * 2);
      gpMat.opacity += ((g.mode === 'sit' ? 0.65 : 0) - gpMat.opacity) * k; gpLieMat.opacity += ((g.mode === 'lie' ? 0.72 : 0) - gpLieMat.opacity) * k;
      bedMound.visible = g.mode === 'lie';
      gpSit.position.x = -0.3 + Math.sin(t * 0.5) * 0.01; gpLie.position.y = 0.82 + Math.sin(t * 1.2) * 0.008;
    });
    const gpHit = box(1.85, 1.7, 1.02, new T.MeshBasicMaterial({ visible: false }), -0.15, 0.95, 0.1, { parent: bed, cast: false });   // 前面要比床帐多出几公分：以前和床帐同一个面，准星常常先打到床帐，叫不应祖父
    tag(bed, 'grandpa'); tag(gpHit, 'grandpa'); col(4.45, 6.95, -1.35, -0.25);
    const bedLamp = new T.PointLight(0xffb060, 3.0, 5, 2); bedLamp.position.set(5.5, 1.1, -1.15); root.add(bedLamp); refs.bedLamp = bedLamp;
    // 你的铺盖
    const mat = group(5.6, 0, 2.0);
    { const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
      g.fillStyle = '#26324a'; g.fillRect(0, 0, 256, 256);
      for (let y = 16; y < 256; y += 32) for (let x = (y / 32 % 2) * 16 + 16; x < 256; x += 32) { g.fillStyle = 'rgba(214,208,190,0.75)'; for (let k = 0; k < 5; k++) { const a = k * 1.2566; g.beginPath(); g.arc(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 3, 0, 7); g.fill(); } g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); }
      for (let i = 0; i < 1600; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; g.fillRect(Math.random() * 256, Math.random() * 256, 2, 2); }   // 洗旧了的斑驳
      const qt = tex(cv); qt.wrapS = qt.wrapT = T.RepeatWrapping; qt.repeat.set(2, 1.2);
      box(1.9, 0.03, 0.95, std({ color: 0x8a7650, roughness: 1 }), 0, 0.015, 0, { parent: mat });            // 草席
      const qg = new T.BoxGeometry(1.45, 0.1, 0.86, 16, 2, 10); const qp = qg.attributes.position;          // 被子：边缘塌下去、软一点
      for (let i = 0; i < qp.count; i++) { const x = qp.getX(i), y = qp.getY(i), z = qp.getZ(i); const e = Math.max(Math.abs(x) / 0.725, Math.abs(z) / 0.43); if (y > 0) qp.setY(i, y - Math.pow(e, 6) * 0.07 + Math.sin(x * 9) * 0.006); }
      qg.computeVertexNormals(); const q = new T.Mesh(qg, std({ map: qt, roughness: 1 })); q.position.set(0.17, 0.08, 0); q.castShadow = q.receiveShadow = true; mat.add(q); refs.beddingQuilt = q;
      const pl = new T.Mesh(new T.CapsuleGeometry(0.07, 0.42, 6, 12), std({ color: 0x8a7a62, roughness: 1 })); pl.rotation.x = Math.PI / 2; pl.scale.set(1.1, 1, 0.75); pl.position.set(-0.72, 0.085, 0); pl.castShadow = true; mat.add(pl); refs.beddingPillow = pl; }
    tag(mat, 'bedding'); refs.beddingGroup = mat;
    // v3.2 结局演出专用（平时隐藏）：① 铺盖上躺着七岁平儿（被子盖到下巴，脸上盖着白布）；② 同一个位置停着一口小薄棺
    // 两样东西用同一个镜头来回切，所以位置、朝向一致：头都在 -x（枕头那头），脚朝 +x。
    { const clothMat = std({ color: 0xd8cfba, roughness: 1, side: T.DoubleSide });
      const g1 = (v, s) => Math.exp(-(v * v) / (2 * s * s));
      const ss = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
      // 被子底下的身形（铺盖组坐标；七岁孩子约 1.1 米）：胸口、两条腿、脚尖把被子顶起来
      const bodyH = (x, z) => {
        const torso = 0.13 * ss(-0.57, -0.45, x) * (1 - ss(-0.08, 0.02, x)) * Math.exp(-Math.pow(Math.abs(z) / 0.13, 3));
        const legs = (0.085 - 0.02 * ss(0, 0.4, x)) * ss(-0.12, 0, x) * (1 - ss(0.38, 0.46, x)) * Math.max(g1(z - 0.056, 0.045), g1(z + 0.056, 0.045));
        const feet = 0.11 * g1(x - 0.43, 0.035) * Math.max(g1(z - 0.06, 0.04), g1(z + 0.06, 0.04));
        return Math.max(torso, legs, feet);
      };
      const quiltTop = (x, z) => { const e = Math.max(Math.abs(x - 0.17) / 0.725, Math.abs(z) / 0.43); return 0.13 - Math.pow(Math.min(1, e), 6) * 0.07 + bodyH(x, z); };
      const pingOnBed = group(5.6, 0, 2.0); prop('pingOnBed', pingOnBed, false);
      // 盖着人的被子：和铺盖上那床同一块布，只是被身子顶起来（演出时把原来那床平的藏起来）
      const bq = new T.BoxGeometry(1.45, 0.1, 0.86, 72, 2, 40), bp = bq.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const x = bp.getX(i), y = bp.getY(i), z = bp.getZ(i); if (y <= 0) continue;
        const e = Math.max(Math.abs(x) / 0.725, Math.abs(z) / 0.43);
        bp.setY(i, y - Math.pow(e, 6) * 0.07 + Math.sin(x * 9) * 0.006 + bodyH(x + 0.17, z));
      }
      bq.computeVertexNormals();
      const bodyQuilt = new T.Mesh(bq, refs.beddingQuilt.material); bodyQuilt.position.set(0.17, 0.08, 0); bodyQuilt.castShadow = bodyQuilt.receiveShadow = true; pingOnBed.add(bodyQuilt);
      // 一只窄的硬枕（两头都压在布底下），头仰面枕在上面，整个盖在布底下
      box(0.15, 0.085, 0.28, std({ color: 0x4a3c2c, roughness: 1 }), -0.71, 0.0725, 0, { parent: pingOnBed });
      const HX = -0.69, HY = 0.19, RX = 0.098, RY = 0.082, RZ = 0.078;
      const head = new T.Mesh(new T.SphereGeometry(1, 20, 14), std({ color: 0xb9ad98, roughness: 1 })); head.scale.set(RX * 0.9, RY * 0.9, RZ * 0.9); head.position.set(HX, HY, 0); pingOnBed.add(head);
      // 盖脸的白布：顶着额头和鼻梁拱起来，四边塌到枕头和被头上，边上有几道褶
      const floorAt = (x, z) => {
        let f = 0.035;
        { const d = Math.hypot(Math.max(0, Math.abs(x + 0.71) - 0.078), Math.max(0, Math.abs(z) - 0.143)); f = Math.max(f, 0.12 - d * 0.9); }   // 布搭在硬枕上，从枕边斜着垂下去（不会被枕角戳穿，也不成一个方块）
        if (x > -0.555) f = Math.max(f, quiltTop(x, z));
        return f;
      };
      const cg = new T.PlaneGeometry(0.44, 0.4, 44, 40); cg.rotateX(-Math.PI / 2); cg.rotateY(0.12);
      const cp = cg.attributes.position;
      for (let i = 0; i < cp.count; i++) {
        const x = cp.getX(i) + HX + 0.03, z = cp.getZ(i), dx = x - HX;
        const s = Math.hypot(dx / RX, z / RZ);
        const yHead = s < 1 ? HY + (RY + 0.008) * Math.sqrt(1 - s * s) : -1;
        const yDrape = HY + 0.047 - Math.max(0, s - 0.85) * 0.12;
        const nose = 0.006 * g1(dx - 0.03, 0.016) * g1(z, 0.013);
        const fold = 0.004 * Math.sin(x * 70 + z * 24) * Math.min(1, Math.max(0, s - 0.9));
        cp.setXYZ(i, x, Math.max(yHead + nose, yDrape + fold, floorAt(x, z) + 0.005), z);
      }
      cg.computeVertexNormals();
      const veil = new T.Mesh(cg, clothMat); veil.castShadow = veil.receiveShadow = true; pingOnBed.add(veil);

      // 一口小薄棺：停在两条长凳上，头高头宽、脚低脚窄，棺盖拱起、头上那截探出去往上翘（一眼就认得出是棺材）
      const pingCoffin = group(5.6, 0, 2.0); prop('pingCoffin', pingCoffin, false);
      const cofWood = std({ color: 0x6a4c3a, map: tex(X.wood(29, [70, 52, 40], [110, 84, 64])), roughness: 0.38 });   // 旧黑漆，漆面的反光把棺材的弧线勾出来
      const cofDark = std({ color: 0x1e140d, roughness: 0.9 });
      for (const bx of [-0.42, 0.4]) {      // 两条长凳
        box(0.16, 0.05, 0.66, cofDark, bx, 0.235, 0, { parent: pingCoffin });
        for (const bz of [-0.27, 0.27]) box(0.05, 0.215, 0.05, cofDark, bx, 0.105, bz, { parent: pingCoffin });
      }
      const X0 = -0.62, LEN = 1.24, BASE = 0.26;
      const kOf = x => Math.min(1, Math.max(0, (x - X0) / LEN));
      const Hb = k => 0.5 - 0.22 * k, Wb = k => 0.52 - 0.16 * k;
      // 把一个 1×1×1 的细分方块按函数捏成想要的形状：u 沿长（0 头 → 1 脚），v 由下到上，w 由 -1 到 1 横跨宽度
      const shape = (segX, segZ, fn) => {
        const g = new T.BoxGeometry(1, 1, 1, segX, 2, segZ), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const v = fn(p.getX(i) + 0.5, p.getY(i) + 0.5, p.getZ(i) * 2); p.setXYZ(i, v[0], v[1], v[2]); }
        g.computeVertexNormals(); return g;
      };
      const cofBody = new T.Mesh(shape(16, 6, (u, v, w) => [X0 + u * LEN, BASE + v * Hb(u), w * 0.5 * Wb(u) * (1 + 0.05 * Math.sin(Math.PI * v))]), cofWood);
      cofBody.castShadow = cofBody.receiveShadow = true; pingCoffin.add(cofBody);
      const LX0 = X0 - 0.15, LLEN = LEN + 0.19;
      const cofLid = new T.Mesh(shape(40, 10, (u, v, w) => {
        const x = LX0 + u * LLEN, k = kOf(x), over = Math.max(0, (X0 - x) / 0.15), tail = Math.max(0, (x - X0 - LEN) / 0.04);
        const y0 = BASE + Hb(k) + 0.16 * over * over + 0.02 * tail;
        return [x, y0 + v * (0.05 + 0.03 * (1 - k) + 0.06 * (1 - w * w)), w * 0.5 * (Wb(k) + 0.07) * (1 + 0.12 * over)];
      }), cofWood);
      cofLid.castShadow = cofLid.receiveShadow = true; pingCoffin.add(cofLid);
      plane(Wb(0) - 0.08, Hb(0) - 0.1, cofDark, X0 - 0.004, BASE + Hb(0) / 2, 0, -Math.PI / 2, { parent: pingCoffin });   // 头档上嵌着的一块深色木板
      const cofLight = new T.PointLight(0xc8d2dc, 0, 4.5, 2); cofLight.position.set(5.0, 1.9, 1.2); cofLight.visible = false; root.add(cofLight); refs.coffinLight = cofLight;   // 只在结局里打开：场景里点光源已经很多，平时不让它参与计算
    }
    // 祖父的木箱（两位数锁）
    const chest = group(6.6, 0, 0.75); refs.chestGroup = chest;
    box(0.6, 0.5, 0.8, M.woodL, 0, 0.25, 0, { parent: chest });
    const chestLid = group(-0.3, 0.5, 0, chest); box(0.62, 0.07, 0.82, M.woodL, 0.3, 0.035, 0, { parent: chestLid }); refs.chestLid = chestLid;
    box(0.02, 0.09, 0.12, M.brass, -0.31, 0.4, 0, { parent: chest });
    tag(chest, 'chest'); col(6.25, 6.95, 0.3, 1.2);
    refs.chestOpen = 0; updaters.push((t, dt) => {
      chestLid.rotation.z += ((refs.chestOpen ? 1.3 : 0) - chestLid.rotation.z) * Math.min(1, dt * 3);
      if (refs.chestModelLid) refs.chestModelLid.rotation.x += ((refs.chestOpen ? -1.3 : 0) - refs.chestModelLid.rotation.x) * Math.min(1, dt * 3);
    });

    // =========================================================
    // 后堂（外间 + 布帘后的内间）
    // =========================================================
    const HH = 3.8;
    room(-2.6, 2.6, -7.4, -3.5, HH, M.stone, null);
    // 顶棚（留出阁楼的检修口）
    box(5.5, 0.1, 3.2, M.woodD, 0, HH + 0.05, -5.95, { unit: 1.6, cast: false });
    box(3.7, 0.1, 0.75, M.woodD, 0.85, HH + 0.05, -3.97, { unit: 1.6, cast: false });
    box(0.35, 0.1, 0.75, M.woodD, -2.42, HH + 0.05, -3.97, { cast: false });
    wall('z', -2.75, -7.55, -3.35, [], { H: HH + 0.1 });
    wall('z', 2.75, -7.55, -3.35, [], { H: HH + 0.1 });
    wall('x', -7.55, -2.9, 2.9, [], { H: HH + 0.1 });
    // 隔断（内间入口在东侧，挂布帘）
    wall('x', -5.7, -2.6, 2.6, [{ a: 1.3, b: 2.45, top: 2.5 }], { H: HH, th: 0.2 });
    const innerGeo = new T.PlaneGeometry(1.15, 2.5, 8, 12);
    // 独立的布帘材质 + 径向烛光透光贴图：平时完全暗，第 5 天子时帘后点灯时透出暖黄烛光，清晰映出女人的剪影
    const innerGlowMap = (() => {
      const c = document.createElement('canvas'); c.width = 128; c.height = 256; const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 168, 10, 64, 150, 118);
      gr.addColorStop(0, '#ffd488'); gr.addColorStop(0.55, '#b86826'); gr.addColorStop(1, '#261208');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 256);
      return tex(c);
    })();
    const innerMat = M.cloth.clone();
    innerMat.emissive = new T.Color(0xffb460);
    innerMat.emissiveMap = innerGlowMap;
    innerMat.emissiveIntensity = 0;
    refs.innerGlowTarget = 0;
    const inner = new T.Mesh(innerGeo, innerMat); inner.position.set(1.875, 1.25, -5.62); root.add(inner); tag(inner, 'innerCurtain');
    refs.innerCol = col(1.3, 2.45, -5.85, -5.55); let innerOpen = 0;
    updaters.push((t, dt) => {
      const s = inner.scale.y + ((innerOpen ? 0.25 : 1) - inner.scale.y) * Math.min(1, dt * 2.5);
      inner.scale.y = s; inner.position.y = 2.5 - 1.25 * s;
      const flk = refs.innerGlowTarget > 0 ? (1 + Math.sin(t * 8.5) * 0.05 + Math.sin(t * 14.3) * 0.03) : 1;
      innerMat.emissiveIntensity += (refs.innerGlowTarget * flk - innerMat.emissiveIntensity) * Math.min(1, dt * 3.2);
    });
    // 牌位架
    const rack = group(-0.4, 0, -5.42);
    refs.rackGroup = rack; col(-1.75, 0.95, -5.66, -5.2); // 牌位架挡住人
    refs.oldRack = [box(2.6, 1.9, 0.36, M.altar, 0, 0.95, 0, { parent: rack }), box(2.7, 0.06, 0.42, M.altar, 0, 1.92, 0, { parent: rack }), box(2.5, 0.04, 0.3, M.woodD, 0, 1.0, 0.05, { parent: rack })];
    refs.tabletSlots = [-0.9, -0.45, 0, 0.45, 0.9].map(x => V(-0.4 + x, 1.25, -5.22));
    refs.tablets = [];
    const TAB = ['高祖沈公德昌', '曾祖沈公仁和', '曾祖母王氏', '祖母李氏'];
    TAB.forEach((name, i) => {
      const tg = group(0, 0, 0); tg.position.copy(refs.tabletSlots[i]);
      tg.userData.old = [box(0.16, 0.05, 0.08, M.altar, 0, -0.22, 0, { parent: tg })];
      tg.userData.face = plane(0.13, 0.42, std({ map: langTex(() => X.tablet(name)), roughness: 0.5 }), 0, 0.02, 0.03, 0, { parent: tg });
      tg.userData.old.push(box(0.14, 0.43, 0.04, M.altar, 0, 0.02, 0, { parent: tg }));
      tag(tg, 'tablet'); refs.tablets.push({ g: tg, name, slot: i });
    });
    const overturned = group(0, 0, 0); overturned.position.copy(refs.tabletSlots[4]);
    overturned.userData.old = [box(0.16, 0.05, 0.08, M.altar, 0, -0.22, 0, { parent: overturned })];
    overturned.userData.face = plane(0.13, 0.42, std({ map: tex(X.tablet("", true)), roughness: 0.8 }), 0, 0.02, 0.03, 0, { parent: overturned });
    overturned.userData.old.push(box(0.14, 0.43, 0.04, M.altar, 0, 0.02, 0, { parent: overturned })); tag(overturned, 'overturned'); refs.overturned = overturned;
    updaters.push((t, dt) => { for (const tb of refs.tablets) tb.g.position.lerp(refs.tabletSlots[tb.slot], Math.min(1, dt * 6)); });
    // 牌位前的小碗（压着纸条二）
    prop('bowl', tag(cyl(0.06, 0.035, 0.045, M.ceramic, -1.25, 1.045, -5.12, { seg: 16 }), 'bowl'));
    prop('note2', plane(0.09, 0.06, noteTex, -1.1, 1.024, -5.1, 0)).rotation.x = -Math.PI / 2;
    // 暗格（牌位架正中下方）与第五盏灯
    const niche = group(-0.4, 0.55, -5.22);
    const nicheDoor = group(-0.22, 0, 0, niche); box(0.44, 0.36, 0.03, M.woodD, 0.22, 0, 0.02, { parent: nicheDoor }); refs.nicheDoor = nicheDoor;
    box(0.4, 0.34, 0.3, M.black, 0, 0, -0.16, { parent: niche, cast: false });
    const fifth = group(0, -0.17, -0.12, niche); prop('fifthLamp', fifth, false);
    const fifthOld = [
      cyl(0.05, 0.06, 0.03, M.bronze, 0, 0.015, 0, { parent: fifth }),
      cyl(0.012, 0.016, 0.1, M.bronze, 0, 0.08, 0, { parent: fifth }),
      cyl(0.07, 0.035, 0.04, M.bronze, 0, 0.15, 0, { parent: fifth }),
    ];
    refs.fifthOld = fifthOld;
    const fifthPlate = plane(0.04, 0.09, std({ map: langTex(() => X.nameTag('平')), roughness: 0.6 }), 0, 0.05, 0.065, 0, { parent: fifth });
    refs.fifthFlame = addFlame(fifth, 0.01, 0.21, 0, 0.8);
    tag(niche, 'niche'); refs.nichePos = V(-0.4, 0.6, -5.22);
    refs.nicheOpen = 0; updaters.push((t, dt) => { nicheDoor.rotation.y += ((refs.nicheOpen ? -1.6 : 0) - nicheDoor.rotation.y) * Math.min(1, dt * 3); });
    const nicheGlow = new T.PointLight(0xffb060, 0.0, 2.5, 2); nicheGlow.position.set(-0.4, 0.6, -5.0); root.add(nicheGlow); refs.nicheGlow = nicheGlow;
    // 供台（第 3 天摆祭品）
    const offer = group(-0.4, 0, -4.78);
    box(1.4, 0.05, 0.5, M.woodL, 0, 0.72, 0, { parent: offer });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(0.05, 0.7, 0.05, M.woodL, sx * 0.65, 0.35, sz * 0.2, { parent: offer });
    refs.offerSlots = [-0.5, -0.17, 0.17, 0.5].map(x => V(-0.4 + x, 0.76, -4.78));
    refs.offerItems = [];
    const lathe2 = (pts, mat, y, par) => { const m = new T.Mesh(new T.LatheGeometry(pts.map(([x, yy]) => new T.Vector2(x, yy)), 24), mat); m.position.y = y; m.castShadow = true; par.add(m); return m; };
    const mkOffer = i => {
      const g = new T.Group(); root.add(g); const y0 = -0.035;
      if (i === 0) {        // 糖瓜：一碟子琥珀色的小圆糖
        lathe2([[0, 0], [0.07, 0], [0.085, 0.012], [0.08, 0.016], [0, 0.008]], M.ceramic, y0, g);
        for (const [x, z] of [[0, 0], [0.032, 0.02], [-0.03, 0.022], [0.005, -0.034]]) { const s = new T.Mesh(new T.SphereGeometry(0.022, 12, 8), std({ color: 0xb8782a, roughness: 0.35 })); s.position.set(x, y0 + 0.03, z); s.scale.y = 0.8; g.add(s); }
      } else if (i === 1) { // 清水：一只粗瓷碗，盛着水
        lathe2([[0, 0], [0.03, 0], [0.034, 0.008], [0.06, 0.04], [0.064, 0.05], [0.058, 0.05], [0.026, 0.012], [0, 0.012]], M.ceramic, y0, g);
        const w = new T.Mesh(new T.CircleGeometry(0.056, 20), std({ color: 0x3a4248, roughness: 0.05, metalness: 0.2 })); w.rotation.x = -Math.PI / 2; w.position.y = y0 + 0.042; g.add(w);
      } else if (i === 2) { // 香：小香筒插着三支香
        lathe2([[0, 0], [0.03, 0], [0.032, 0.06], [0.036, 0.065], [0, 0.065]], std({ color: 0x5a3a24, roughness: 0.8 }), y0, g);
        for (let k = 0; k < 3; k++) { const st = cyl(0.002, 0.002, 0.16, std({ color: 0x7a2a16 }), (k - 1) * 0.01, y0 + 0.14, 0, { parent: g, seg: 4, cast: false }); st.rotation.z = (k - 1) * 0.07; }
      } else {              // 灯油：小油壶
        lathe2([[0, 0], [0.035, 0], [0.05, 0.03], [0.045, 0.06], [0.018, 0.075], [0.02, 0.09], [0, 0.09]], std({ color: 0x2a1f16, roughness: 0.25, metalness: 0.1 }), y0, g);
      }
      g.visible = false; return g;
    };
    for (let i = 0; i < 4; i++) refs.offerItems.push(mkOffer(i));
    tag(offer, 'offerTable'); col(-1.15, 0.35, -5.05, -4.5);
    // 祭单（墙上：随语言动态切换中/英）
    tag(plane(0.4, 0.6, std({ map: langTex(() => X.offerListTex()), roughness: 0.9 }), -2.58, 1.6, -4.4, Math.PI / 2), 'offerList');
    // 内间：铜镜、暗格背面
    const mirrorG = group(-1.6, 0, -7.05);
    box(0.08, 1.0, 0.08, M.woodD, 0, 0.5, 0, { parent: mirrorG });
    cyl(0.32, 0.32, 0.04, M.bronze, 0, 1.3, 0, { parent: mirrorG, seg: 32 }).rotation.x = Math.PI / 2;
    const mirrorFace = new T.Mesh(new T.CircleGeometry(0.29, 32), new T.MeshBasicMaterial({ map: tex(X.mirror(false)) })); mirrorFace.position.set(0, 1.3, 0.025); mirrorG.add(mirrorFace); refs.mirrorFace = mirrorFace;
    refs.mirrorChild = tex(X.mirror(true));
    const mirrorClothMat = (() => {
      const cv = document.createElement('canvas'); cv.width = cv.height = 256; const g = cv.getContext('2d');
      g.fillStyle = '#4e4438'; g.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 256; i += 6) { g.fillStyle = 'rgba(255,240,220,0.035)'; g.fillRect(i, 0, 2, 256); g.fillRect(0, i, 256, 2); }
      // 淡淡的孩子香灰小手印
      g.fillStyle = 'rgba(22,16,12,0.55)';
      g.beginPath(); g.ellipse(134, 154, 24, 28, -0.15, 0, 7); g.fill();
      [[108, 122, 6, 17, -0.38], [122, 112, 6, 20, -0.14], [136, 108, 6, 21, 0.05], [150, 114, 6, 19, 0.24], [162, 136, 6, 15, 0.52]].forEach(([x, y, rx, ry, r]) => {
        g.beginPath(); g.ellipse(x, y, rx, ry, r, 0, 7); g.fill();
      });
      return std({ map: tex(cv), roughness: 0.96, side: T.DoubleSide });
    })();
    const mirrorCloth = plane(0.7, 0.7, mirrorClothMat, 0, 1.3, 0.05, 0, { parent: mirrorG }); prop('mirrorCloth', mirrorCloth);
    tag(mirrorG, 'mirror'); col(-1.75, -1.45, -7.2, -6.9);
    // 嵌墙木框 + 北斗七星木匣（略微内嵌进墙体，消除悬浮感）
    box(0.58, 0.52, 0.06, M.woodD, -0.4, 0.6, -5.81);
    const nicheBack = box(0.5, 0.45, 0.18, M.woodD, -0.4, 0.6, -5.86); tag(nicheBack, 'nicheBack'); refs.nicheBack = nicheBack;
    // 第 7 天：后堂内间北斗木匣下方暗缝里的生锈井锁钥匙（裹着旧灯芯纸条；判定盒略向内间突出免遮挡）
    const wellKeyG = group(-0.4, 0.28, -5.98); prop('wellKey', wellKeyG, false);
    const rustIron = std({ color: 0x4a3426, metalness: 0.55, roughness: 0.72 });
    plane(0.11, 0.08, noteTex, 0, 0.005, -0.02, 0, { parent: wellKeyG }).rotation.x = -Math.PI / 2;
    box(0.10, 0.012, 0.025, rustIron, 0, 0.015, -0.02, { parent: wellKeyG });
    cyl(0.022, 0.022, 0.012, rustIron, -0.055, 0.015, -0.02, { parent: wellKeyG, seg: 12 });
    box(0.45, 0.38, 0.38, new T.MeshBasicMaterial({ visible: false }), 0, 0.05, -0.10, { parent: wellKeyG, cast: false });
    tag(wellKeyG, 'wellKey');
    const hall2 = new T.PointLight(0xffb070, 1.0, 5, 2); hall2.position.set(-0.4, 2.4, -4.4); root.add(hall2); refs.hall2Light = hall2;
    const innerL = new T.PointLight(0xd0c0a0, 0.5, 3.5, 2); innerL.position.set(0.5, 2.2, -6.6); root.add(innerL); refs.innerLight = innerL;
    // 阁楼检修口与梯子
    const ladder = group(-1.6, 0, -4.3); prop('ladder', ladder, false);
    { const lean = group(0, 0, 0.75, ladder); lean.rotation.x = -0.12;            // 底脚在外，顶端搭在方口边上
      for (const sx of [-1, 1]) box(0.05, 4.0, 0.05, M.woodL, sx * 0.22, 2.0, 0, { parent: lean });
      for (let k = 0; k < 11; k++) box(0.44, 0.035, 0.035, M.woodL, 0, 0.3 + k * 0.34, 0, { parent: lean }); }
    tag(ladder, 'ladder');
    tag(prop('hatchHit', box(1.5, 1.25, 1.5, new T.MeshBasicMaterial({ visible: false }), -1.6, HH - 0.55, -3.97, { cast: false })), 'hatch');

    // =========================================================
    // 阁楼（level 1）
    // =========================================================
    const AY = 3.85; refs.atticY = AY;
    box(5.4, 0.1, 3.2, M.woodD, 0, AY - 0.05, -5.95, { unit: 1.4, cast: false });
    box(3.7, 0.1, 1.0, M.woodD, 0.85, AY - 0.05, -3.85, { unit: 1.4, cast: false }); box(0.45, 0.1, 1.0, M.woodD, -2.47, AY - 0.05, -3.85, { cast: false });
    col(-2.25, -1.0, -4.35, -3.6, 1);
    for (const s of [-1, 1]) { const rf = box(5.4, 0.08, 2.4, M.woodD, 0, AY + 1.35, -5.45 + s * 1.0, { unit: 1.4 }); rf.rotation.x = s * 0.5; }
    box(0.2, 1.6, 4.2, M.woodD, -2.7, AY + 0.8, -5.45); box(0.2, 1.6, 4.2, M.woodD, 2.7, AY + 0.8, -5.45);
    box(5.4, 1.6, 0.2, M.woodD, 0, AY + 0.8, -7.5); box(5.4, 1.6, 0.2, M.woodD, 0, AY + 0.8, -3.4);
    col(-2.9, 2.9, -7.7, -7.35, 1); col(-2.9, 2.9, -3.55, -3.2, 1); col(-2.9, -2.55, -7.7, -3.2, 1); col(2.55, 2.9, -7.7, -3.2, 1);
    const jar = group(1.2, AY, -6.6); refs.jarGroup = jar; cyl(0.14, 0.11, 0.3, std({ color: 0x5a4a3a, roughness: 0.7 }), 0, 0.15, 0, { parent: jar, seg: 16 }); tag(jar, 'ashJar'); col(1.0, 1.4, -6.8, -6.4, 1);
    const coat = group(-0.8, AY, -6.9); refs.coatGroup = coat; box(0.6, 0.32, 0.4, M.woodL, 0, 0.16, 0, { parent: coat });
    const coatCloth = box(0.5, 0.06, 0.33, std({ color: 0x4a3426, roughness: 1 }), 0, 0.3, 0, { parent: coat }); coatCloth.visible = false; refs.coatCloth = coatCloth;
    const coatLid = group(0, 0.32, -0.2, coat); box(0.62, 0.05, 0.42, M.woodL, 0, 0.025, 0.2, { parent: coatLid }); box(0.05, 0.07, 0.02, M.brass, 0, -0.01, 0.415, { parent: coatLid });
    refs.coatBoxOpen = 0; updaters.push((t, dt) => {
      const target = refs.coatBoxOpen ? -1.4 : 0;
      coatLid.rotation.x += (target - coatLid.rotation.x) * Math.min(1, dt * 3);
      if (refs.coatModelLid) refs.coatModelLid.rotation.x += (target - refs.coatModelLid.rotation.x) * Math.min(1, dt * 3);
      if (refs.coatModelCloth) refs.coatModelCloth.visible = !!refs.coatBoxOpen;
      else coatCloth.visible = !!refs.coatBoxOpen;
    }); tag(coat, 'coat'); col(-1.15, -0.45, -7.15, -6.65, 1);
    tag(box(1.5, 0.7, 1.4, new T.MeshBasicMaterial({ visible: false }), -1.6, AY + 0.35, -3.97, { cast: false }), 'hatchDown'); // 点击范围做大：走到楼口附近就能下
    const atticL = new T.PointLight(0xffa070, 0.0, 5, 2); atticL.position.set(0, AY + 1.0, -5.5); root.add(atticL); refs.atticLight = atticL;
    { const sp = new T.SpotLight(0xff5a2a, 0, 9, 0.55, 0.6, 1.0); sp.position.set(0.0, AY + 0.95, -7.2); sp.target.position.set(-0.5, AY, -5.3); root.add(sp, sp.target); refs.atticSun = sp;
      const rp = new T.PointLight(0xff5030, 0, 4.5, 2); rp.position.set(0.0, AY + 0.8, -6.95); root.add(rp); refs.atticGlow = rp;   // 小窗边一团红光
      // 第 9 天夕阳血红：从小窗透进阁楼的斜红光柱
      const abMat = new T.MeshBasicMaterial({ map: glowTex, color: 0xff4c24, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
      const ab = new T.Mesh(new T.ConeGeometry(0.9, 2.8, 16, 1, true), abMat);
      ab.position.set(-0.22, AY + 0.52, -6.15); ab.rotation.set(1.22, 0, 0.14); ab.renderOrder = 5; root.add(ab);
      refs.atticBeam = abMat;
      // 阁楼里堆着的旧东西：破竹筐、一卷草席、几块旧木板，不再空荡荡
      const junk = std({ color: 0x3a2a1c, roughness: 1 });
      cyl(0.22, 0.17, 0.3, junk, 1.9, AY + 0.15, -6.9, { seg: 10 }); cyl(0.12, 0.12, 0.9, std({ color: 0x6a5a3a, roughness: 1 }), -2.0, AY + 0.12, -6.2, { seg: 10 }).rotation.x = Math.PI / 2;
      for (let k = 0; k < 3; k++) { const b = box(1.1, 0.03, 0.18, M.woodD, 1.6 + k * 0.05, AY + 0.03 + k * 0.03, -4.4 - k * 0.2); b.rotation.y = 0.2 * k; }
      box(0.5, 0.4, 0.4, M.woodD, -2.1, AY + 0.2, -7.0); }
    tag(plane(0.5, 0.5, new T.MeshBasicMaterial({ color: 0xc05030 }), 0, AY + 0.9, -7.38, 0), 'atticWindow'); refs.atticWin = root.children[root.children.length - 1];

    // =========================================================
    // 天井（露天）
    // =========================================================
    box(6.8, 0.1, 5.4, M.court, 0, -0.055, 6.05, { unit: 1.8, cast: false });
    const snowPlane = prop("snow", tag(plane(6.4, 5.1, M.snow, 0, 0.012, 6.05, 0, { unit: 1.5 }), "snowYard"), false); snowPlane.rotation.x = -Math.PI / 2; snowPlane.rotation.z = 0;
    function capWall(len, x, z, along, h = 3.0) {
      if (along === 'x') { box(len, h, 0.3, M.white, x, h / 2, z, { unit: 2.4 }); col(x - len / 2, x + len / 2, z - 0.15, z + 0.15); box(len + 0.2, 0.16, 0.6, M.tileCap, x, h + 0.08, z); }
      else { box(0.3, h, len, M.white, x, h / 2, z, { unit: 2.4 }); col(x - 0.15, x + 0.15, z - len / 2, z + len / 2); box(0.6, 0.16, len + 0.2, M.tileCap, x, h + 0.08, z); }
    }
    capWall(5.4, -3.5, 6.05, 'z'); capWall(5.4, 3.5, 6.05, 'z'); capWall(7.3, 0, 8.75, 'x');
    for (const sx of [-1, 1]) { box(1.0, 2.6, 0.1, M.lac, sx * 0.52, 1.3, 8.58, { unit: 1.5 }); }
    const gateCouplet = group(0, 0, 0); prop('gateCouplet', gateCouplet, false);
    for (const sx of [-1, 1]) plane(0.22, 1.5, M.redPaper, sx * 1.25, 1.6, 8.58, Math.PI, { parent: gateCouplet });
    tag(gateCouplet, 'gateCouplet');
    tag(group(0, 0, 0), 'yardGate');
    const yardGateHit = plane(2.0, 2.6, new T.MeshBasicMaterial({ visible: false }), 0, 1.3, 8.5, Math.PI); tag(yardGateHit, 'yardGate');
    // 井
    const well = group(-1.6, 0, 6.4);
    cyl(0.55, 0.6, 0.62, M.grey, 0, 0.31, 0, { parent: well, seg: 24 });
    cyl(0.42, 0.42, 0.63, M.black, 0, 0.32, 0, { parent: well, seg: 24, cast: false });
    const slab = box(1.0, 0.1, 0.9, M.grey, 0.05, 0.67, 0, { parent: well }); slab.rotation.y = 0.2; refs.slab = slab;
    // 第 7 天：压在井口石板上的生锈铁链与旧铜锁
    const wellChain = group(0.05, 0.73, 0, well); wellChain.rotation.y = 0.2; prop('wellChain', wellChain, false);
    const chainIron = std({ color: 0x3b2c24, metalness: 0.65, roughness: 0.75 });
    box(1.02, 0.032, 0.045, chainIron, 0, 0, 0, { parent: wellChain });
    box(0.045, 0.032, 0.92, chainIron, 0, 0, 0, { parent: wellChain });
    box(0.08, 0.07, 0.05, M.brass, 0.06, 0.03, 0.44, { parent: wellChain });
    tag(well, 'well'); col(-2.25, -0.95, 5.75, 7.05);
    refs.slabOpen = 0; updaters.push((t, dt) => { slab.position.x += ((refs.slabOpen ? 0.75 : 0.05) - slab.position.x) * Math.min(1, dt * 2); slab.position.y += ((refs.slabOpen ? 0.35 : 0.67) - slab.position.y) * Math.min(1, dt * 2); });
    // 大香炉
    const big = group(1.5, 0, 6.6);
    { const base = new T.Mesh(new T.CylinderGeometry(0.5, 0.56, 0.32, 8), M.grey); base.position.y = 0.16; base.castShadow = base.receiveShadow = true; big.add(base);
      const prof = [[0.0, 0.0], [0.22, 0.0], [0.33, 0.05], [0.4, 0.16], [0.42, 0.3], [0.4, 0.4], [0.44, 0.44], [0.45, 0.47], [0.4, 0.47], [0.37, 0.42], [0.0, 0.42]].map(([x, y]) => new T.Vector2(x, y));
      const body = new T.Mesh(new T.LatheGeometry(prof, 40), M.bronze); body.position.y = 0.52; body.castShadow = body.receiveShadow = true; big.add(body);
      for (let k = 0; k < 3; k++) { const a = k * Math.PI * 2 / 3 + 0.5, leg = cyl(0.045, 0.03, 0.22, M.bronze, Math.cos(a) * 0.27, 0.43, Math.sin(a) * 0.27, { parent: big, seg: 10 }); leg.rotation.z = Math.cos(a) * 0.12; leg.rotation.x = -Math.sin(a) * 0.12; }
      for (const s of [-1, 1]) { const ear = new T.Mesh(new T.TorusGeometry(0.07, 0.018, 8, 16, Math.PI), M.bronze); ear.position.set(s * 0.43, 1.0, 0); ear.rotation.y = Math.PI / 2; ear.castShadow = true; big.add(ear); }
      const ash = cyl(0.36, 0.36, 0.02, std({ color: 0x8a8378, roughness: 1 }), 0, 0.9, 0, { parent: big, seg: 32 }); ash.receiveShadow = true; }
    tag(big, 'burner'); col(1.0, 2.0, 6.1, 7.1);
    // 靠墙的梯子（第 9 天搬进后堂）
    const yardLadder = group(3.2, 0, 5.2); prop('yardLadder', yardLadder);
    { const lean = group(-0.42, 0, 0, yardLadder); lean.rotation.z = -0.15;      // 底脚离墙一点，顶端靠在墙上
      for (const sx of [-1, 1]) box(0.05, 2.75, 0.05, M.woodL, 0, 1.375, sx * 0.22, { parent: lean });
      for (let k = 0; k < 7; k++) box(0.035, 0.035, 0.44, M.woodL, 0, 0.3 + k * 0.36, 0, { parent: lean }); }
    box(0.35, 2.6, 0.75, new T.MeshBasicMaterial({ visible: false }), -0.25, 1.3, 0, { parent: yardLadder, cast: false }); // 好点中的范围
    tag(yardLadder, 'yardLadder');
    // 窗外的小孩（影子剪影，只在你站在前堂时出现）
    // 窗纸上的小孩影子：头和肩膀，比家人的影子清楚一点（窗外光亮，太虚会被冲掉）
    const boyCan = document.createElement('canvas'); boyCan.width = 256; boyCan.height = 256;
    { const g = boyCan.getContext('2d'); g.filter = 'blur(5px)'; g.fillStyle = 'rgba(18,12,10,0.9)';
      g.beginPath(); g.ellipse(128, 92, 34, 40, 0, 0, Math.PI * 2); g.fill();                 // 头
      g.beginPath(); g.moveTo(52, 256); g.quadraticCurveTo(60, 150, 128, 140); g.quadraticCurveTo(196, 150, 204, 256); g.fill(); // 肩
      g.beginPath(); g.ellipse(100, 70, 10, 14, -0.5, 0, Math.PI * 2); g.ellipse(156, 70, 10, 14, 0.5, 0, Math.PI * 2); g.fill(); } // 两个小髻
    const boyOut = plane(0.62, 0.62, new T.MeshBasicMaterial({ map: new T.CanvasTexture(boyCan), transparent: true, opacity: 0, depthWrite: false, fog: false }), -1.9, 1.38, DD - 0.04, Math.PI, { receive: false });
    boyOut.renderOrder = 6;
    refs.boyWindow = { mesh: boyOut, on: 0 };
    updaters.push((t, dt) => { const m = boyOut.material; m.opacity += ((refs.boyWindow.on ? 0.92 : 0) - m.opacity) * Math.min(1, dt * 3); boyOut.visible = m.opacity > 0.01; });

    // =========================================================
    // 光
    // =========================================================
    scene.background = new T.Color(0xf2ead8); scene.fog = new T.FogExp2(0xf2ead8, 0);
    const hemi = new T.HemisphereLight(0xb7bcc0, 0x2e241a, 0.32); root.add(hemi);
    const sun = new T.DirectionalLight(0xffdcae, 5.5);
    sun.position.set(-1.9, 7.5, 11.5); sun.target.position.set(-1.9, 0, 1.0);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
    sun.shadow.bias = -0.0025; sun.shadow.normalBias = 0.08; root.add(sun); root.add(sun.target);
    const bounce = new T.PointLight(0xffd6a0, 1.6, 5, 2); bounce.position.set(-1.3, 0.4, 1.2); root.add(bounce);
    const fill = new T.PointLight(0xffc48a, 0.8, 7, 2); fill.position.set(0.5, 3.2, 0.5); root.add(fill);
    const yardFill = new T.PointLight(0xffffff, 0.0, 8, 2); yardFill.position.set(0, 2.5, 6); root.add(yardFill);
    refs.lights = { hemi, sun, bounce, fill, yardFill };
    function setLight(p) {
      scene.background.set(p.sky); hemi.color.set(p.hemiSky || 0xb7bcc0); hemi.intensity = p.hemi * 0.4; refs.hemiBase = hemi.intensity; // 整体压暗，靠烛火和灯笼照亮
      sun.color.set(p.sunColor || 0xffdcae); sun.intensity = p.sun * 0.55; bounce.intensity = (p.bounce ?? (p.sun > 0 ? 1.6 * p.sun / 5.5 : 0)) * 0.5;
      fill.intensity = (p.fill ?? 0.8) * 0.3; yardFill.intensity = (p.yard ?? (p.sun > 0 ? 1.0 : 0)) * 0.6; yardFill.color.set(p.yardColor || 0xffffff);
      paperGlowMat.color.set(p.sky); paperGlowMat.opacity = p.sun > 0 ? 0.08 + 0.18 * Math.min(1, p.sun / 5.5) : 0.08;
      scene.fog.color.set(p.fogColor || 0x1a1410); scene.fog.density = p.fog || 0.035; // 薄雾，让远处沉进暗里
      westLight.intensity = (p.side ?? 0.9) * 0.6; refs.hall2Light.intensity = p.hall2 ?? 1.0; refs.innerLight.intensity = p.inner ?? 0.5;
      lampLight.base = p.lamps ?? 2.6; for (const r of flames) if (r.light && r.light !== lampLight) r.base = 0.7 * (p.candles ?? 1);
      refs.atticLight.intensity = p.attic ?? 0.9;
      refs.atticSun.intensity = (p.atticRed || 0) * 2.5; refs.atticGlow.intensity = p.atticRed ? 3.5 : 0; refs.atticWin.material.color.set(p.atticRed ? 0xff7a48 : 0x40342c);
      if (refs.atticBeam) refs.atticBeam.opacity = p.atticRed ? 0.095 : 0;
      refs.slitMat.color.set(p.sun > 0 ? 0xfff0d0 : 0x0c1018); // 门缝的光跟着天色走，夜里是暗的
      refs.shaftBase = p.sun > 0 ? 0.025 + 0.04 * Math.min(1, p.sun / 5.5) : 0;
    }

    // =========================================================
    // 屋顶（从天井抬头能看见；之前缺着，墙顶上直接是天）
    // =========================================================
    const gableMat = std({ map: tex(cPl), color: 0xe9e3d6, roughness: 0.95, side: T.DoubleSide });
    // 屋顶（v3.5）：坡面带一点下凹的弧度（举折），两头有木博风板，正脊两头克制地起翘；
    // 每片坡面上盖一层斑驳的积雪（雪积在瓦沟里、屋脊和瓦垄露出来、檐口一道雪边），按天数切换薄 / 厚 / 无。
    const roofSnowMats = [], roofSnowMeshes = []; refs.roofSnowLevel = 0;
    const bargeMat = std({ color: 0x2a1c12, roughness: 0.92 });
    const ridgeMat = M.tileCap.clone(); ridgeMat.color.multiplyScalar(0.62);   // 正脊和脊头压暗一点，贴近青瓦（院墙的墙帽不变）
    // 斑驳积雪贴图：u 沿屋脊方向，v 从屋檐（0）到屋脊（1）；cols 是这片坡面上的瓦垄数，雪沟和瓦沟对齐
    function roofSnowTex(cols, seed, less) {
      const W2 = 512, H2 = 256, c = document.createElement('canvas'); c.width = W2; c.height = H2;
      const g = c.getContext('2d'), img = g.createImageData(W2, H2), D = img.data;
      const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453; return s - Math.floor(s); };
      const vnoise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
        const a = hash(xi, yi), b = hash(xi + 1, yi), c2 = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
        return a + (b - a) * sx + (c2 - a) * sy + (a - b - c2 + d) * sx * sy; };
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
        const u = x / W2, v = 1 - y / H2;                                   // 画布上方是屋脊
        const ph = (u * cols) % 1, trough = Math.pow(Math.cos(Math.PI * ph), 2);   // 1 = 瓦沟，0 = 瓦垄顶
        const n1 = vnoise(u * 7, v * 4) - 0.5, n2 = vnoise(u * 38, v * 20) - 0.5, n3 = vnoise(u * 3 + 11, v * 2 + 5);
        let a = 0.55 + 0.1 * trough * (0.4 + n3) + 0.6 * n1 + 0.16 * n2;   // 大块斑驳为主，瓦沟里的雪只是顺带，不画成斑马纹
        a += Math.max(0, 0.07 - v) / 0.07 * (0.35 + 0.4 * n2);             // 檐口一道不规则的雪边
        a -= Math.max(0, v - 0.86) / 0.14 * 0.45;                            // 屋脊附近被风吹薄
        a -= (Math.max(0, 0.035 - u) + Math.max(0, u - 0.965)) / 0.035 * 0.3; // 两头的边被风刮掉
        if (less) a -= 0.2;                                                  // 朝南、靠灯笼那面少一点
        { const t = Math.max(0, Math.min(1, (a - 0.36) / 0.3)); a = t * t * (3 - 2 * t); }   // 边缘羽化：雪斑和露瓦之间是渐变，不是硬切的锯齿
        const k = 4 * (y * W2 + x), sh = 0.9 + 0.1 * n2 + 0.06 * trough;
        D[k] = 182 * sh; D[k + 1] = 190 * sh; D[k + 2] = 200 * sh; D[k + 3] = a * 255;   // 冷灰青的旧雪，不是纯白
      }
      g.putImageData(img, 0, 0); const t = tex(c); t.anisotropy = 4; return t;
    }
    // 一片坡面：PlaneGeometry 沿坡向细分，往里压出一点下凹（sag），lift 是整片往外抬的距离（雪层用）
    function slopeGeo(len, slope, sag, lift, uvScale) {
      const geo = new T.PlaneGeometry(len, slope, 1, 12), pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) {
        const t = (pos.getY(i) + slope / 2) / slope;                          // 0 屋檐 → 1 屋脊
        pos.setZ(i, -sag * Math.sin(Math.PI * t) + lift);
        if (uvScale) uv.setXY(i, uv.getX(i) * len / 1.1, uv.getY(i) * slope / 1.1);
      }
      geo.computeVertexNormals(); return geo;
    }
    function roof(cx, cz, w, d, eaveY, ridgeY, alongZ, horn) {
      // alongZ：屋脊沿 z 方向（两坡朝东西）；否则屋脊沿 x 方向（两坡朝南北）
      const half = (alongZ ? w : d) / 2 + 0.8, len = (alongZ ? d : w) + 0.9;
      const slope = Math.hypot(half, ridgeY - eaveY), ang = Math.atan2(ridgeY - eaveY, half);
      const sag = Math.min(0.12, slope * 0.022);
      for (const s of [1, -1]) {
        const place = m => {
          m.rotation.order = 'YXZ';
          m.rotation.y = alongZ ? (s > 0 ? Math.PI / 2 : -Math.PI / 2) : (s > 0 ? 0 : Math.PI);
          m.rotation.x = -(Math.PI / 2 - ang);
          m.position.set(cx + (alongZ ? s * half / 2 : 0), (eaveY + ridgeY) / 2, cz + (alongZ ? 0 : s * half / 2));
          root.add(m); return m;
        };
        const p = place(new T.Mesh(slopeGeo(len, slope, sag, 0, true), M.tile)); p.castShadow = true; p.receiveShadow = true;
        // 积雪层：南坡（朝天井、挨着灯笼）和西坡少一点，北坡、东坡厚一点
        const less = alongZ ? s < 0 : s > 0;
        const sm = std({ map: roofSnowTex(Math.round(len / 1.1 * 8), cx * 3.1 + cz * 1.7 + s, less), roughness: 1, transparent: true, depthWrite: false, side: T.DoubleSide });
        const sn = place(new T.Mesh(slopeGeo(len, slope, sag, 0.03, false), sm)); sn.receiveShadow = true; sn.visible = false;
        roofSnowMats.push(sm); roofSnowMeshes.push(sn);
        // 檐口封檐板
        if (alongZ) box(0.1, 0.18, len, M.woodD, cx + s * half, eaveY - 0.02, cz, { cast: false });
        else box(len, 0.18, 0.1, M.woodD, cx, eaveY - 0.02, cz + s * half, { cast: false });
      }
      if (alongZ) box(0.34, 0.26, len, ridgeMat, cx, ridgeY + 0.08, cz); else box(len, 0.26, 0.34, ridgeMat, cx, ridgeY + 0.08, cz);
      // 两头的博风板：贴着瓦面的弧度，从屋檐一路到屋脊，像个“人”字，把瓦片的断面盖住
      { const bs = new T.Shape(), N = 16, top = [], rise = ridgeY - eaveY;
        for (let i = 0; i <= N; i++) { const u = -half + 2 * half * i / N, t = 1 - Math.abs(u) / half; top.push([u, eaveY + rise * t - sag * Math.sin(Math.PI * t) * Math.cos(ang) - 0.035]); }
        bs.moveTo(top[0][0], top[0][1]); top.forEach(([u, y]) => bs.lineTo(u, y));
        for (let i = N; i >= 0; i--) bs.lineTo(top[i][0], top[i][1] - 0.2);
        const bg = new T.ExtrudeGeometry(bs, { depth: 0.05, bevelEnabled: false });
        for (const s of [1, -1]) {
          const b = new T.Mesh(bg, bargeMat); b.castShadow = true;
          if (alongZ) b.position.set(cx, 0, cz + s * (len / 2 - 0.06));
          else { b.rotation.y = Math.PI / 2; b.position.set(cx + s * (len / 2 - 0.06), 0, cz); }
          root.add(b);
        }
      }
      // 正脊两头克制地起翘（脊头）：主屋大一点，厢房小一点
      if (horn > 0) { const R = horn, L0 = 0.45, hs = new T.Shape();
        hs.moveTo(0, -0.12); hs.lineTo(L0, -0.12);
        hs.quadraticCurveTo(L0 + 0.07, R * 0.45, L0 - 0.02, R);
        hs.quadraticCurveTo(L0 - 0.1, R * 1.08, L0 - 0.19, R * 0.9);
        hs.quadraticCurveTo(L0 - 0.2, R * 0.32, 0, 0.06); hs.lineTo(0, -0.12);
        const hg = new T.ExtrudeGeometry(hs, { depth: 0.26, bevelEnabled: false }); hg.translate(0, 0, -0.13);
        for (const s of [1, -1]) {
          const h = new T.Mesh(hg, ridgeMat); h.castShadow = true; h.scale.x = s;
          if (alongZ) { h.rotation.y = -Math.PI / 2; h.position.set(cx, ridgeY + 0.21, cz + s * (len / 2 - 0.35)); }
          else h.position.set(cx + s * (len / 2 - 0.35), ridgeY + 0.21, cz);
          root.add(h);
        }
      }
      // 两头的山墙三角，把屋顶下的空当封上（坡面下凹不到 12 厘米，山墙尖顶还在瓦面底下，不会戳出来）
      const span = (alongZ ? w : d) / 2 + 0.02;
      for (const s of [1, -1]) {
        const sh = new T.Shape(); sh.moveTo(-span, eaveY - 0.3); sh.lineTo(span, eaveY - 0.3); sh.lineTo(span, eaveY); sh.lineTo(0, ridgeY); sh.lineTo(-span, eaveY); sh.lineTo(-span, eaveY - 0.3);
        const gm = new T.Mesh(new T.ShapeGeometry(sh), gableMat); gm.castShadow = true; gm.receiveShadow = true;
        if (alongZ) gm.position.set(cx, 0, cz + s * (d / 2 + 0.02));
        else { gm.rotation.y = Math.PI / 2; gm.position.set(cx + s * (w / 2 + 0.02), 0, cz); }
        root.add(gm);
      }
    }
    // 屋顶积雪：0 无，1 薄（初雪），2 厚（大雪封山以后）
    refs.setRoofSnow = level => {
      refs.roofSnowLevel = level;
      roofSnowMeshes.forEach(m => { m.visible = level > 0; });
      roofSnowMats.forEach(m => { m.opacity = level >= 2 ? 0.92 : 0.5; });   // 初雪是薄薄一层透着瓦色，大雪以后盖得实一点
    };
    roof(0, 0, 2 * WD, 2 * DD, H - 0.1, H + 3.0, false, 0.4);          // 前堂
    roof(-5.25, 0.6, 3.95, 4.6, WH - 0.05, WH + 1.9, true, 0.2);       // 西厢
    roof(5.25, 0.6, 3.95, 4.6, WH - 0.05, WH + 1.9, true, 0.2);        // 东厢
    roof(0, -5.45, 5.8, 4.4, 5.4, 7.6, false, 0);                        // 后堂（阁楼上面）：不做脊头，免得结局回望时从前堂屋脊后面探出两个小尖
    // 后堂外墙从 3.9 米补到屋檐，免得从外面看到阁楼的木板
    box(0.3, 1.6, 4.4, M.white, -2.9, 4.7, -5.45, { cast: false }); box(0.3, 1.6, 4.4, M.white, 2.9, 4.7, -5.45, { cast: false });
    box(6.1, 1.6, 0.3, M.white, 0, 4.7, -7.6, { cast: false });

    // =========================================================
    // 红灯笼（绸面透出暖红的光）与香烟
    // =========================================================
    const lanternMat = std({ map: tex(X.lantern()), emissive: 0xffffff, emissiveMap: tex(X.lantern()), emissiveIntensity: 1.6, roughness: 0.8, side: T.DoubleSide });
    const goldMat = std({ color: 0xb8893a, metalness: 0.8, roughness: 0.35 });
    const tasselMat = std({ color: 0x8a120c, roughness: 0.9 });
    const LANTERN = []; for (let i = 0; i <= 16; i++) { const t = i / 16; LANTERN.push([0.09 + 0.2 * Math.pow(Math.sin(Math.PI * t), 0.75), -0.22 + 0.44 * t]); }
    refs.lanterns = [];
    function hangLantern(x, y, z, s, ceilY, lightI = 2.2) {
      const pv = group(x, ceilY, z); // 挂点
      const lg = group(0, y - ceilY, 0, pv); lg.scale.setScalar(s);
      const body = lathe(LANTERN, lanternMat, 32); body.castShadow = false; lg.add(body);
      const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xff3a14, transparent: true, opacity: 0.22, depthWrite: false, blending: T.AdditiveBlending })); halo.scale.set(1.9, 1.9, 1); lg.add(halo);  // 灯笼周围的光晕
      cyl(0.1, 0.1, 0.04, goldMat, 0, 0.235, 0, { parent: lg }); cyl(0.1, 0.1, 0.04, goldMat, 0, -0.235, 0, { parent: lg });
      cyl(0.03, 0.03, 0.05, goldMat, 0, -0.28, 0, { parent: lg });
      for (let k = 0; k < 9; k++) { const a = k / 9 * Math.PI * 2; cyl(0.004, 0.004, 0.28, tasselMat, Math.cos(a) * 0.025, -0.44, Math.sin(a) * 0.025, { parent: lg, seg: 4, cast: false }); }
      const cord = cyl(0.006, 0.006, ceilY - y - 0.25 * s, M.ink, 0, (y + 0.25 * s - ceilY) / 2, 0, { parent: pv, seg: 4, cast: false });
      const L = new T.PointLight(0xff4a1c, lightI, 7, 2); L.position.set(0, 0, 0); lg.add(L);
      const ph = Math.random() * 10;
      refs.lanterns.push({ pv, L, base: lightI });
      updaters.push((t) => { pv.rotation.z = Math.sin(t * 0.6 + ph) * 0.025; pv.rotation.x = Math.sin(t * 0.45 + ph * 2) * 0.02; L.intensity = (refs.lanternOn ?? 1) * lightI * (1 + Math.sin(t * 7 + ph) * 0.04 + Math.sin(t * 13 + ph) * 0.03); lanternMat.emissiveIntensity = 1.6 * (refs.lanternOn ?? 1) + 0.05; });
    }
    hangLantern(-1.55, 3.05, -1.4, 1.15, H - 0.38);      // 前堂，梁下两盏
    hangLantern(1.55, 3.05, -1.4, 1.15, H - 0.38);
    hangLantern(0, 3.15, 2.3, 1.0, H);                   // 前堂靠门
    hangLantern(-1.0, 2.6, 8.15, 1.0, 3.0);               // 天井大门两盏
    hangLantern(1.0, 2.6, 8.15, 1.0, 3.0);
    hangLantern(-1.32, 2.86, DD + 0.38, 0.92, H - 0.15, 1.9);  // 前堂门檐外两盏红灯笼（门外收尾镜头暖光层次）
    hangLantern(1.32, 2.86, DD + 0.38, 0.92, H - 0.15, 1.9);
    hangLantern(0.9, 2.75, -4.2, 0.9, HH, 1.6);          // 后堂
    // 远山、山谷薄雾与窗格暖光（v3.2 门外收尾镜头重做：远山/雪/雾/灯笼/窗格层次）
    { const mTex = tex(X.mountains());
      const mkRidge = (w, h, x, y, z, ry, col, op) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: mTex, color: col, transparent: true, opacity: op, depthWrite: false, side: T.DoubleSide }));
        m.position.set(x, y, z); m.rotation.y = ry; root.add(m); return m;
      };
      // 三层远山轮廓环抱山坳（北侧主峰在祠堂屋脊之后，东西南侧遥相呼应）
      mkRidge(90, 16, 0, 5.4, -18.5, 0, 0x262e3a, 0.92);
      mkRidge(130, 24, -6, 8.2, -31.0, 0.04, 0x384354, 0.78);
      mkRidge(180, 32, 8, 11.2, -46.0, -0.03, 0x525e6e, 0.56);
      mkRidge(44, 15, -21, 5.2, -4, Math.PI / 2, 0x2c3442, 0.85);
      mkRidge(44, 15, 21, 5.2, -4, -Math.PI / 2, 0x2c3442, 0.85);
      mkRidge(52, 16, 0, 5.0, 26, Math.PI, 0x2a3240, 0.82);
      // 结局门外低空飘动的山谷晨雾（平时隐藏，结局门外镜头开启）
      const mistG = new T.Group(); mistG.visible = false; root.add(mistG); refs.endingMist = mistG;
      const mistParts = [];
      for (let i = 0; i < 16; i++) {
        const sp = new T.Sprite(new T.SpriteMaterial({ map: glowTex, color: 0xcfd6de, transparent: true, opacity: 0.14 + (i % 3) * 0.04, depthWrite: false }));
        const sx = (i - 7.5) * 1.6 + Math.sin(i * 2.1) * 0.8;
        const sy = 0.65 + (i % 4) * 0.62;
        const sz = i < 8 ? (3.8 + (i % 4) * 1.15) : (-10.5 - (i % 4) * 2.4);
        sp.position.set(sx, sy, sz); sp.scale.set(5.2 + (i % 3) * 1.6, 1.9 + (i % 2) * 0.7, 1);
        mistG.add(sp); mistParts.push({ sp, x0: sx, ph: i * 0.9 });
      }
      updaters.push((t) => {
        if (!mistG.visible) return;
        for (const m of mistParts) m.sp.position.x = m.x0 + Math.sin(t * 0.18 + m.ph) * 0.9;
      });
      // 前堂窗格内侧暖光（结局门外回望时，从木格窗纸透出柔和的琥珀暖光）
      const endWinGlow = new T.PointLight(0xffb464, 0, 5.5, 2);
      endWinGlow.position.set(-1.9, 1.65, DD - 0.18); endWinGlow.visible = false; root.add(endWinGlow); refs.endingWinGlow = endWinGlow;
    }
    // 供桌香炉升起的香烟
    const SM = 70, smPos = new Float32Array(SM * 3), smAge = new Float32Array(SM);
    for (let i = 0; i < SM; i++) { smAge[i] = Math.random(); }
    const smGeo = new T.BufferGeometry(); smGeo.setAttribute('position', new T.BufferAttribute(smPos, 3));
    const smoke = new T.Points(smGeo, new T.PointsMaterial({ map: tex(X.smoke()), size: 0.12, transparent: true, opacity: 0.16, depthWrite: false, color: 0xb8b0a4 }));
    root.add(smoke);
    updaters.push((t, dt) => {
      const p = smGeo.attributes.position;
      for (let i = 0; i < SM; i++) {
        smAge[i] += dt * 0.12; if (smAge[i] > 1) smAge[i] -= 1;
        const a = smAge[i], h = a * 1.6;
        p.setXYZ(i, Math.sin(t * 0.7 + i + h * 3) * 0.05 * (0.3 + a), 1.3 + h, AZ + 0.2 + Math.cos(t * 0.5 + i) * 0.04 * a);
      }
      p.needsUpdate = true;
    });

    // 窗格透进来的光柱（白天才有；亮度跟着当天的太阳走）
    {
      const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d');
      const lg = g.createLinearGradient(0, 0, 128, 0); lg.addColorStop(0, 'rgba(255,255,255,1)'); lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg; g.fillRect(0, 0, 128, 64);
      const vg = g.createLinearGradient(0, 0, 0, 64); vg.addColorStop(0, 'rgba(0,0,0,1)'); vg.addColorStop(0.25, 'rgba(0,0,0,0)'); vg.addColorStop(0.75, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,1)');
      g.globalCompositeOperation = 'destination-out'; g.fillStyle = vg; g.fillRect(0, 0, 128, 64);
      const shaftMat = new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), color: 0xffd9a0, transparent: true, opacity: 0.1, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, fog: false });
      const dir = new T.Vector3(0, -7.5, -10.5).normalize(), len = 4.2;
      const x0 = -2.5, x1 = -1.3, y0 = 1.05, y1 = 2.3, z = DD - 0.05;
      const corners = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const pos = [], uv = [];
      for (let k = 0; k < 4; k++) {
        const a = corners[k], b = corners[(k + 1) % 4];
        const A = new T.Vector3(a[0], a[1], z), B = new T.Vector3(b[0], b[1], z);
        const A2 = A.clone().addScaledVector(dir, len), B2 = B.clone().addScaledVector(dir, len);
        pos.push(...A.toArray(), ...B.toArray(), ...B2.toArray(), ...A.toArray(), ...B2.toArray(), ...A2.toArray());
        uv.push(0, 0, 0, 1, 1, 1, 0, 0, 1, 1, 1, 0);
      }
      const sg2 = new T.BufferGeometry(); sg2.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); sg2.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      const shaft = new T.Mesh(sg2, shaftMat); shaft.renderOrder = 5; root.add(shaft); refs.shaftMat = shaftMat;
      updaters.push((t) => { shaftMat.opacity = refs.shaftBase * (0.85 + Math.sin(t * 0.3) * 0.15); });
      refs.shaftBase = 0.1;
    }

    // 浮尘
    const N = 220, dpos = new Float32Array(N * 3), seeds = new Float32Array(N);
    for (let i = 0; i < N; i++) { dpos[i * 3] = -2.6 + Math.random() * 2.2; dpos[i * 3 + 1] = Math.random() * 2.4; dpos[i * 3 + 2] = -0.6 + Math.random() * 3.6; seeds[i] = Math.random() * 100; }
    const dg = new T.BufferGeometry(); dg.setAttribute('position', new T.BufferAttribute(dpos, 3));
    const dust = new T.Points(dg, new T.PointsMaterial({ map: glowTex, size: 0.016, color: 0xd9d2c4, transparent: true, opacity: 0.3, depthWrite: false, blending: T.AdditiveBlending })); root.add(dust); refs.dust = dust;
    updaters.push((t) => {
      const p = dg.attributes.position;
      dust.material.opacity = Math.min(0.32, (refs.shaftBase || 0) * 4.5); dust.visible = dust.material.opacity > 0.01;   // 没有阳光就看不见灰
      for (let i = 0; i < N; i++) { let y = p.getY(i) + Math.sin(t * 0.3 + seeds[i]) * 0.0015 - 0.0005; if (y < 0) y = 2.4; p.setY(i, y); }
      p.needsUpdate = true;
    });
    // 烛火星尘（前堂供桌与后堂香炉上方缓缓升起的极细暖光微粒，暗处也可见，提升层次感）
    const EN = 88, epos = new Float32Array(EN * 3), eseed = new Float32Array(EN);
    for (let i = 0; i < EN; i++) {
      const rear = i >= 56;
      epos[i * 3] = rear ? (-0.4 + (Math.random() - 0.5) * 2.4) : ((Math.random() - 0.5) * 3.4);
      epos[i * 3 + 1] = 0.95 + Math.random() * 2.3;
      epos[i * 3 + 2] = rear ? (-5.5 + (Math.random() - 0.5) * 2.2) : (-2.55 + (Math.random() - 0.5) * 2.4);
      eseed[i] = Math.random() * 100;
    }
    const eg = new T.BufferGeometry(); eg.setAttribute('position', new T.BufferAttribute(epos, 3));
    const emberMat = new T.PointsMaterial({ map: glowTex, size: 0.024, color: 0xffc672, transparent: true, opacity: 0.34, depthWrite: false, blending: T.AdditiveBlending });
    const embers = new T.Points(eg, emberMat); root.add(embers); refs.embers = embers;
    updaters.push((t, dt) => {
      const p = eg.attributes.position;
      emberMat.color.setHex(refs.flameBlue ? 0x6ec0ff : 0xffc672);
      emberMat.opacity = refs.flameBlue ? 0.42 : 0.32;
      for (let i = 0; i < EN; i++) {
        let y = p.getY(i) + dt * (0.065 + (i % 4) * 0.015);
        if (y > 3.35) y = 0.92;
        p.setY(i, y);
        p.setX(i, p.getX(i) + Math.sin(t * 0.55 + eseed[i]) * dt * 0.025);
      }
      p.needsUpdate = true;
    });
    // 雪花（第 5、6 天）
    const SN = 500, spos = new Float32Array(SN * 3);
    for (let i = 0; i < SN; i++) { spos[i * 3] = (Math.random() - 0.5) * 7; spos[i * 3 + 1] = Math.random() * 6; spos[i * 3 + 2] = 3.6 + Math.random() * 5; }
    const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(spos, 3));
    const snowfall = new T.Points(sg, new T.PointsMaterial({ map: glowTex, size: 0.045, color: 0xdcecff, transparent: true, opacity: 0.78, depthWrite: false, fog: false })); snowfall.visible = false; root.add(snowfall); refs.snowfall = snowfall;
    updaters.push((t, dt) => {
      if (!snowfall.visible) return; const p = sg.attributes.position;
      for (let i = 0; i < SN; i++) { let y = p.getY(i) - dt * (0.8 + (i % 5) * 0.15); if (y < 0) y = 6; p.setY(i, y); p.setX(i, p.getX(i) + Math.sin(t + i) * dt * 0.3); }
      p.needsUpdate = true;
    });

    // =========================================================
    // 影子戏：家人只以影子出现
    // =========================================================
    const stages = {
      west: { o: V(-3.17, 0, -3.0), r: V(0, 0, 1), ry: Math.PI / 2, scale: 1.35 },   // 前堂西墙（被供桌灯光放大的影子）
      inner: { o: V(1.3, 0, -5.6), r: V(1, 0, 0), ry: 0, scale: 1.0 },              // 后堂内间的布帘（从外间看）
      hall2: { o: V(-2.57, 0, -7.2), r: V(0, 0, 1), ry: Math.PI / 2, scale: 1.25 }, // 后堂西墙
      front: { o: V(-2.7, 0, -3.3), r: V(1, 0, 0), ry: 0, scale: 0.95 },            // 前堂一侧看到的后堂布帘
    };
    const kindH = { child: 1.15, man: 1.75, woman: 1.62, old: 1.58, oldsit: 1.3 };
    const texCache = {};
    // 剪影贴图：Blender 渲的人形（侧面），在画布上糊一点边，像烛光投在墙上的影子
    const SIL = { child: 1.4, man: 2.1, woman: 2.0, old: 2.0 };       // 每种人的画框边长（米，和 build_shadows.py 一致）
    const silCache = {};
    function silTex(kind, pose) {
      const key = kind + '_' + pose; if (silCache[key]) return silCache[key];
      const src = G.SHADOWS && (G.SHADOWS[key] || G.SHADOWS[kind + '_stand']);
      if (!src) return (silCache[key] = tex(X.person(kind, false)));
      const c = document.createElement('canvas'); c.width = c.height = 320; const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding;
      const img = new Image(); img.onload = () => { const g = c.getContext('2d'); g.filter = 'blur(4px)'; g.drawImage(img, 0, 0, 320, 320); t.needsUpdate = true; }; img.src = src;
      return (silCache[key] = t);
    }
    // 家人只以影子出现：shadow(墙, 谁, 位置, 选项) → 可以走、换动作、剪、端着灯芯走过去
    function shadow(stageName, kind, u, opt = {}) {
      const st = stages[stageName];
      let who = kind, idle = 'stand'; if (kind === 'oldsit') { who = 'old'; idle = 'sit'; }
      const h = (SIL[who] || 2) * st.scale * (opt.scale || 1);
      const m = new T.Mesh(new T.PlaneGeometry(h, h), new T.MeshBasicMaterial({ map: silTex(who, opt.pose || idle), transparent: true, opacity: 0, depthWrite: false, color: 0x000000 }));
      m.rotation.y = st.ry; root.add(m);
      const planeX = V(Math.cos(st.ry), 0, -Math.sin(st.ry)), along = Math.sign(planeX.dot(st.r)) || 1;   // 剪影原本朝画面右边
      const a = { mesh: m, u, target: u, op: 0, opTarget: opt.op ?? 0.72, speed: 0.6, pose: opt.pose || idle, facing: opt.flip ? -1 : 1, walkT: 0, busy: false };
      const setFace = dir => { a.facing = dir; m.scale.x = dir * along; };
      setFace(opt.flip ? -1 : 1);
      const place = () => { m.position.copy(st.o).addScaledVector(st.r, a.u); m.position.y = h / 2 - 0.02 * h + (opt.y || 0); m.position.addScaledVector(V(Math.sin(st.ry), 0, Math.cos(st.ry)), 0.015); };
      place();
      updaters.push((t, dt) => {
        if (!m.parent) return;
        const d = a.target - a.u, step = a.speed * dt * (G.SPEED || 1);
        if (Math.abs(d) > 0.005) {
          a.u += Math.sign(d) * Math.min(Math.abs(d), step); setFace(Math.sign(d));
          a.walkT += dt * (G.SPEED || 1); const f = a.pose === 'carry' ? 'carry' : (Math.floor(a.walkT / 0.32) % 2 ? 'walk2' : 'walk1');   // 端着灯芯走时不甩手
          if (who !== 'old' || a.pose !== 'sit') m.material.map = silTex(who, f);
          m.position.y += Math.abs(Math.sin(a.walkT * Math.PI / 0.32)) * 0.006;
        } else if (a.walkT) { a.walkT = 0; m.material.map = silTex(who, a.pose); }
        place();
        a.op += (a.opTarget - a.op) * Math.min(1, dt * 2); m.material.opacity = a.op;
        m.position.y += Math.sin(t * 2 + u) * 0.003;                       // 烛火一晃，影子跟着微微动
        const fl = 1 + Math.sin(t * 9.3 + u) * 0.006 + (refs.gust || 0) * Math.sin(t * 13) * 0.02; m.scale.y = fl;
      });
      const wt = ms => new Promise(r => setTimeout(r, ms / (G.SPEED || 1)));
      a.moveTo = (to, speed = 0.6) => { a.target = to; a.speed = speed; return new Promise(r => { const t0 = performance.now(); const chk = () => (Math.abs(a.u - a.target) < 0.01 || performance.now() - t0 > 15000) ? r() : setTimeout(chk, 50); chk(); }); };
      a.fade = (to) => { a.opTarget = to; return new Promise(r => setTimeout(r, 900 / (G.SPEED || 1))); };
      a.setPose = (p) => { a.pose = p; m.material.map = silTex(who, p); };
      a.face = (dir) => setFace(dir);
      // 伸手、剪刀一开一合（剪几下），配一点很轻的剪子声
      a.snip = async (times = 2) => {
        if (a.kneeling) { for (let i = 0; i < times; i++) { a.setPose('kneel_cut'); await wt(520); G.Audio && G.Audio.snip && G.Audio.snip(); a.setPose('kneel'); await wt(420); } a.setPose('kneel_cut'); await wt(700); a.setPose('kneel'); return; }
        a.setPose('reach'); await wt(500);
        for (let i = 0; i < times; i++) { a.setPose('snip_open'); await wt(380); a.setPose('snip_close'); G.Audio && G.Audio.snip && G.Audio.snip(); await wt(420); }
      };
      // 端着剪下的灯芯走到另一处，接上
      a.carryTo = async (to, speed = 0.45) => { a.setPose('carry'); await a.moveTo(to, speed); a.setPose('attach'); await wt(1300); a.setPose('stand'); };
      a.remove = () => { root.remove(m); };
      return a;
    }

    const pickable = o => o.isMesh && (o.userData.iid || !(o.material && o.material.transparent && o.material.depthWrite === false)); // 光柱、光晕这类发光的透明面不挡点击
    const rayTargets = []; root.traverse(o => { if (pickable(o)) rayTargets.push(o); });
    // ---------- Blender 做的精细模型：载入后替换原来方方正正的几何体 ----------
    async function loadAssets() {
      if (!G.ASSETS && G.assetsReady) await G.assetsReady;   // itch 版：模型是单独下载的，等它下完
      if (!G.ASSETS || !T.GLTFLoader) return false;
      const L = new T.GLTFLoader();
      const toBuf = b64 => { const s = atob(b64), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; };
      const parse = n => new Promise((res, rej) => L.parse(toBuf(G.ASSETS[n]), '', g => res(g.scene), rej));
      const MAT = { stone_base: M.grey, lacquer: M.lac, wood_dark: M.woodD, altar_lacquer: M.altar };
      const cache = {};
      const prep = (scene, floor = 0.32) => {
        scene.traverse(o => {
          if (!o.isMesh) return;
          const key = o.material.name;
          if (key.startsWith('baked_') || key === 'wick') { o.castShadow = o.receiveShadow = true; return; }   // 第二代道具：材质贴图在 Blender 里烘好了，直接用
          o.material = cache[key] || (cache[key] = Object.assign((MAT[key] || M.woodD).clone(), { vertexColors: !!o.geometry.attributes.color }));
          const c = o.geometry.attributes.color;
          if (c) for (let i = 0; i < c.count; i++) { const v = floor + (1 - floor) * c.getX(i); c.setXYZ(i, v, v, v); }  // 烘焙的 AO，留一点底子，不让缝里死黑
          o.castShadow = o.receiveShadow = true;
        });
        return scene;
      };
      // 柱子
      const col = prep(await parse('column'));
      refs.columnSpots.forEach(([x, z]) => { const c = col.clone(); c.position.set(x, 0, z); c.scale.set(1, H / 4.12, 1); root.add(c); });
      refs.oldColumns.forEach(m => m.visible = false);
      // 门框：东西厢两道门 + 通后堂的门洞
      const df = prep(await parse('door_frame'));
      for (const sx of [-1, 1]) { const f = df.clone(); f.position.set(sx * WD, 0, 0.6); f.rotation.y = Math.PI / 2; root.add(f); }
      const f2 = df.clone(); f2.position.set(-2.15, 0, -DD); f2.scale.set(1.1 / 1.2, 2.6 / 2.4, 1); root.add(f2);
      // 供桌：翘头案
      const al = prep(await parse('altar')); refs.altarGroup.add(al); refs.oldAltar.forEach(m => m.visible = false);
      // 牌位
      if (G.ASSETS.tablet_round) {
        // 第二代牌位（Blender）：每块形状、大小不一样，站得也不齐——有的微微歪、有的往后靠
        const TV = {};
        for (const n of ['tablet_round', 'tablet_cloud', 'tablet_flat', 'tablet_small']) TV[n] = prep(await parse(n));
        const rnd = (i, k) => { const x = Math.sin(i * 91.7 + k * 47.3) * 43758.5453; return x - Math.floor(x); };
        const place = (g, kind, s, i, faceTex) => {
          const t = TV[kind].clone(); t.position.set((rnd(i, 1) - 0.5) * 0.03, -0.25, (rnd(i, 2) - 0.5) * 0.03);
          t.rotation.set((rnd(i, 3) - 0.6) * 0.05, (rnd(i, 4) - 0.5) * 0.14, (rnd(i, 5) - 0.5) * 0.04); t.scale.setScalar(s); g.add(t);
          const fn = t.getObjectByName('face'); const face = faceTex || g.userData.face;
          if (fn && face) { t.add(face); face.position.copy(fn.position); face.position.z += 0.0012; face.rotation.set(0, 0, 0);
            face.scale.set((fn.userData.w || 0.12) / 0.13, (fn.userData.h || 0.39) / 0.42, 1); }
          t.traverse(o => { o.userData.iid = g.userData.iid; });
          return t;
        };
        const KIND = [['tablet_cloud', 1.06], ['tablet_round', 1.0], ['tablet_flat', 0.96], ['tablet_round', 0.9]];
        refs.tablets.forEach((tb, i) => { tb.g.userData.old.forEach(m => m.visible = false); place(tb.g, KIND[i][0], KIND[i][1], i); });
        refs.overturned.userData.old.forEach(m => m.visible = false); place(refs.overturned, 'tablet_small', 1.0, 7);
        // 牌位架顶上：更老的几块，落满灰，有的往后靠、有一块倒了
        // 后排挤挤挨挨十来块，高矮胖瘦不一，有的互相靠着；前面倒了一块
        const OLD = [[-1.46, -5.56, 'tablet_round', 0.5, 0, 0.08, '沈公之位'], [-1.3, -5.52, 'tablet_flat', 0.6, -0.12, 0, '沈门王氏'], [-0.98, -5.58, 'tablet_cloud', 0.66, 0, -0.06, '沈氏先祖'],
          [-0.8, -5.5, 'tablet_round', 0.47, -0.05, 0.14, '沈公之位'], [-0.52, -5.57, 'tablet_flat', 0.55, 0, 0, '沈门李氏'], [-0.3, -5.52, 'tablet_round', 0.62, -0.18, 0, '沈公之位'],
          [0.2, -5.58, 'tablet_cloud', 0.58, 0, 0.05, '沈氏宗亲'], [0.38, -5.5, 'tablet_round', 0.5, -0.1, -0.12, '沈门陈氏'], [0.88, -5.56, 'tablet_flat', 0.64, 0, 0, '沈公之位'], [1.05, -5.52, 'tablet_small', 0.55, -0.15, 0.1, ''],
          [0.98, -5.26, 'tablet_round', 0.55, 0, 0, '沈公之位', 'fallen'], [-0.72, -5.27, 'tablet_small', 0.5, 0, -0.04, '']];
        OLD.forEach(([x, z, k, s, lean, tilt, name, fallen], i) => {
          const g = group(x, 1.95 + 0.25 * s, z); g.userData.iid = null;
          const face = plane(0.13, 0.42, std({ map: tex(X.tablet(name, !name, true)), roughness: 0.7 }), 0, 0, 0, 0, { parent: g });
          const t = place(g, k, s, 20 + i, face); t.position.y = -0.25 * s; t.rotation.x += lean; t.rotation.z += tilt;
          if (fallen) { t.rotation.set(-Math.PI / 2 + 0.05, 0.4, 0); t.position.y = -0.25 * s + 0.02; }   // 倒下的一块，脸朝天
        });
      } else {
        const tb = prep(await parse('tablet'));
        for (const g of [...refs.tablets.map(t => t.g), refs.overturned]) {
          g.userData.old.forEach(m => m.visible = false);
          const t = tb.clone(); t.position.set(0, -0.25, 0); g.add(t);
          g.userData.face.position.set(0, 0.06, 0.02);
          t.traverse(o => { o.userData.iid = g.userData.iid; });
        }
      }
      // 正门（Blender）：拼板门，穿带朝里，门钉朝外；两扇各宽出一点、在中间叠住，一丝缝都不留
      if (G.ASSETS.gate_leaf) {
        const gl = prep(await parse('gate_leaf'));
        for (const { pv, sx } of refs.main.leaves) {
          pv.children.forEach(ch => { if (ch.isMesh) ch.visible = false; });
          const m = gl.clone(); m.rotation.y = Math.PI; m.position.set(-sx * 0.46, 0, sx > 0 ? -0.014 : 0); pv.add(m);   // 右扇往里错一点，盖住中缝
          m.traverse(o => { o.userData.iid = 'gate'; });
        }
      }
      // 格扇门：真正有厚度的木格，盖在窗纸上
      const ld = prep(await parse('lattice_door'), 0.6);
      for (const d of refs.latticeDoors) { const m = ld.clone(); m.position.set(0, 0, 0.6); m.rotation.y = Math.PI / 2 * d.dir; d.pivot.add(m); m.traverse(o => { o.userData.iid = d.iid; }); }
      // 格子窗：木格会把阳光切成一格一格投在地上
      const lw = prep(await parse('lattice_window'), 0.6); lw.position.set(-1.9, 1.0, DD); lw.rotation.y = Math.PI; root.add(lw);
      lw.traverse(o => { o.userData.iid = 'window'; }); refs.oldWindow.visible = false;
      // 前堂大梁
      const bm = prep(await parse('beam'));
      for (const z of [-1.4, 1.4]) { const b = bm.clone(); b.position.set(0, H - 0.2, z); root.add(b); }
      refs.oldBeams.forEach(m => m.visible = false);
      // 牌位架
      const rk = prep(await parse('rack')); refs.rackGroup.add(rk); refs.oldRack.forEach(m => m.visible = false);
      // 熏黑的木板与干净的印子：先找到牌位后面那块板在哪儿（从牌位前往后打一条线）
      {
        const ray = new T.Raycaster(); let backZ = null; const hitObjs = []; rk.traverse(o => { if (o.isMesh) hitObjs.push(o); });
        rk.updateMatrixWorld(true);
        for (const x of [-1.05, -0.4, 0.3]) { ray.set(V(x, 1.45, -5.0), V(0, 0, -1)); const h = ray.intersectObjects(hitObjs, false)[0]; if (h && h.point.z < -5.25) backZ = backZ === null ? h.point.z : Math.max(backZ, h.point.z); }
        backZ = refs.tabletSlots[0].z - 0.075;   // 紧贴牌位背后：印子就在每块牌位身后，不会因为远近错开
        const W2 = 2.5, H2 = 0.9, cx = -0.4, by = 1.0, cv = document.createElement('canvas'); cv.width = 1250; cv.height = 450; const g = cv.getContext('2d'); const ppm = 500;
        // 熏黑：下浅上深，烛火正上方最黑，带点斑驳
        const WOOD = 'rgb(154,118,80)';
        g.fillStyle = WOOD; g.fillRect(0, 0, cv.width, cv.height);                       // 原本的老旧木色
        const gr = g.createLinearGradient(0, cv.height, 0, 0); gr.addColorStop(0, 'rgba(20,13,9,0.88)'); gr.addColorStop(0.5, 'rgba(12,8,6,0.94)'); gr.addColorStop(1, 'rgba(6,4,3,0.97)');
        g.fillStyle = gr; g.fillRect(0, 0, cv.width, cv.height);                         // 几十年的香火熏黑
        for (let i = 0; i < 260; i++) { const x = Math.random() * cv.width, y = Math.random() * cv.height, r = 8 + Math.random() * 40; g.fillStyle = `rgba(4,3,2,${0.05 + Math.random() * 0.12})`; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
        // 干净的印子：照“原来的次序”（左起：小的那块、曾祖、高祖、曾祖母、祖母），用柔和烟熏边缘更真实
        const ORIG = [['small', 0.10, 0.36], ['round', 0.14, 0.52], ['cloud', 0.159, 0.583], ['flat', 0.125, 0.48], ['round', 0.115, 0.426]];
        g.filter = 'blur(4px)';
        refs.tabletSlots.forEach((sl, i) => {
          const [k, w, h] = ORIG[i], px = (sl.x - cx + W2 / 2) * ppm, bw = w * ppm * 1.12, bh = h * ppm * 1.04, top = cv.height - bh;
          g.fillStyle = 'rgba(136,100,66,0.86)'; g.beginPath();
          if (k === 'cloud') { g.moveTo(px - bw / 2, cv.height); g.lineTo(px - bw / 2, top + bw * 0.3); g.quadraticCurveTo(px - bw * 0.33, top - bw * 0.05, px - bw / 6, top + bw * 0.12); g.quadraticCurveTo(px, top - bw * 0.25, px + bw / 6, top + bw * 0.12); g.quadraticCurveTo(px + bw * 0.33, top - bw * 0.05, px + bw / 2, top + bw * 0.3); g.lineTo(px + bw / 2, cv.height); }
          else if (k === 'flat') { const cap = bw * 0.14; g.moveTo(px - bw / 2, cv.height); g.lineTo(px - bw / 2, top + cap * 1.4); g.lineTo(px - bw / 2 - cap, top + cap * 1.4); g.lineTo(px - bw / 2 - cap, top); g.lineTo(px + bw / 2 + cap, top); g.lineTo(px + bw / 2 + cap, top + cap * 1.4); g.lineTo(px + bw / 2, top + cap * 1.4); g.lineTo(px + bw / 2, cv.height); }
          else { g.moveTo(px - bw / 2, cv.height); g.lineTo(px - bw / 2, top + bw / 2); g.arc(px, top + bw / 2, bw / 2, Math.PI, 0); g.lineTo(px + bw / 2, cv.height); }
          g.closePath(); g.fill();
          g.fillRect(px - bw * 0.68, cv.height - 0.06 * ppm, bw * 1.36, 0.06 * ppm);      // 底座
        });
        g.filter = 'none';
        const sootT = new T.CanvasTexture(cv); sootT.encoding = T.sRGBEncoding; sootT.anisotropy = 4;
        const soot = plane(W2, H2, std({ map: sootT, roughness: 0.90, emissive: 0x3e2816, emissiveMap: sootT, emissiveIntensity: 0.44 }), cx, by + H2 / 2, backZ, 0); tag(soot, 'sootWall');
      }
      // 一捆香烛（第 2 天）：柜子里、供桌上都换成 Blender 做的
      if (G.ASSETS.incense_bundle) {
        const ib = prep(await parse('incense_bundle')); refs.incenseBundle = ib;
        const inCab = ib.clone(); inCab.rotation.y = Math.PI / 2; inCab.position.set(0.02, 0.96, 0.02); props.cabCandles.visible && (inCab.visible = true);
        props.cabCandles.material = new T.MeshBasicMaterial({ visible: false }); props.cabCandles.add(inCab); inCab.position.set(0.02, -0.04, 0.02);
        const onAltar = ib.clone(); onAltar.rotation.y = 0.12; onAltar.position.set(0, -0.025, 0);
        props.altarCandles.material = new T.MeshBasicMaterial({ visible: false }); props.altarCandles.add(onAltar);
      }
      // 蜡烛：Blender 做的烛身（三种：刚点不久 / 塌了一半 / 快烧完）+ 发暗的锡镴烛台
      if (G.ASSETS.candlestick && G.ASSETS.candle_a) {
        const stick = prep(await parse('candlestick'));
        const kinds = [];
        for (const n of ['candle_a', 'candle_b', 'candle_c']) kinds.push(prep(await parse(n)));
        const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
        refs.candles.forEach((c, i) => {
          c.cg.children.forEach(ch => { if (ch.isMesh) ch.visible = false; });           // 原来代码拼的烛台、烛身
          const iid = c.cg.userData.iid; const stk = stick.clone(); stk.traverse(o => { o.userData.iid = iid; }); c.cg.add(stk);   // 烛台也要带上互动标签，不然会挡住视线
          const v = c.variant != null ? c.variant : Math.floor(rnd(i, 1) * 3);
          const cd = kinds[v].clone(); cd.position.y = 0.35; cd.rotation.y = rnd(i, 2) * Math.PI * 2;
          cd.rotation.z = (rnd(i, 3) - 0.5) * 0.05; c.cg.add(cd);                          // 微微歪一点
          cd.updateMatrixWorld(true);
          const tipNode = cd.getObjectByName('flame_tip');
          const tip = tipNode ? tipNode.getWorldPosition(new T.Vector3()) : null;
          if (tip) {
            c.cg.worldToLocal(tip);
            for (const sp of [c.flame.f, c.flame.h]) sp.position.set(tip.x, tip.y + 0.028, tip.z);   // 火苗跟着烛芯走：矮蜡烛的火也低
            c.light.position.set(tip.x, tip.y + 0.06, tip.z + 0.04); c.lightBase = null;
          }
          cd.traverse(o => { o.userData.iid = iid; });
        });
      }
      // 四盏命灯 + 第五盏灯（Blender 古铜莲座油灯，带真实琥珀反光油面）
      if (G.ASSETS.life_lamp) {
        const ll = prep(await parse('life_lamp'));
        refs.lamps.forEach((lp, i) => {
          lp.oldParts.forEach(m => m.visible = false);
          const m = ll.clone(); m.rotation.y = (i - 1.5) * 0.25; lp.group.add(m);
          m.updateMatrixWorld(true);
          const tipNode = m.getObjectByName('flame_tip');
          if (tipNode) {
            const tip = tipNode.getWorldPosition(new T.Vector3()); lp.group.worldToLocal(tip);
            lp.flame.f.position.set(tip.x, tip.y + 0.032, tip.z);
            lp.flame.h.position.set(tip.x, tip.y + 0.032, tip.z);
          }
          m.traverse(o => { o.userData.iid = lp.iid; });
        });
        if (props.fifthLamp && refs.fifthOld) {
          refs.fifthOld.forEach(m => m.visible = false);
          const fm = ll.clone(); fm.scale.setScalar(0.62); props.fifthLamp.add(fm);
          fm.updateMatrixWorld(true);
          const tipNode = fm.getObjectByName('flame_tip');
          if (tipNode && refs.fifthFlame) {
            const tip = tipNode.getWorldPosition(new T.Vector3()); props.fifthLamp.worldToLocal(tip);
            refs.fifthFlame.f.position.set(tip.x, tip.y + 0.022, tip.z);
            refs.fifthFlame.h.position.set(tip.x, tip.y + 0.022, tip.z);
          }
          fm.traverse(o => { o.userData.iid = 'niche'; });
        }
      }
      // 供桌宣德三足铜香炉（Blender 精雕 + 真实香灰堆）
      if (G.ASSETS.incense_burner && refs.burnerGroup) {
        const ib = prep(await parse('incense_burner'));
        refs.burnerGroup.children.forEach(ch => { if (ch.isMesh) ch.visible = false; });
        const m = ib.clone(); refs.burnerGroup.add(m);
        m.traverse(o => { o.userData.iid = 'incense'; });
      }
      // 前堂草编蒲团（Blender 细编草绳 + 跪凹痕迹）
      if (G.ASSETS.cushion && refs.cushionSpots) {
        const cu = prep(await parse('cushion'));
        refs.oldCushions.forEach(m => m.visible = false);
        refs.cushionSpots.forEach(([x, y, z], i) => {
          const m = cu.clone(); m.position.set(x, y, z); m.rotation.y = i * 1.4 + 0.3; root.add(m);
        });
      }
      // 老包铜木箱（西厢画像箱、东厢祖父木箱、阁楼小木箱共用，保留箱盖掀开动画）
      if (G.ASSETS.wood_chest) {
        const wc = prep(await parse('wood_chest'));
        const swapChest = (grp, iid, scale, ry, lidKey) => {
          if (!grp) return;
          grp.children.forEach(ch => { if (ch !== refs.coatCloth && ch !== props.trunkLock) ch.visible = false; });
          const m = wc.clone(); m.scale.set(scale[0], scale[1], scale[2]); m.rotation.y = ry; grp.add(m);
          m.traverse(o => { o.userData.iid = iid; });
          refs[lidKey] = m.getObjectByName('chest_lid');
        };
        swapChest(refs.trunkGroup, 'trunk', [1.12, 1.04, 1.0], 0, 'trunkModelLid');
        swapChest(refs.chestGroup, 'chest', [1.0, 1.04, 1.18], -Math.PI / 2, 'chestModelLid');
        swapChest(refs.coatGroup, 'coat', [0.75, 0.67, 0.80], 0, 'coatModelLid');
      }
      // 阁楼粗陶灰罐
      if (G.ASSETS.ash_jar && refs.jarGroup) {
        const aj = prep(await parse('ash_jar'));
        refs.jarGroup.children.forEach(ch => { if (ch.isMesh) ch.visible = false; });
        const m = aj.clone(); refs.jarGroup.add(m);
        m.traverse(o => { o.userData.iid = 'ashJar'; });
      }
      // 阁楼箱中折叠旧棉袄
      if (G.ASSETS.folded_coat && refs.coatGroup) {
        const fc = prep(await parse('folded_coat'));
        if (refs.coatCloth) refs.coatCloth.visible = false;
        const m = fc.clone(); m.position.set(0, 0.25, 0); m.visible = !!refs.coatBoxOpen; refs.coatGroup.add(m);
        m.traverse(o => { o.userData.iid = 'coat'; });
        refs.coatModelCloth = m;
      }
      // 后堂内间北斗七星浮雕木匣
      if (G.ASSETS.beidou_box && refs.nicheBack) {
        const bb = prep(await parse('beidou_box'));
        refs.nicheBack.visible = false;
        const m = bb.clone(); m.position.copy(refs.nicheBack.position); root.add(m);
        m.traverse(o => { o.userData.iid = 'nicheBack'; });
      }
      // 前堂正中挂墙青铜八卦古镜（Blender 精雕）
      if (G.ASSETS.wall_mirror && refs.hallMirrorGroup) {
        const wm = prep(await parse('wall_mirror'));
        if (refs.hallMirrorOld) refs.hallMirrorOld.forEach(m => m.visible = false);
        const m = wm.clone(); refs.hallMirrorGroup.add(m);
        m.traverse(o => { o.userData.iid = 'hallMirror'; });
      }
      root.traverse(o => { if (pickable(o) && !rayTargets.includes(o)) rayTargets.push(o); });
      return true;
    }


    // 状态开关
    function set(name, v) {
      switch (name) {
        case 'east': refs.east.open = v; refs.east.col.off = !!v; break;
        case 'west': refs.west.open = v; refs.west.col.off = !!v; props.padlock.visible = !v; break;
        case "main": refs.main.open = v; refs.main.col.off = !!v; props.doorBar.visible = !v; props.slit.visible = false; refs.gateHit.position.y = v ? -50 : 0; break;
        case 'curtain': curtainOpen = v; refs.curtainCol.off = !!v; gap.visible = !v; break;
        case 'inner': innerOpen = v; refs.innerCol.off = !!v; break;
        case 'slab': refs.slabOpen = v; break;
        case 'niche': refs.nicheOpen = v; props.fifthLamp.visible = !!v; refs.nicheGlow.intensity = v ? 1.2 : 0; break;
        case 'nicheGlow': refs.nicheGlow.intensity = v; break;
        case 'innerGlow': refs.innerGlowTarget = v; break;
        case 'roofSnow': refs.setRoofSnow(+v || 0); break;
        case 'ladder': props.ladder.visible = !!v; props.yardLadder.visible = !v; break;
        case 'snow': props.snow.visible = !!v; refs.snowGround = !!v; snowfall.visible = v === 'fall'; break;
        case 'mirrorChild': if (v) { refs.mirrorFace.material.map = refs.mirrorChild; refs.mirrorFace.material.needsUpdate = true; } break;
        case 'grandpa': refs.grandpa.mode = v; break;
        case 'dinner': props.dinner.visible = !!v; refs.dinnerCol.off = !v; break;
        case 'lampBoost': refs.lamps[v[0]].flame.boost = v[1]; break;
        case 'fifthOut': refs.fifthFlame.f.visible = refs.fifthFlame.h.visible = !v; refs.nicheGlow.intensity = v ? 0 : 1.2; break;
        case 'lampsOut': for (const l of refs.lamps) { l.flame.f.visible = l.flame.h.visible = !v; } break;
      }
    }

    return {
      colliders, rayTargets, refs, flames, props, stages,
      update(t, dt) { for (const u of updaters) u(t, dt); },
      heldModel(id) {
        const H = { candles: [refs.incenseBundle || props.cabCandles, 1.0, [0.5, -1.15, 0.2], [0, 0, 0]], broom: [props.broom, 0.42, [0.25, 0.2, 0.55], [0, -0.28, 0]],
          pole: [props.pole, 0.3, [0.5, 0.3, -0.55], [0, 0, 0]], rod: [props.rod, 0.6, [0.3, -0.7, 0.45], [0, 0, 0]],
          key: [props.key, 2.4, [1.1, 0.5, 0.3], [0, 0, 0]], smallKey: [props.key, 1.7, [1.1, 0.5, 0.3], [0, 0, 0]], wellKey: [props.key, 2.1, [1.1, 0.5, 0.3], [0, 0, 0]] }[id];
        if (!H || !H[0]) return null;
        const [src, s, rot, off] = H, g = new T.Group(), c = src.clone(true);
        c.position.set(off[0], off[1], off[2]); c.rotation.set(rot[0], rot[1], rot[2]); c.scale.multiplyScalar(s); c.visible = true;
        c.traverse(o => { o.visible = true; o.userData = {}; if (o.isMesh) { o.castShadow = o.receiveShadow = false; if (o.material && o.material.visible !== false) { o.material = o.material.clone(); if (o.material.emissive) o.material.emissive.lerp(new T.Color(0x24170e), 0.2); } } });
        g.add(c); return g;
      },
      // 吹灭 / 重新点上：手里的烛台和东厢铺盖边那支
      candleOut(out) {
        const groups = [refs.hand, refs.eastCandle].filter(Boolean);
        const inside = (o, g) => { for (; o; o = o.parent) if (o === g) return true; return false; };
        for (const r of flames) if (r.f && groups.some(g => inside(r.f, g))) {
          if (out) { if (r.saved === undefined) r.saved = r.base; r.base = 0; r.f.visible = r.h.visible = false; if (r.light) r.light.intensity = 0; }
          else if (r.saved !== undefined) { r.base = r.saved; r.saved = undefined; r.f.visible = r.h.visible = true; }
        }
        if (refs.hand) { refs.hand.userData.out = !!out; refs.hand.userData.light.intensity = out ? 0 : refs.hand.userData.base; }
      },
      loadAssets, set, show(id, v) { if (props[id]) props[id].visible = v; }, setLight, shadow, setRulePeel,
      refreshLangTextures() { for (const fn of langTexUpdaters) fn(); },
    };
  }
};
