// 第一人称：WASD 移动、鼠标转头、圆形碰撞。
window.G = window.G || {};
G.Player = class {
  constructor(camera) {
    this.cam = camera; this.pos = new THREE.Vector3(0, 0, 14);
    this.yaw = 0; this.pitch = -0.04; this.eye = 1.55; // 视线高度：以后每天悄悄降低
    this.radius = 0.28; this.keys = {}; this.enabled = true; this.bob = 0; this.moving = 0; this.level = 0; this.floorY = 0;
    this.onStep = null; this._lastStep = 0;
    addEventListener('keydown', e => { this.keys[e.code] = true; });
    addEventListener('keyup', e => { this.keys[e.code] = false; });
    addEventListener('blur', () => { this.keys = {}; });
  }
  // 鼠标转头：先攒着，每一帧平滑地转过去。
  // Windows 上锁定鼠标时偶尔会冒出一个特别大的位移（浏览器的老毛病），镜头会猛地一跳、上下看像卡住，这种一律丢掉。
  look(dx, dy) {
    if (!isFinite(dx) || !isFinite(dy) || Math.abs(dx) > 220 || Math.abs(dy) > 220) return;
    this._ldx = (this._ldx || 0) + dx; this._ldy = (this._ldy || 0) + dy;
  }
  applyLook(dt) {
    const k = 1 - Math.exp(-Math.min(dt, 0.1) * 45), ax = (this._ldx || 0) * k, ay = (this._ldy || 0) * k;
    this._ldx = (this._ldx || 0) - ax; this._ldy = (this._ldy || 0) - ay;
    this.yaw -= ax * 0.0021; this.pitch -= ay * 0.0021;
    this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
  }
  clearLook() { this._ldx = this._ldy = 0; }
  hits(x, z, colliders) {
    const r = this.radius;
    for (const c of colliders) {
      if (c.off || (c.level || 0) !== this.level) continue;
      const nx = Math.max(c.minX, Math.min(x, c.maxX)), nz = Math.max(c.minZ, Math.min(z, c.maxZ));
      const dx = x - nx, dz = z - nz; if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  }
  update(dt, colliders) {
    if (this.lookOn !== false) this.applyLook(dt); else this.clearLook();   // 躲着看半夜那几段也能转头
    const k = this.keys;
    let f = 0, s = 0;
    if (this.enabled) {
      f = (k.KeyW || k.ArrowUp ? 1 : 0) - (k.KeyS || k.ArrowDown ? 1 : 0);
      s = (k.KeyD || k.ArrowRight ? 1 : 0) - (k.KeyA || k.ArrowLeft ? 1 : 0);
    }
    const len = Math.hypot(f, s);
    const target = len > 0 ? 1 : 0; this.moving += (target - this.moving) * Math.min(1, dt * 8);
    if (len > 0) {
      const sp = (k.ShiftLeft || k.ShiftRight ? 3.0 : 1.75) * dt / len;
      const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
      const mx = (-sy * f + cy * s) * sp, mz = (-cy * f - sy * s) * sp;
      if (!this.hits(this.pos.x + mx, this.pos.z, colliders)) this.pos.x += mx;
      if (!this.hits(this.pos.x, this.pos.z + mz, colliders)) this.pos.z += mz;
      this.bob += dt * (k.ShiftLeft ? 11 : 8.5);
      const stepIdx = Math.floor(this.bob / Math.PI);
      if (stepIdx !== this._lastStep) { this._lastStep = stepIdx; if (this.onStep) this.onStep(); }
    }
    const bobY = Math.sin(this.bob * 2) * 0.018 * this.moving;
    this.cam.position.set(this.pos.x, this.floorY + this.eye + bobY, this.pos.z);
    const tt = performance.now() / 1000, still = 1 - this.moving; // 站着不动时，镜头带一点呼吸感
    this.cam.rotation.set(this.pitch + Math.sin(tt * 0.9) * 0.0035 * still, this.yaw + Math.sin(tt * 0.37) * 0.0025 * still, Math.sin(this.bob) * 0.003 * this.moving + Math.sin(tt * 0.5) * 0.0015 * still, "YXZ");
    this.cam.position.y += Math.sin(tt * 0.9) * 0.004 * still;
  }
};
