// A jointed figure posed by angles. Poses are solved in "rig space" (x forward,
// y up, z toward the viewer, in pixels at size 1) and then dressed per fighter.
//
// Pose angles are in degrees. Limbs: 0 points down, 90 forward, 180 up.
//   l lean, h head tilt, a/b near/far arm [shoulder, elbow bend],
//   c/d near/far leg [hip, knee bend], w weapon angle, rot whole-body turn,
//   air + y: feet off the ground with the hips y above the floor line,
//   x/lift: nudge the whole figure forward or up.

const RAD = Math.PI / 180;

export const PROPS = {
  torso: 27, neck: 3, headX: 7.4, headY: 8.6, upper: 16.5, fore: 15.5, thigh: 25, shin: 24, foot: 8.5,
  shoulderX: 5, shoulderZ: 9.5, hipX: 3.4, hipZ: 5.5,
  chestR: 9.8, waistR: 7, hipR: 8, thighR: 6.6, kneeR: 4.6, shinR: 4.6, bootR: 5.1, ankleR: 3.7, footR: 3.3,
  upperR: 5, elbowR: 3.8, wristR: 3.1, handR: 3.9, neckR: 3.6, shoulderR: 5.8
};

const dir = (deg) => [Math.sin(deg * RAD), -Math.cos(deg * RAD)];
const up = (deg) => [Math.sin(deg * RAD), Math.cos(deg * RAD)];
const add = (p, d, len, z) => [p[0] + d[0] * len, p[1] + d[1] * len, z === undefined ? p[2] : z];
export const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function solve(P, pose) {
  const J = {};
  const lean = pose.l || 0;
  J.pelvis = [0, 0, 0];
  J.waist = add(J.pelvis, up(lean * 0.55), P.torso * 0.42);
  J.chest = add(J.waist, up(lean), P.torso * 0.42);
  J.collar = add(J.chest, up(lean), P.torso * 0.22);
  J.head = add(J.collar, up(lean + (pose.h || 0)), P.neck + P.headY * 0.86, 1);
  J.headAngle = (lean + (pose.h || 0)) * RAD;
  J.lean = lean * RAD;
  const spine = up(lean);
  const side = [spine[1], -spine[0]];       // forward across the chest
  const top = add(J.chest, spine, P.torso * 0.1);
  const arm = (angles, s) => {
    const sh = [top[0] - side[0] * P.shoulderX * s, top[1] - side[1] * P.shoulderX * s, P.shoulderZ * s];
    const a = angles[0] + lean * 0.35;
    const el = add(sh, dir(a), P.upper, P.shoulderZ * s * 1.02);
    const hand = add(el, dir(a + angles[1]), P.fore, P.shoulderZ * s * 0.62);
    return { sh, el, hand, angle: a + angles[1] };
  };
  J.armN = arm(pose.a, 1);
  J.armF = arm(pose.b, -1);
  const leg = (angles, s) => {
    const hip = [-P.hipX * s, 0, P.hipZ * s];
    const knee = add(hip, dir(angles[0]), P.thigh, P.hipZ * s * 1.1);
    const shinAngle = angles[0] - angles[1];
    const ankle = add(knee, dir(shinAngle), P.shin);
    // Planted feet stay flat; lifted or thrown legs point the toe along the shin.
    const lifted = angles[0] > 55 || angles[1] > 110 || pose.air;
    const toeAngle = lifted ? shinAngle + 62 : 90;
    const toe = add(ankle, dir(toeAngle), P.foot);
    return { hip, knee, ankle, toe };
  };
  J.legN = leg(pose.c, 1);
  J.legF = leg(pose.d, -1);

  const points = [J.pelvis, J.waist, J.chest, J.collar, J.head];
  for (const a of [J.armN, J.armF]) points.push(a.sh, a.el, a.hand);
  for (const g of [J.legN, J.legF]) points.push(g.hip, g.knee, g.ankle, g.toe);

  if (pose.rot) {
    const c = Math.cos(pose.rot * RAD), s = Math.sin(pose.rot * RAD);
    for (const p of points) {
      const x = p[0], y = p[1];
      p[0] = x * c - y * s;
      p[1] = x * s + y * c;
    }
    J.headAngle -= pose.rot * RAD;
    J.lean -= pose.rot * RAD;
    J.armN.angle -= pose.rot;
    J.armF.angle -= pose.rot;
  }

  let shift;
  if (pose.air) shift = pose.y === undefined ? 58 : pose.y;
  else if (pose.rot) {
    let low = 1e9;
    for (const p of points) low = Math.min(low, p[1]);
    shift = 6.5 - low;
  } else {
    let low = Math.min(J.legN.ankle[1], J.legN.toe[1], J.legF.ankle[1], J.legF.toe[1], J.legN.knee[1] - 1, J.legF.knee[1] - 1);
    shift = P.footR - low;
  }
  const dx = pose.x || 0;
  shift += pose.lift || 0;
  for (const p of points) { p[0] += dx; p[1] += shift; }
  return J;
}
