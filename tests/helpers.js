/**
 * Shared synthetic 21-point MediaPipe hand landmark generator for automated unit tests ONLY.
 * Supports realistic extended, pointing, pointer-pinch, precision-pinch, relaxed-transition,
 * tightly clenched fist, thumbs-up, and foreshortened-pinky geometries.
 * Never used inside the live application.
 */
export function makeHand({
  cx = 0.5,
  cy = 0.65,
  scale = 0.16,
  mirrorX = false,
  indexExt = true,
  middleExt = true,
  ringExt = true,
  pinkyExt = true,
  thumbExt = true,
  pinch = false,
  pointerPinch = false,
  relaxedPinch = false,
  relaxedTransition = false,
  foreshortenedPinky = false,
  relaxedOpenThumb = false,
  thumbsUp = false,
} = {}) {
  const s = mirrorX ? -1 : 1;
  const pt = (dx, dy) => ({ x: cx + dx * scale * s, y: cy + dy * scale, z: 0 });

  const lm = new Array(21);
  // Wrist
  lm[0] = pt(0, 0);

  // Palm knuckles (MCPs)
  lm[5] = pt(-0.32, -0.95); // Index MCP
  lm[9] = pt(0.0, -1.0);    // Middle MCP (palmSize = 1.0 * scale)
  lm[13] = pt(0.30, -0.92); // Ring MCP
  lm[17] = pt(0.58, -0.78); // Pinky MCP

  const setFinger = (mcpIdx, xBase, mode) => {
    if (mode === 'extended') {
      lm[mcpIdx + 1] = pt(xBase, -1.42);
      lm[mcpIdx + 2] = pt(xBase, -1.78);
      lm[mcpIdx + 3] = pt(xBase, -2.12);
    } else if (mode === 'relaxed') {
      // Mid-transition half-bent finger: tip still outside palm, moderate bend
      lm[mcpIdx + 1] = pt(xBase, -1.35);
      lm[mcpIdx + 2] = pt(xBase + 0.08, -1.52);
      lm[mcpIdx + 3] = pt(xBase + 0.18, -1.42);
    } else if (mode === 'foreshortened') {
      lm[mcpIdx + 1] = pt(xBase, -1.06);
      lm[mcpIdx + 2] = pt(xBase + 0.04, -1.24);
      lm[mcpIdx + 3] = pt(xBase + 0.06, -1.34);
    } else {
      // Tightly curled toward palm center
      lm[mcpIdx + 1] = pt(xBase, -1.10);
      lm[mcpIdx + 2] = pt(xBase * 0.65, -0.82);
      lm[mcpIdx + 3] = pt(xBase * 0.4, -0.58);
    }
  };

  if (relaxedTransition) {
    setFinger(5, -0.34, 'relaxed');
    setFinger(9, 0.0, 'relaxed');
    setFinger(13, 0.30, 'relaxed');
    setFinger(17, 0.58, 'relaxed');
  } else if (relaxedPinch) {
    setFinger(5, -0.34, 'extended');
    setFinger(9, 0.0, 'relaxed');
    setFinger(13, 0.30, 'relaxed');
    setFinger(17, 0.58, 'curled');
  } else if (pointerPinch) {
    // Transitioning directly from index-finger pointing to thumb-index pinch
    setFinger(5, -0.34, 'extended');
    setFinger(9, 0.0, 'curled');
    setFinger(13, 0.30, 'curled');
    setFinger(17, 0.58, 'curled');
  } else {
    setFinger(5, -0.34, indexExt ? 'extended' : 'curled');
    setFinger(9, 0.0, middleExt ? 'extended' : 'curled');
    setFinger(13, 0.30, ringExt ? 'extended' : 'curled');
    setFinger(
      17,
      0.58,
      foreshortenedPinky ? 'foreshortened' : pinkyExt ? 'extended' : 'curled'
    );
  }

  // Thumb geometry
  lm[1] = pt(-0.35, -0.25);
  lm[2] = pt(-0.56, -0.58);

  if (pinch || relaxedPinch || pointerPinch) {
    lm[3] = pt(-0.48, -1.05);
    lm[4] = pt(-0.36, -1.42);
    // Bring index tip into contact with thumb tip away from palm center
    lm[6] = pt(-0.34, -1.28);
    lm[7] = pt(-0.35, -1.38);
    lm[8] = pt(-0.35, -1.44);
  } else if (thumbsUp) {
    lm[3] = pt(-0.60, -1.16);
    lm[4] = pt(-0.62, -1.72);
  } else if (relaxedOpenThumb) {
    lm[3] = pt(-0.62, -0.86);
    lm[4] = pt(-0.70, -1.18);
  } else if (thumbExt) {
    lm[3] = pt(-0.82, -0.82);
    lm[4] = pt(-1.08, -1.05);
  } else {
    // Tucked thumb across clenched fist
    lm[3] = pt(-0.28, -0.86);
    lm[4] = pt(-0.08, -0.90);
  }

  return lm;
}
