const slots = Array.from({ length: 9 }, (_, index) => `Digit${index + 1}`);
const bindings = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyR', 'Escape', 'KeyE', 'KeyF', 'KeyG', 'KeyX', 'KeyJ', 'KeyB', 'KeyM', 'KeyL', 'KeyP', ...slots,
]);

export class Input {
  constructor(canvas, onPause, onReset) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();
    this.active = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.dragging = false;
    this.mouseHeld = false;
    this.hadLock = false;

    window.addEventListener('keydown', event => {
      if (!this.active || !bindings.has(event.code)) return;
      event.preventDefault();
      if (!event.repeat && event.code === 'KeyR') onReset();
      else if (!event.repeat && event.code === 'Escape') onPause();
      else {
        this.keys.add(event.code);
        if (!event.repeat) this.pressed.add(event.code);
      }
    });
    window.addEventListener('keyup', event => this.keys.delete(event.code));
    window.addEventListener('blur', () => this.clear());
    canvas.addEventListener('contextmenu', event => {
      if (this.active) event.preventDefault();
    });
    canvas.addEventListener('pointerdown', event => {
      if (!this.active) return;
      if (event.button === 2) {
        this.pressed.add('Secondary');
        return;
      }
      if (event.button !== 0) return;
      this.dragging = true;
      this.mouseHeld = true;
      this.pressed.add('Primary');
      this.capture();
    });
    window.addEventListener('pointerup', event => {
      if (event.button !== 0) return;
      this.dragging = false;
      this.mouseHeld = false;
    });
    document.addEventListener('mousemove', event => {
      if (!this.active || (document.pointerLockElement !== canvas && !this.dragging)) return;
      this.mouseX += event.movementX;
      this.mouseY += event.movementY;
    });
    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === canvas;
      if (!locked && this.hadLock && this.active) onPause();
      this.hadLock = locked;
    });
  }

  capture() {
    if (document.pointerLockElement === this.canvas) return;
    this.canvas.focus({ preventScroll: true });
    // Dragging and the arrow keys also work when a browser denies Pointer Lock.
    try {
      this.canvas.requestPointerLock?.()?.catch(() => {});
    } catch {
      // The keyboard and click-drag remain available.
    }
  }

  setActive(active) {
    this.active = active;
    this.clear();
    if (!active && document.pointerLockElement === this.canvas) document.exitPointerLock();
  }

  clear() {
    this.keys.clear();
    this.pressed.clear();
    this.mouseX = 0;
    this.mouseY = 0;
    this.dragging = false;
    this.mouseHeld = false;
  }

  commands() {
    const commands = {
      interact: this.pressed.has('KeyE'),
      leaveBoat: this.pressed.has('KeyX'),
      lamp: this.pressed.has('KeyL'),
      photo: this.pressed.has('KeyP'),
      journal: this.pressed.has('KeyJ'),
      backpack: this.pressed.has('KeyB'),
      map: this.pressed.has('KeyM'),
      anchor: this.pressed.has('KeyG'),
      slot: slots.findIndex(code => this.pressed.has(code)) + 1,
      jump: this.pressed.has('Space'),
      fishing: {
        cancel: this.pressed.has('Secondary'),
        castKey: this.pressed.has('KeyF'),
        pressed: this.pressed.has('Primary'),
        held: this.mouseHeld,
      },
    };
    this.pressed.clear();
    return commands;
  }

  movement() {
    const key = code => Number(this.keys.has(code));
    return {
      forward: key('KeyW') - key('KeyS'),
      strafe: key('KeyD') - key('KeyA'),
      vertical: key('Space') - key('KeyC'),
      brake: this.keys.has('Space'),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
    };
  }

  look(dt, mouseOnly = false) {
    const key = code => Number(this.keys.has(code));
    const yaw = this.mouseX * 0.0025 + (mouseOnly ? 0 : (key('ArrowRight') - key('ArrowLeft')) * dt * 1.55);
    const pitch = this.mouseY * 0.0025 + (mouseOnly ? 0 : (key('ArrowDown') - key('ArrowUp')) * dt * 1.4);
    this.mouseX = 0;
    this.mouseY = 0;
    return { yaw, pitch };
  }
}
