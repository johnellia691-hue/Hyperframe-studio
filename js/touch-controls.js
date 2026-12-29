// Scene Builder camera for phones. scene.html maps OrbitControls to this subclass.
import { OrbitControls as Base } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js';

const SPEEDS = { Slow: 1, Normal: 1.8, Fast: 2.8 };
const KEY = 'hyperframe.pan';
const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

export class OrbitControls extends Base {
  constructor(camera, element) {
    super(camera, element);
    this.screenSpacePanning = false; // two fingers travel along the ground, not up into the sky
    this.panSpeed = SPEEDS[read()] || SPEEDS.Fast;
    // Stop Safari zooming the whole page during a pinch.
    element.addEventListener('gesturestart', (e) => e.preventDefault());
    // The studio saves the viewpoint on a wheel event. Two-finger gestures send none,
    // so send an empty one (no zoom) when they finish. The studio debounces the save.
    let fingers = 0, multi = false;
    element.addEventListener('pointerdown', () => { if (++fingers > 1) multi = true; });
    const lift = () => {
      fingers = Math.max(0, fingers - 1);
      if (!fingers && multi) {
        multi = false;
        setTimeout(() => element.dispatchEvent(new WheelEvent('wheel', { deltaY: 0 })), 400);
      }
    };
    element.addEventListener('pointerup', lift);
    element.addEventListener('pointercancel', lift);
    this.addButtons();
  }

  addButtons() {
    const hint = document.getElementById('hint');
    if (!hint) return;
    const row = document.createElement('div');
    row.className = 'row';
    const buttons = Object.entries(SPEEDS).map(([name, speed]) => {
      const button = document.createElement('button');
      button.textContent = name + ' pan';
      button.setAttribute('aria-pressed', String(speed === this.panSpeed));
      button.style.borderColor = speed === this.panSpeed ? '#a978ee' : '';
      button.onclick = () => {
        this.panSpeed = speed;
        try { localStorage.setItem(KEY, name); } catch { /* setting just won't persist */ }
        buttons.forEach((b) => { b.setAttribute('aria-pressed', String(b === button)); b.style.borderColor = b === button ? '#a978ee' : ''; });
      };
      return button;
    });
    row.append(...buttons);
    hint.before(row);
  }

  update(delta) {
    this.maxDistance = 70;
    const changed = super.update(delta);
    // Keep the view inside the world; move the camera with the target so nothing jumps.
    if (this.object) {
      const t = this.target, limit = 95;
      const dx = Math.min(limit, Math.max(-limit, t.x)) - t.x;
      const dz = Math.min(limit, Math.max(-limit, t.z)) - t.z;
      if (dx || dz) {
        t.x += dx;
        t.z += dz;
        this.object.position.x += dx;
        this.object.position.z += dz;
      }
    }
    return changed;
  }
}
