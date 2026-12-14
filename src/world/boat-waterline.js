// Starboard sections of the Blender hull liner in GLTF coordinates.
// Each station lists the local height and half-width from keel to gunwale.
const stations = [
  [-1.868, [[.333, 0], [.363, .004], [.516, .012], [.707, .014]]],
  [-1.810, [[.213, 0], [.249, .022], [.435, .060], [.667, .069]]],
  [-1.625, [[.003, 0], [.050, .070], [.172, .145], [.289, .191], [.412, .213], [.587, .219]]],
  [-1.333, [[-.157, 0], [-.103, .135], [.038, .277], [.173, .366], [.315, .408], [.517, .420]]],
  [-1.002, [[-.267, 0], [-.207, .184], [-.051, .380], [.098, .501], [.254, .559], [.477, .576]]],
  [-.564, [[-.317, 0], [-.255, .219], [-.094, .452], [.060, .596], [.221, .665], [.452, .686]]],
  [0, [[-.327, 0], [-.265, .228], [-.104, .471], [.050, .620], [.211, .692], [.442, .713]]],
  [.603, [[-.317, 0], [-.257, .225], [-.098, .464], [.052, .612], [.211, .683], [.437, .704]]],
  [1.148, [[-.307, 0], [-.247, .216], [-.091, .446], [.058, .588], [.214, .656], [.437, .676]]],
  [1.508, [[-.277, 0], [-.220, .202], [-.070, .416], [.073, .549], [.223, .612], [.437, .631]]],
  [1.644, [[-.237, 0], [-.183, .181], [-.042, .374], [.093, .493], [.235, .550], [.437, .567]]],
];

const gl = value => value.toFixed(3);
const widths = stations.map(([, points], i) => `
  float hullSection${i}(float h) {
    if (h < ${gl(points[0][0])}) return 0.0;
    ${points.slice(1).map(([height, width], j) => {
      const [low, narrow] = points[j];
      return `if (h < ${gl(height)}) return mix(${gl(narrow)}, ${gl(width)}, (h - (${gl(low)})) / ${gl(height - low)});`;
    }).join('\n    ')}
    return ${gl(points.at(-1)[1])};
  }
`).join('\n');

export const boatWaterlineGLSL = `
  uniform vec2 boatCenter;
  uniform mat4 worldToHull;
  ${widths}
  float hullWidth(vec3 p) {
    ${stations.slice(1).map(([z], i) => {
      const start = stations[i][0];
      return `if (p.z <= ${gl(z)}) return mix(hullSection${i}(p.y), hullSection${i + 1}(p.y), (p.z - (${gl(start)})) / ${gl(z - start)});`;
    }).join('\n    ')}
    return hullSection${stations.length - 1}(p.y);
  }
  bool insideHull(vec3 worldPoint) {
    if (distance(worldPoint.xz, boatCenter) > 2.1) return false;
    vec3 p = (worldToHull * vec4(worldPoint, 1.0)).xyz;
    if (p.z < -1.868 || p.z > 1.65 || abs(p.x) > 0.76) return false;
    float width = hullWidth(p);
    return width > 0.0 && abs(p.x) < width + 0.022;
  }
`;
