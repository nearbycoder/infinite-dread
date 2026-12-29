// Keyboard, mouse, gamepad and touch folded into one small state the game reads each frame.
export const BINDS = { up: 'KeyW', down: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', dash: 'ShiftLeft', camera: 'KeyV', map: 'KeyM', build: 'Tab', aim: 'KeyF' }
export class Input {
  constructor(el, binds = {}) {
    this.el = el; this.binds = { ...BINDS, ...binds }; this.held = new Set(); this.press = new Set(); this.look = [0, 0]; this.zoom = 0; this.stick = [0, 0]; this.touch = false; this.pad = null; this.locked = false; this.padWas = []
    addEventListener('keydown', (e) => { if (e.target.closest?.('input,select,textarea')) return; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code) && this.active) e.preventDefault(); if (!e.repeat) { this.press.add(e.code); this.held.add(e.code) } })
    addEventListener('keyup', (e) => this.held.delete(e.code)); addEventListener('blur', () => this.held.clear())
    el.addEventListener('mousedown', (e) => { if (!this.active) return; this.held.add('Mouse' + e.button); if (!this.locked) el.requestPointerLock?.()?.catch?.(() => {}) })
    addEventListener('mouseup', (e) => this.held.delete('Mouse' + e.button)); el.addEventListener('contextmenu', (e) => e.preventDefault())
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el })
    addEventListener('mousemove', (e) => { if (this.active && (this.locked || e.buttons)) { this.look[0] += e.movementX; this.look[1] += e.movementY } })
    el.addEventListener('wheel', (e) => { if (this.active) { this.zoom += e.deltaY; e.preventDefault() } }, { passive: false })
    this.setupTouch()
  }
  setupTouch() {
    const el = this.el; let mv = null, lk = null, last = [0, 0]
    el.addEventListener('touchstart', (e) => { this.touch = true; document.body.classList.add('touch'); for (const t of e.changedTouches) { if (t.clientX < innerWidth * 0.45 && !mv) mv = { id: t.identifier, x: t.clientX, y: t.clientY }; else if (lk === null) { lk = t.identifier; last = [t.clientX, t.clientY] } } e.preventDefault() }, { passive: false })
    el.addEventListener('touchmove', (e) => { for (const t of e.changedTouches) { if (mv?.id === t.identifier) { const x = (t.clientX - mv.x) / 55, y = (t.clientY - mv.y) / 55, l = Math.max(1, Math.hypot(x, y)); this.stick = [x / l, y / l] } else if (lk === t.identifier) { this.look[0] += (t.clientX - last[0]) * 1.6; this.look[1] += (t.clientY - last[1]) * 1.6; last = [t.clientX, t.clientY] } } e.preventDefault() }, { passive: false })
    const end = (e) => { for (const t of e.changedTouches) { if (mv?.id === t.identifier) { mv = null; this.stick = [0, 0] } if (lk === t.identifier) lk = null } }
    el.addEventListener('touchend', end); el.addEventListener('touchcancel', end)
  }
  down(a) { return this.held.has(this.binds[a]) }
  hit(a) { return this.press.has(this.binds[a]) }
  /** Read once per frame. */
  read(dt = 1 / 60) {
    let x = (this.down('right') || this.held.has('ArrowRight') ? 1 : 0) - (this.down('left') || this.held.has('ArrowLeft') ? 1 : 0) + this.stick[0], y = (this.down('down') || this.held.has('ArrowDown') ? 1 : 0) - (this.down('up') || this.held.has('ArrowUp') ? 1 : 0) + this.stick[1]
    let jump = this.hit('jump'), glide = this.down('jump'), dash = this.hit('dash') || this.press.has('ShiftRight'), aim = this.down('aim') || this.held.has('Mouse2'); const pad = { nav: 0, ok: false, back: false, start: false }
    const g = navigator.getGamepads?.().find((p) => p?.connected && p.mapping === 'standard')
    if (g) {
      const dz = (v) => (Math.abs(v) < 0.16 ? 0 : v), was = this.padWas, b = g.buttons.map((q) => q.pressed), hit = (i) => b[i] && !was[i]
      x += dz(g.axes[0]); y += dz(g.axes[1]); this.look[0] += dz(g.axes[2]) * 960 * dt; this.look[1] += dz(g.axes[3]) * 660 * dt
      jump ||= hit(0); glide ||= b[0]; dash ||= hit(1) || hit(5) || hit(7); aim ||= b[6]; pad.nav = (hit(15) || hit(13) ? 1 : 0) - (hit(14) || hit(12) ? 1 : 0); pad.ok = hit(0); pad.back = hit(1); pad.start = hit(9); if (hit(3)) this.press.add(this.binds.camera); if (hit(8)) this.press.add(this.binds.map); this.padWas = b
    }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l }
    const r = { x, y, jump, glide, dash, aim, look: this.look, zoom: this.zoom, press: this.press, pad, cam: this.hit('camera'), map: this.hit('map'), build: this.hit('build') }
    this.look = [0, 0]; this.zoom = 0; this.press = new Set(); return r
  }
}
