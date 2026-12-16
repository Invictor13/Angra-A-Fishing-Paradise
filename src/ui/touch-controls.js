export class TouchControls {
  constructor(input) {
    this.input = input;
    this.root = document.getElementById('touch-controls');
    this.moveZone = document.getElementById('touch-move-zone');
    this.joystick = document.getElementById('touch-joystick');
    this.stick = document.getElementById('touch-stick');

    this.interactBtn = document.getElementById('touch-interact');
    this.interactText = document.getElementById('touch-interact-text');
    this.fishPrimaryBtn = document.getElementById('touch-fish-primary');
    this.fishPrimaryText = document.getElementById('touch-fish-text');
    this.fishCancelBtn = document.getElementById('touch-fish-cancel');
    this.photoBtn = document.getElementById('touch-photo');
    this.jumpBtn = document.getElementById('touch-jump');
    this.jumpText = document.getElementById('touch-jump-text');
    this.diveBtn = document.getElementById('touch-dive');
    this.diveText = document.getElementById('touch-dive-text');
    this.lampBtn = document.getElementById('touch-lamp');
    this.anchorBtn = document.getElementById('touch-boat-anchor');
    this.anchorText = document.getElementById('touch-boat-anchor-text');
    this.exitBoatBtn = document.getElementById('touch-boat-exit');

    this.enabled = Boolean(input.touchUi);
    this.stickPointer = null;
    this.stickCenter = { x: 0, y: 0 };
    this.activeHolds = new Map();
    this.fishMode = 'cast';

    this.bindJoystick();
    this.bindButtons();
  }

  setEnabled(on) {
    this.enabled = Boolean(on);
    if (!this.enabled) this.releaseAll();
  }

  releaseJoystick() {
    this.stickPointer = null;
    this.input.setTouchMove(0, 0, false);
    if (this.joystick) {
      this.joystick.classList.remove('is-active', 'is-sprinting');
      this.joystick.style.left = '';
      this.joystick.style.top = '';
    }
    if (this.stick) this.stick.style.transform = '';
  }

  releaseAll() {
    this.releaseJoystick();
    for (const [pointerId, { btn, code }] of this.activeHolds) {
      btn.classList.remove('is-held');
      this.input.setTouchHold(code, false);
      this.activeHolds.delete(pointerId);
    }
  }

  updateStick(clientX, clientY) {
    const maxR = 42;
    const dx = clientX - this.stickCenter.x;
    const dy = clientY - this.stickCenter.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const scale = dist > 0 ? clamped / dist : 0;
    const ox = dx * scale;
    const oy = dy * scale;

    if (this.stick) {
      this.stick.style.transform = `translate3d(${ox.toFixed(1)}px, ${oy.toFixed(1)}px, 0)`;
    }

    const norm = clamped / maxR;
    if (norm < 0.14) {
      this.input.setTouchMove(0, 0, false);
      this.joystick?.classList.remove('is-sprinting');
      return;
    }

    const mag = (norm - 0.14) / 0.86;
    const nx = (dx / Math.max(dist, 1e-4)) * mag;
    const ny = -(dy / Math.max(dist, 1e-4)) * mag;
    const sprint = norm > 0.86;
    this.joystick?.classList.toggle('is-sprinting', sprint);
    this.input.setTouchMove(nx, ny, sprint);
  }

  bindJoystick() {
    if (!this.moveZone || !this.joystick) return;

    this.moveZone.addEventListener('pointerdown', event => {
      if (!this.enabled || !this.input.active || this.stickPointer !== null) return;
      event.preventDefault();
      event.stopPropagation();

      const rect = this.moveZone.getBoundingClientRect();
      const pad = 48;
      const cx = Math.max(rect.left + pad, Math.min(rect.right - pad, event.clientX));
      const cy = Math.max(rect.top + pad, Math.min(rect.bottom - pad, event.clientY));

      this.stickPointer = event.pointerId;
      this.stickCenter = { x: cx, y: cy };
      this.joystick.style.left = `${cx - rect.left}px`;
      this.joystick.style.top = `${cy - rect.top}px`;
      this.joystick.classList.add('is-active');
      this.updateStick(event.clientX, event.clientY);
    });

    window.addEventListener('pointermove', event => {
      if (event.pointerId !== this.stickPointer) return;
      this.updateStick(event.clientX, event.clientY);
    });

    const endStick = event => {
      if (event.pointerId !== this.stickPointer) return;
      this.releaseJoystick();
    };
    window.addEventListener('pointerup', endStick);
    window.addEventListener('pointercancel', endStick);
  }

  bindButtons() {
    const bindTap = (btn, getCode) => {
      if (!btn) return;
      btn.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        if (!this.enabled || !this.input.active) return;
        const code = typeof getCode === 'function' ? getCode() : getCode;
        if (code) this.input.pressTouch(code);
      });
      btn.addEventListener('click', event => event.stopPropagation());
    };

    const bindHold = (btn, getCode, isHoldMode = () => true) => {
      if (!btn) return;
      btn.addEventListener('pointerdown', event => {
        event.preventDefault();
        event.stopPropagation();
        if (!this.enabled || !this.input.active) return;
        const code = typeof getCode === 'function' ? getCode() : getCode;
        if (!code) return;
        if (!isHoldMode()) {
          this.input.pressTouch(code);
          return;
        }
        btn.classList.add('is-held');
        this.activeHolds.set(event.pointerId, { btn, code });
        this.input.setTouchHold(code, true);
      });
      btn.addEventListener('click', event => event.stopPropagation());
    };

    const releaseHold = event => {
      const held = this.activeHolds.get(event.pointerId);
      if (!held) return;
      held.btn.classList.remove('is-held');
      this.input.setTouchHold(held.code, false);
      this.activeHolds.delete(event.pointerId);
    };
    window.addEventListener('pointerup', releaseHold);
    window.addEventListener('pointercancel', releaseHold);

    bindTap(this.interactBtn, 'KeyE');
    bindTap(this.photoBtn, 'KeyP');
    bindTap(this.lampBtn, 'KeyL');
    bindTap(this.anchorBtn, 'KeyG');
    bindTap(this.exitBoatBtn, 'KeyX');
    bindTap(this.fishCancelBtn, 'Secondary');
    bindHold(this.jumpBtn, 'Space', () => true);
    bindHold(this.diveBtn, 'KeyC', () => true);
    bindHold(
      this.fishPrimaryBtn,
      () => (this.fishMode === 'cast' ? 'KeyF' : 'Primary'),
      () => this.fishMode === 'reel',
    );
  }

  sync({ mode, interaction, player, boat, dive, fishing, slot }) {
    if (!this.root) return;
    const active = this.enabled && mode === 'play';
    this.root.hidden = !active;
    if (!active) {
      this.releaseAll();
      return;
    }

    const session = fishing?.session;
    const rodActive = Boolean(session?.controlsRod);
    const aboard = Boolean(boat?.aboard);
    const swimming = Boolean(player?.swimming && !aboard);
    const submerged = Boolean(dive?.submerged);

    const showInteract = !rodActive && Boolean(interaction?.label);
    if (this.interactBtn) {
      this.interactBtn.hidden = !showInteract;
      if (showInteract && this.interactText) {
        this.interactText.textContent = interaction.label.replace(/^para\s+/i, '');
      }
    }

    if (this.photoBtn) {
      this.photoBtn.hidden = rodActive || slot !== 3;
    }

    const canFish = rodActive || Boolean(fishing?.platform);
    if (this.fishPrimaryBtn) {
      this.fishPrimaryBtn.hidden = !canFish;
      if (canFish) {
        if (!rodActive) {
          this.fishMode = 'cast';
          this.fishPrimaryBtn.dataset.state = 'cast';
          if (this.fishPrimaryText) this.fishPrimaryText.textContent = 'Arremessar';
        } else {
          this.fishMode = 'reel';
          const bite = session.state === 'bite';
          this.fishPrimaryBtn.dataset.state = bite ? 'bite' : session.state;
          if (this.fishPrimaryText) {
            this.fishPrimaryText.textContent = bite ? 'Fisgar!' : 'Recolher';
          }
        }
      }
    }
    if (this.fishCancelBtn) this.fishCancelBtn.hidden = !rodActive;

    const showBoat = aboard && !rodActive && slot !== 3;
    if (this.anchorBtn) {
      this.anchorBtn.hidden = !showBoat;
      if (showBoat) {
        this.anchorBtn.dataset.active = String(Boolean(boat.anchored));
        if (this.anchorText) this.anchorText.textContent = boat.anchored ? 'Desancorar' : 'Âncora';
      }
    }
    if (this.exitBoatBtn) {
      this.exitBoatBtn.hidden = !showBoat;
    }

    const showJump = !aboard && !rodActive && !showInteract && (!swimming || submerged);
    if (this.jumpBtn) {
      this.jumpBtn.hidden = !showJump;
      if (showJump && this.jumpText) {
        this.jumpText.textContent = submerged ? 'Subir' : 'Pular';
      }
    }

    const showDive = swimming && !aboard && !rodActive;
    if (this.diveBtn) {
      this.diveBtn.hidden = !showDive;
      if (showDive && this.diveText) {
        this.diveText.textContent = submerged ? 'Descer' : 'Mergulhar';
      }
    }

    const showLamp = submerged && !rodActive;
    if (this.lampBtn) {
      this.lampBtn.hidden = !showLamp;
      if (showLamp) this.lampBtn.dataset.active = String(Boolean(dive.lamp));
    }
  }
}
