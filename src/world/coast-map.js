import {
  Box3, FloatType, DataTexture, DepthTexture, DoubleSide, LinearFilter, Mesh, NearestFilter,
  OrthographicCamera, RedFormat, RGBAFormat, Scene, ShaderMaterial, UnsignedByteType, UnsignedIntType,
  Vector2, Vector4, WebGLRenderTarget,
} from 'three';

const terrainPrefixes = ['Ilha_Costao_Continuo', 'Prainha e fundo raso', 'Ilha | Terra, praia e fundo'];

function shorelineDistance(heightData, width, height, threshold, metresPerPixel, reuse, scratch) {
  const distances = scratch ?? new Float32Array(width * height);
  const diagonal = Math.SQRT2;
  const limit = 8 / metresPerPixel;
  for (let row = 0; row < height; row++) {
    for (let column = 0; column < width; column++) {
      const i = row * width + column;
      if (heightData ? heightData[i * 4 + 3] > 0 && heightData[i * 4] >= threshold : distances[i]===0) {
        distances[i] = 0;
        continue;
      }
      let closest = limit;
      if (column > 0) closest = Math.min(closest, distances[i - 1] + 1);
      if (row > 0) {
        closest = Math.min(closest, distances[i - width] + 1);
        if (column > 0) closest = Math.min(closest, distances[i - width - 1] + diagonal);
        if (column + 1 < width) closest = Math.min(closest, distances[i - width + 1] + diagonal);
      }
      distances[i] = closest;
    }
  }
  for (let row = height - 1; row >= 0; row--) {
    for (let column = width - 1; column >= 0; column--) {
      const i = row * width + column;
      let closest = distances[i];
      if (column + 1 < width) closest = Math.min(closest, distances[i + 1] + 1);
      if (row + 1 < height) {
        closest = Math.min(closest, distances[i + width] + 1);
        if (column > 0) closest = Math.min(closest, distances[i + width - 1] + diagonal);
        if (column + 1 < width) closest = Math.min(closest, distances[i + width + 1] + diagonal);
      }
      distances[i] = closest;
    }
  }
  const pixels = reuse?.image.data ?? new Uint8Array(width * height);
  for(let i=0;i<pixels.length;i++)pixels[i]=Math.round(255*distances[i]/limit);
  const texture = reuse ?? new DataTexture(pixels, width, height, RedFormat, UnsignedByteType);
  texture.minFilter = LinearFilter;
  texture.magFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function bakeCoastMap(renderer, scene, seaLevel) {
  const terrainScene = new Scene();
  const bounds = new Box3();
  const material = new ShaderMaterial({
    uniforms: { heightRange: { value: new Vector2() } },
    side: DoubleSide,
    vertexShader: `
      varying float height;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        height = world.y;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: `
      uniform vec2 heightRange;
      varying float height;
      void main() {
        gl_FragColor = vec4(clamp((height - heightRange.x) / heightRange.y, 0.0, 1.0), 0.0, 0.0, 1.0);
      }
    `,
  });
  const terrain = new Set();
  scene.updateMatrixWorld(true);
  scene.traverse(object => {
    const name = object.userData.name ?? object.name;
    if (!terrainPrefixes.some(prefix => name.startsWith(prefix))) return;
    object.traverse(child => { if (child.isMesh) terrain.add(child); });
  });
  for (const object of terrain) {
    const patch = new Mesh(object.geometry, material);
    patch.matrixAutoUpdate = false;
    patch.matrix.copy(object.matrixWorld);
    terrainScene.add(patch);
    bounds.expandByObject(object);
  }
  if (bounds.isEmpty()) throw new Error('Nenhum terreno costeiro encontrado para renderizar o mar.');

  bounds.expandByScalar(5);
  const width = bounds.max.x - bounds.min.x;
  const length = bounds.max.z - bounds.min.z;
  const resolution = 512 / Math.max(width, length);
  const w = Math.ceil(width * resolution);
  const h = Math.ceil(length * resolution);
  const heightRange = bounds.max.y - bounds.min.y;
  material.uniforms.heightRange.value.set(bounds.min.y, heightRange);
  const target = new WebGLRenderTarget(w, h, {
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthTexture: new DepthTexture(w, h, UnsignedIntType),
  });

  const camera = new OrthographicCamera(-width / 2, width / 2, length / 2, -length / 2, 0.1, heightRange);
  camera.position.set(bounds.min.x + width / 2, bounds.max.y, bounds.min.z + length / 2);
  camera.up.set(0, 0, -1);
  camera.lookAt(camera.position.x, bounds.min.y, camera.position.z);
  const previous = renderer.getRenderTarget();
  const previousAlpha = renderer.getClearAlpha();
  const heightData = new Uint8Array(w * h * 4);
  try {
    renderer.setClearAlpha(0);
    renderer.setRenderTarget(target);
    renderer.render(terrainScene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, w, h, heightData);
  } finally {
    renderer.setRenderTarget(previous);
    renderer.setClearAlpha(previousAlpha);
    material.dispose();
  }
  const waterline = Math.round(255 * (seaLevel - bounds.min.y) / heightRange);
  return {
    coastDepth: { value: target.depthTexture },
    coastDistance: { value: shorelineDistance(heightData, w, h, waterline, 1 / resolution) },
    coastBounds: { value: new Vector4(bounds.min.x, bounds.max.z, width, length) },
    coastRange: { value: new Vector2(bounds.max.y - camera.near, camera.far - camera.near) },
    islandBathymetry: { value: new DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1, RGBAFormat, UnsignedByteType) },
  };
}

function bakeIslandCoastTexture(survey){
  const w=256,h=256,x0=1120,z0=-480,spanX=768,spanZ=1088;
  const dx=spanX/w,dz=spanZ/h,diag=Math.hypot(dx,dz),maxDist=130;
  const dist=new Float32Array(w*h);
  const depths=new Float32Array(w*h);
  const sands=new Float32Array(w*h);
  for(let row=0;row<h;row++){
    const wz=z0+((row+.5)/h)*spanZ;
    for(let col=0;col<w;col++){
      const wx=x0+((col+.5)/w)*spanX;
      const i=row*w+col;
      const elev=survey(wx,wz)??-24;
      depths[i]=Math.max(0,-elev);
      sands[i]=elev<6?(survey(wx,wz,null,true)??0):0;
      if(elev>=-.05){dist[i]=0;continue;}
      let best=maxDist;
      if(col>0)best=Math.min(best,dist[i-1]+dx);
      if(row>0){
        best=Math.min(best,dist[i-w]+dz);
        if(col>0)best=Math.min(best,dist[i-w-1]+diag);
        if(col+1<w)best=Math.min(best,dist[i-w+1]+diag);
      }
      dist[i]=best;
    }
  }
  for(let row=h-1;row>=0;row--){
    for(let col=w-1;col>=0;col--){
      const i=row*w+col;
      let best=dist[i];
      if(col+1<w)best=Math.min(best,dist[i+1]+dx);
      if(row+1<h){
        best=Math.min(best,dist[i+w]+dz);
        if(col>0)best=Math.min(best,dist[i+w-1]+diag);
        if(col+1<w)best=Math.min(best,dist[i+w+1]+diag);
      }
      dist[i]=best;
    }
  }
  const pixels=new Uint8Array(w*h*4);
  for(let i=0;i<w*h;i++){
    const o=i*4;
    pixels[o]=Math.min(255,Math.round(Math.min(1,depths[i]/24)*255));
    pixels[o+1]=Math.min(255,Math.round(Math.min(1,dist[i]/maxDist)*255));
    pixels[o+2]=Math.min(255,Math.round(Math.min(1,Math.max(0,sands[i]))*255));
    pixels[o+3]=255;
  }
  const tex=new DataTexture(pixels,w,h,RGBAFormat,UnsignedByteType);
  tex.minFilter=LinearFilter;
  tex.magFilter=LinearFilter;
  tex.needsUpdate=true;
  return tex;
}

// Reuse the ocean's shore uniforms. Sample only the nearby coast, on a fixed
// world grid so moving the window preserves the phase of breaking waves.
export function trackIslandCoast(ocean,survey){
  const islandTex=bakeIslandCoastTexture(survey);
  if(ocean.uniforms.islandBathymetry)ocean.uniforms.islandBathymetry.value=islandTex;
  if(ocean.mesh?.material?.uniforms?.islandBathymetry)ocean.mesh.material.uniforms.islandBathymetry.value=islandTex;
  const {coastBounds,coastRange,coastDistance,coastDepth}=ocean.uniforms;
  const home=[coastBounds.value,coastRange.value,coastDistance.value,coastDepth.value];
  const n=161,m=n*2;
  const bounds=new Vector4(),range=new Vector2(ocean.seaLevel+4,8);
  let cx,cz,depth,distance,scratch;
  return ({x,z})=>{
    if(x<1050 || x>1950 || z< -540 || z>670){
      if(cx!==undefined){
        [coastBounds.value,coastRange.value,coastDistance.value,coastDepth.value]=home;
        cx=cz=undefined;
      }
      return;
    }
    if(Math.abs(x-cx)<24 && Math.abs(z-cz)<24)return;
    cx=Math.round(x/32)*32;
    cz=Math.round(z/32)*32;
    bounds.set(cx-n/2,cz+n/2,n,n);
    if(!depth){
      depth=new DataTexture(new Float32Array(n*n),n,n,RedFormat,FloatType);
      scratch=new Float32Array(m*m);
    }
    const data=depth.image.data;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const h=survey(cx+i-80,cz+80-j)??-12;
      data[j*n+i]=(4-h)/8;
    }
    for(let j=0;j<m;j++){
      const v=Math.max(0,Math.min(n-1,j*.5-.25)),row=Math.floor(v),t=v-row;
      const a=row*n,b=Math.min(n-1,row+1)*n;
      for(let i=0;i<m;i++){
        const u=Math.max(0,Math.min(n-1,i*.5-.25)),l=Math.floor(u),r=Math.min(n-1,l+1),f=u-l;
        const d=(data[a+l]*(1-f)+data[a+r]*f)*(1-t)+(data[b+l]*(1-f)+data[b+r]*f)*t;
        scratch[j*m+i]=d<=.5?0:1;
      }
    }
    distance=shorelineDistance(null,m,m,0,.5,distance,scratch);
    depth.needsUpdate=true;
    coastDepth.value=depth;
    coastDistance.value=distance;
    coastBounds.value=bounds;
    coastRange.value=range;
  };
}
