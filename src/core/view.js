import {
  ACESFilmicToneMapping, Color, DirectionalLight, FogExp2, HemisphereLight,
  PerspectiveCamera, Scene, WebGLRenderer,
} from 'three';

export function createView(canvas) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new Scene();
  scene.background = new Color('#b7d6dd');
  scene.fog = new FogExp2(scene.background, 0.003);
  const ambient = new HemisphereLight('#e2f4ff', '#869077', 2.1);
  scene.add(ambient);

  const sun = new DirectionalLight('#fff0d5', 2.15);
  sun.position.set(-19, 34, 24);
  sun.target.position.set(3, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -27;
  sun.shadow.camera.right = 27;
  sun.shadow.camera.top = 29;
  sun.shadow.camera.bottom = -29;
  sun.shadow.camera.far = 95;
  sun.shadow.bias = -0.00042;
  sun.shadow.normalBias = 0.028;
  scene.add(sun, sun.target);

  const camera = new PerspectiveCamera(64, 1, 0.045, 1600);
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.5));
    renderer.setSize(canvas.clientWidth || 1, canvas.clientHeight || 1, false);
    camera.aspect = (canvas.clientWidth || 1) / (canvas.clientHeight || 1);
    camera.updateProjectionMatrix();
  }

  window.addEventListener('resize', resize);
  resize();
  return { renderer, scene, camera, lighting: { sun, ambient } };
}
