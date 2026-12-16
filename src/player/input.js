const slots = Array.from({ length: 9 }, (_, index) => `Digit${index + 1}`);
const bindings = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Space', 'ShiftLeft', 'ShiftRight', 'KeyC', 'KeyR', 'Escape', 'KeyE', 'KeyF', 'KeyG', 'KeyX', 'KeyJ', 'KeyB', 'KeyM', 'KeyL', 'KeyP', ...slots,
]);

const clampUnit = value => Math.max(-1, Math.min(1, value));

export class Input {
  constructor(canvas, onPause, onReset, onTouchDetect = null) {
    this.canvas = canvas;
    this.onTouchDetect = onTouchDetect;
    this.keys = new Set();
    this.pressed = new Set();
    this.touchHeld = new Set();
    this.touchMove = { forward: 0, strafe: 0, sprint: false };
    this.active = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.dragging = false;
    this.mouseHeld = false;
    this.hadLock = false;
    this.lookTouch = null;
    this.touchUi = typeof window !== 'undefined' && (
      window.matchMedia?.('(pointer: coarse)')?.matches || (navigator?.maxTouchPoints ?? 0) > 0
    );

    const markTouch = () => {
      if (this.touchUi) return;
      this.touchUi = true;
      this.onTouchDetect?.(true);
    };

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
      if (event.pointerType === 'touch') markTouch();
      if (!this.active) return;
      if (event.pointerType !== 'mouse') {
        if (this.lookTouch) return;
        event.preventDefault();
        this.lookTouch = { id: event.pointerId, x: event.clientX, y: event.clientY };
        return;
      }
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
    window.addEventListener('pointermove', event => {
      if (!this.active || !this.lookTouch || event.pointerId !== this.lookTouch.id) return;
      const dx = event.clientX - this.lookTouch.x;
      const dy = event.clientY - this.lookTouch.y;
      this.lookTouch.x = event.clientX;
      this.lookTouch.y = event.clientY;
      this.mouseX += dx * 1.45;
      this.mouseY += dy * 1.45;
    });
    const endPointer = event => {
      if (this.lookTouch && event.pointerId === this.lookTouch.id) {
        this.lookTouch = null;
      }
      if (event.pointerType === 'mouse' && event.button === 0) {
        this.dragging = false;
        this.mouseHeld = false;
      }
    };
    window.addEventListener('pointerup', endPointer);
    window.addEventListener('pointercancel', endPointer);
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

  setTouchMove(strafe, forward, sprint = false) {
    this.touchMove.strafe = clampUnit(strafe);
    this.touchMove.forward = clampUnit(forward);
    this.touchMove.sprint = Boolean(sprint);
  }

  pressTouch(code) {
    if (!this.active) return;
    this.pressed.add(code);
  }

  setTouchHold(code, down) {
    if (!this.active && down) return;
    if (down) {
      this.touchHeld.add(code);
      this.pressed.add(code);
    } else {
      this.touchHeld.delete(code);
    }
  }

  capture() {
    if (this.touchUi || document.pointerLockElement === this.canvas) return;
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
    this.touchHeld.clear();
    this.touchMove.forward = 0;
    this.touchMove.strafe = 0;
    this.touchMove.sprint = false;
    this.mouseX = 0;
    this.mouseY = 0;
    this.dragging = false;
    this.mouseHeld = false;
    this.lookTouch = null;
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
        held: this.mouseHeld || this.touchHeld.has('Primary'),
      },
    };
    this.pressed.clear();
    return commands;
  }

  movement() {
    const key = code => Number(this.keys.has(code));
    const held = code => this.keys.has(code) || this.touchHeld.has(code);
    return {
      forward: clampUnit((key('KeyW') - key('KeyS')) + this.touchMove.forward),
      strafe: clampUnit((key('KeyD') - key('KeyA')) + this.touchMove.strafe),
      vertical: (held('Space') ? 1 : 0) - (held('KeyC') ? 1 : 0),
      brake: held('Space'),
      sprint: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchMove.sprint,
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
