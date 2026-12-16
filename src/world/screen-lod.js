// Perspective clip.w is forward depth in the same frame as the input point.
// The radius excludes animation padding used only for frustum culling.
export function diameterPx(center,radius,clip,pixels){
  const m=clip.elements;
  const depth=m[3]*center.x+m[7]*center.y+m[11]*center.z+m[15];
  return depth<=radius?Infinity:pixels*radius/depth;
}

// Retain the existing tier in the transition band, even on a slow camera pan.
export function detailed(pixels,threshold,previous){
  return pixels>=threshold*(previous ? .9 : 1);
}

// A partially filled batch can be much smaller than its allocated capacity.
export function uploadInstances(attribute,count){
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0,count*attribute.itemSize);
  attribute.needsUpdate=true;
}
