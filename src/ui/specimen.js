import {
  Scene, PerspectiveCamera, HemisphereLight, DirectionalLight,
  Mesh, Group, Box3, WebGLRenderer, Vector3, SRGBColorSpace,
} from 'three';
import { speciesReefIndex, studioFishMaterial } from '../world/reef-fish.js';

// Studio viewer and thumbnail renderer sharing geometry without mutating gameplay fish.
export class Specimen {
  constructor(canvas, models, getReefMaps) {
    this.canvas = canvas;
    this.models = models;
    this.getReefMaps = getReefMaps;
    this.thumbnails = new Map();
    this.scene = new Scene();
    this.camera = new PerspectiveCamera(34, 2, 0.01, 30);
    const key = new DirectionalLight(0xfff7dc, 2.6);
    key.position.set(2.5, 4, 4);
    const rim = new DirectionalLight(0x9eeeff, 1.15);
    rim.position.set(-3, 1.5, -2.5);
    this.scene.add(key, rim, new HemisphereLight(0xe6ffff, 0x2f5f73, 1.85));
    if (canvas) {
      canvas.onpointerdown = e => { canvas.setPointerCapture(e.pointerId); this.x = e.clientX; this.y = e.clientY; };
      canvas.onpointermove = e => {
        if (!canvas.hasPointerCapture(e.pointerId)) return;
        this.rotate((e.clientX - this.x) * 0.013, (e.clientY - this.y) * 0.013);
        this.x = e.clientX; this.y = e.clientY;
      };
      canvas.onkeydown = e => {
        const i = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].indexOf(e.key);
        if (i >= 0) { e.preventDefault(); this.rotate([-0.2, 0.2, 0, 0][i], [0, 0, -0.2, 0.2][i]); }
      };
    }
  }

  buildDisplay(id) {
    const source = this.models.get(id);
    if (!source) return null;
    const reefSpecies = source.userData?.reefSpecies ?? speciesReefIndex[id];
    let subject;
    if (reefSpecies !== undefined) {
      const materials = studioFishMaterial(reefSpecies, this.getReefMaps?.(), 'Studio_' + id);
      subject = new Mesh(source.geometry, materials);
    } else {
      subject = source.clone(true);
      subject.visible = true;
      subject.position.set(0, 0, 0);
      subject.rotation.set(0, 0, 0);
      subject.scale.set(1, 1, 1);
      subject.traverse(node => {
        if (!node.isMesh) return;
        node.visible = true;
        node.material = Array.isArray(node.material)
          ? node.material.map(m => m.clone())
          : node.material.clone();
      });
    }
    const wrapper = new Group();
    wrapper.add(subject);
    const box = new Box3().setFromObject(wrapper);
    const size = box.getSize(new Vector3());
    const center = box.getCenter(new Vector3());
    const scale = 1.55 / Math.max(0.001, size.length());
    subject.scale.multiplyScalar(scale);
    subject.position.copy(center).multiplyScalar(-scale);
    return wrapper;
  }

  disposeObject(root) {
    if (!root) return;
    this.scene.remove(root);
    root.traverse(node => {
      if (!node.isMesh) return;
      for (const mat of Array.isArray(node.material) ? node.material : [node.material]) {
        mat?.dispose?.();
      }
    });
  }

  positionCamera(az, el, renderer, aspect = 2) {
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    const r = 1.85 * Math.cos(el);
    this.camera.position.set(r * Math.cos(az), 1.85 * Math.sin(el), r * Math.sin(az));
    this.camera.lookAt(0, 0, 0);
    renderer.render(this.scene, this.camera);
  }

  rotate(dx, dy) {
    this.az += dx;
    this.el = Math.max(-1.4, Math.min(1.4, this.el + dy));
    if (this.renderer) this.positionCamera(this.az, this.el, this.renderer, 2);
  }

  show(id) {
    if (!this.renderer) {
      this.renderer = new WebGLRenderer({ canvas: this.canvas, alpha: true, antialias: true });
      this.renderer.outputColorSpace = SRGBColorSpace;
      this.renderer.setSize(800, 400, false);
    }
    this.disposeObject(this.mesh);
    this.mesh = this.buildDisplay(id);
    if (!this.mesh) return;
    this.scene.add(this.mesh);
    this.az = 0.22;
    this.el = 0.1;
    this.positionCamera(this.az, this.el, this.renderer, 2);
  }

  thumbnail(id) {
    if (this.thumbnails.has(id)) return this.thumbnails.get(id);
    try {
      if (!this.thumbRenderer) {
        const offscreen = document.createElement('canvas');
        this.thumbRenderer = new WebGLRenderer({
          canvas: offscreen,
          alpha: true,
          antialias: true,
          preserveDrawingBuffer: true,
        });
        this.thumbRenderer.outputColorSpace = SRGBColorSpace;
        this.thumbRenderer.setSize(280, 150, false);
      }
      const previous = this.mesh;
      if (previous) this.scene.remove(previous);
      const preview = this.buildDisplay(id);
      if (!preview) {
        if (previous) this.scene.add(previous);
        return '';
      }
      this.scene.add(preview);
      this.positionCamera(0.24, 0.08, this.thumbRenderer, 280 / 150);
      const url = this.thumbRenderer.domElement.toDataURL('image/png');
      this.disposeObject(preview);
      if (previous) this.scene.add(previous);
      this.thumbnails.set(id, url);
      return url;
    } catch {
      return '';
    }
  }
}
