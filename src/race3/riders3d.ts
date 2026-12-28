import * as THREE from 'three';
import type { Horse } from '../config/horses';
import type { HeadKind } from '../components/heads';
import { Kit } from './build';
import { art } from './horse3d';

const V = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

/** The jockeys (six for Christmas, and the ones for friends), crouched over the withers. Same characters as the drawn heads. */
export function riderGeometry(h: Horse): THREE.BufferGeometry {
  const k = new Kit(), kind: HeadKind = h.head;
  const body: Record<HeadKind, { torso: string; arm: string; leg: string; boot: string; hand: string }> = {
    reindeer: { torso: h.silk, arm: h.silk, leg: '#fbf6ec', boot: '#3a2417', hand: '#9a6338' },
    elf: { torso: h.silk, arm: h.silk, leg: '#c8323b', boot: '#1f7a4c', hand: '#f1c9a0' },
    snowman: { torso: '#f7fbff', arm: '#6b4a2f', leg: '#f7fbff', boot: '#1d1d22', hand: '#6b4a2f' },
    caganer: { torso: '#fbf6ec', arm: '#fbf6ec', leg: '#23232b', boot: '#6b4a2f', hand: '#f1c27d' },
    penguin: { torso: '#1f2430', arm: '#1f2430', leg: '#1f2430', boot: '#f5a524', hand: '#1f2430' },
    ginger: { torso: '#b5651d', arm: '#b5651d', leg: '#b5651d', boot: '#b5651d', hand: '#b5651d' },
    robot: { torso: '#aab7c6', arm: '#8794a5', leg: '#8794a5', boot: '#3a4452', hand: '#3a4452' },
    cat: { torso: h.silk, arm: h.silk, leg: '#fbf6ec', boot: '#f0913a', hand: '#f0913a' },
    frog: { torso: h.silk, arm: h.silk, leg: '#4fae4a', boot: '#3d8f3a', hand: '#4fae4a' },
    alien: { torso: '#3a3f63', arm: '#3a3f63', leg: '#3a3f63', boot: h.silk, hand: '#9be36a' },
    panda: { torso: h.silk, arm: '#23232b', leg: '#23232b', boot: '#23232b', hand: '#23232b' },
  };
  const c = body[kind];
  const hip = art(166, 62), chest = art(195, 41), head = art(209, 14);
  const fat = kind === 'snowman' ? 1.28 : kind === 'penguin' ? 1.18 : 1;
  // torso: two overlapping balls and the cylinder between them
  k.limb(hip, chest, 0.185 * fat, 0.17 * fat, c.torso, 16);
  if (kind === 'penguin') k.limb(hip.clone().add(V(0.05, -0.06)), chest.clone().add(V(0.05, -0.05)), 0.175, 0.16, '#fbfbfb', 14);
  if (kind === 'caganer') k.add(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 16), h.silk, new THREE.Matrix4().compose(hip.clone().lerp(chest, 0.3), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), chest.clone().sub(hip).normalize()), V(1, 1, 1)));
  if (kind === 'snowman') k.add(new THREE.TorusGeometry(0.19, 0.055, 8, 18), h.silk, new THREE.Matrix4().compose(chest.clone().lerp(head, 0.32), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(0.35, 1, 0).normalize()), V(1, 1, 1)));
  for (const z of [1, -1]) {
    const shoulder = art(196, 44, z * 14), elbow = art(207, 60, z * 20), hand = art(218, 61, z * 7);
    const knee = art(199, 86, z * 29), foot = art(181, 116, z * 30), thigh = art(168, 65, z * 11);
    const thin = kind === 'snowman' ? 0.03 : 0.07;
    k.limb(shoulder, elbow, thin, thin * 0.9, c.arm).limb(elbow, hand, thin * 0.9, thin * 0.8, c.arm).ball(thin * 1.05 + 0.01, c.hand, hand);
    k.limb(thigh, knee, 0.105, 0.085, c.leg).limb(knee, foot, 0.08, 0.06, c.leg);
    k.ball(0.085, c.boot, foot.clone().add(V(0.05, -0.01)), [1.6, 0.8, 0.9]);
    if (kind === 'ginger') { // icing cuffs
      k.add(new THREE.TorusGeometry(0.066, 0.016, 6, 14), '#fbf6ec', new THREE.Matrix4().compose(elbow.clone().lerp(hand, 0.65), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), hand.clone().sub(elbow).normalize()), V(1, 1, 1)));
      k.add(new THREE.TorusGeometry(0.075, 0.016, 6, 14), '#fbf6ec', new THREE.Matrix4().compose(knee.clone().lerp(foot, 0.7), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), foot.clone().sub(knee).normalize()), V(1, 1, 1)));
    }
  }
  if (kind === 'elf') k.add(new THREE.ConeGeometry(0.24, 0.13, 10, 1, true), '#c8323b', new THREE.Matrix4().compose(chest.clone().lerp(head, 0.3), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0.3, 1, 0).normalize()), V(1, 1, 1)));

  // Head, built looking towards +x and then turned a little to the camera.
  const H = new Kit(), R = 0.235;
  const eyes = (x: number, y: number, r = 0.032, col = '#1d1410') => { for (const z of [1, -1]) H.ball(r, col, V(x, y, z * 0.085), [0.6, 1.15, 1], 10).ball(r * 0.36, '#ffffff', V(x + r * 0.55, y + r * 0.5, z * 0.085 + 0.008), [1, 1, 1], 6); };
  const smile = (x: number, y: number, col = '#3a1c14', w = 0.075) => H.add(new THREE.TorusGeometry(w, 0.011, 6, 12, Math.PI * 0.8), col, new THREE.Matrix4().makeRotationY(Math.PI / 2).multiply(new THREE.Matrix4().makeRotationZ(Math.PI * 1.1)).setPosition(x, y, 0));
  if (kind === 'reindeer') {
    H.ball(R, '#9a6338', V(0, 0), [1, 1.05, 0.95]).ball(0.14, '#e2c19b', V(0.15, -0.075), [1, 0.85, 1.05]).ball(0.066, '#ff2f3a', V(0.285, -0.02), [1, 1, 1], 14);
    eyes(0.2, 0.075);
    for (const z of [1, -1]) {
      H.ball(0.1, '#8f5a33', V(-0.03, 0.12, z * 0.25), [0.5, 0.5, 1.1], 10, new THREE.Euler(z * 0.5, 0, 0));
      const a = V(-0.02, 0.2, z * 0.09), b = V(-0.08, 0.4, z * 0.2), e = V(-0.02, 0.56, z * 0.24);
      H.limb(a, b, 0.026, 0.022, '#d9b27c', 7).limb(b, e, 0.022, 0.014, '#d9b27c', 7).limb(b, V(0.09, 0.47, z * 0.23), 0.02, 0.013, '#d9b27c', 7).limb(a.clone().lerp(b, 0.5), V(0.07, 0.33, z * 0.17), 0.018, 0.012, '#d9b27c', 7);
    }
  } else if (kind === 'elf') {
    H.ball(R * 0.95, '#f1c9a0', V(0, 0)).ball(0.035, '#e8a583', V(0.225, -0.02));
    H.ball(R * 1.02, '#f2c14e', V(-0.045, 0.03), [0.95, 1, 1.03]);
    eyes(0.195, 0.03); smile(0.205, -0.05);
    for (const z of [1, -1]) { H.add(new THREE.ConeGeometry(0.055, 0.2, 8), '#eab98a', new THREE.Matrix4().makeRotationX(z * 1.25).setPosition(-0.01, 0.03, z * 0.28)); H.ball(0.036, '#ef8a8a', V(0.175, -0.06, z * 0.12), [0.5, 0.8, 1], 8); }
    H.add(new THREE.CylinderGeometry(0.235, 0.245, 0.08, 18), '#c8323b', new THREE.Matrix4().makeRotationZ(0.25).setPosition(-0.03, 0.135, 0));
    H.limb(V(-0.05, 0.16), V(-0.17, 0.4), 0.21, 0.1, h.silk, 14).limb(V(-0.17, 0.4), V(-0.4, 0.46), 0.1, 0.03, h.silk, 12).ball(0.055, '#f2c14e', V(-0.43, 0.46));
  } else if (kind === 'snowman') {
    H.ball(R * 1.02, '#fbfdff', V(0, 0));
    eyes(0.215, 0.065, 0.03, '#1d1d22');
    H.add(new THREE.ConeGeometry(0.045, 0.24, 10), '#f76b15', new THREE.Matrix4().makeRotationZ(-Math.PI / 2).setPosition(0.33, -0.01, 0));
    for (let i = 0; i < 5; i++) { const a = (i / 4 - 0.5) * 1.3; H.ball(0.017, '#1d1d22', V(0.215 - Math.abs(a) * 0.025, -0.085 - Math.cos(a) * 0.035, Math.sin(a) * 0.12), [1, 1, 1], 6); }
    const tilt = new THREE.Matrix4().makeRotationZ(0.18);
    H.add(new THREE.CylinderGeometry(0.29, 0.29, 0.03, 20), '#1d1d22', tilt.clone().setPosition(-0.03, 0.18, 0)).add(new THREE.CylinderGeometry(0.17, 0.165, 0.28, 18), '#1d1d22', tilt.clone().setPosition(-0.06, 0.32, 0)).add(new THREE.CylinderGeometry(0.172, 0.172, 0.06, 18), '#c8323b', tilt.clone().setPosition(-0.04, 0.225, 0));
  } else if (kind === 'caganer') {
    H.ball(R, '#f1c27d', V(0, 0)).ball(0.045, '#e5a868', V(0.235, -0.02));
    eyes(0.205, 0.045); smile(0.21, -0.055);
    for (const z of [1, -1]) H.ball(0.05, '#f1c27d', V(-0.01, 0, z * 0.235), [0.6, 1, 0.6], 8).ball(0.036, '#e98b74', V(0.18, -0.06, z * 0.12), [0.5, 0.8, 1], 8);
    // barretina
    H.add(new THREE.CylinderGeometry(0.24, 0.245, 0.09, 18), '#2a1a16', new THREE.Matrix4().makeRotationZ(0.28).setPosition(-0.03, 0.12, 0));
    H.ball(0.232, '#d0303a', V(-0.045, 0.15), [1, 0.9, 1]).limb(V(-0.06, 0.28), V(-0.27, 0.26), 0.17, 0.1, '#d0303a', 14).limb(V(-0.27, 0.26), V(-0.36, 0.08), 0.1, 0.06, '#d0303a', 12);
  } else if (kind === 'penguin') {
    H.ball(R * 1.02, '#1f2430', V(0, 0), [1, 1.05, 1]).ball(0.15, '#fbfbfb', V(0.105, -0.015, 0.08), [0.95, 1.15, 0.8]).ball(0.15, '#fbfbfb', V(0.105, -0.015, -0.08), [0.95, 1.15, 0.8]);
    eyes(0.232, 0.05);
    H.add(new THREE.ConeGeometry(0.065, 0.16, 12), '#f5a524', new THREE.Matrix4().makeRotationZ(-Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.6, 1, 1)).setPosition(0.31, -0.035, 0));
    for (const z of [1, -1]) H.ball(0.036, '#ef8a8a', V(0.21, -0.055, z * 0.145), [0.4, 0.8, 1], 8);
    // ear muffs in the silk colour
    H.add(new THREE.TorusGeometry(0.25, 0.02, 6, 18, Math.PI), h.silk, new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(-0.02, 0.02, 0));
    for (const z of [1, -1]) H.ball(0.085, h.silk, V(-0.02, 0.01, z * 0.25), [1, 1, 0.55], 12);
  } else if (kind === 'robot') {
    H.box(0.42, 0.42, 0.44, '#b9c5d3', 0, 0, 0).box(0.05, 0.17, 0.35, '#1d2633', 0.2, 0.05, 0);
    for (const z of [1, -1]) H.ball(0.046, '#5ee6ff', V(0.232, 0.05, z * 0.085), [0.5, 1, 1], 10).box(0.12, 0.16, 0.06, '#6d7a8c', 0, 0, z * 0.24);
    for (let i = -2; i <= 2; i++) H.box(0.02, 0.07, 0.022, '#6d7a8c', 0.212, -0.12, i * 0.05);
    H.limb(V(0, 0.2), V(0, 0.38), 0.018, 0.018, '#6d7a8c', 7).ball(0.055, h.silk, V(0, 0.41));
  } else if (kind === 'cat') {
    H.ball(R, '#f0913a', V(0, 0), [1, 0.95, 1.08]);
    for (const z of [1, -1]) {
      H.add(new THREE.ConeGeometry(0.095, 0.2, 4), '#f0913a', new THREE.Matrix4().makeRotationX(z * 0.3).setPosition(-0.02, 0.25, z * 0.15)).add(new THREE.ConeGeometry(0.055, 0.12, 4), '#f7b7a8', new THREE.Matrix4().makeRotationX(z * 0.3).setPosition(0.035, 0.235, z * 0.148));
      H.ball(0.052, '#c9f07a', V(0.195, 0.045, z * 0.095), [0.5, 1.1, 1], 10).ball(0.03, '#1d1410', V(0.219, 0.045, z * 0.097), [0.4, 1.4, 0.5], 8).ball(0.066, '#fdf1e2', V(0.2, -0.075, z * 0.045), [0.8, 0.8, 1], 10);
      for (const y of [-0.05, -0.09]) H.limb(V(0.215, y, z * 0.09), V(0.19, y + (y + 0.07) * 0.8, z * 0.3), 0.005, 0.004, '#fdf1e2', 5);
    }
    H.ball(0.026, '#e5708a', V(0.255, -0.035), [0.8, 0.8, 1.2], 8);
    for (const z of [-0.06, 0, 0.06]) H.limb(V(0.12, 0.2, z), V(0.02, 0.235, z), 0.014, 0.014, '#c96a1c', 6);
  } else if (kind === 'frog') {
    H.ball(R, '#4fae4a', V(0, -0.02), [1.05, 0.85, 1.15]).ball(0.17, '#d8f0a8', V(0.09, -0.1), [1, 0.6, 1.1]);
    for (const z of [1, -1]) H.ball(0.1, '#4fae4a', V(0.07, 0.17, z * 0.13)).ball(0.072, '#ffffff', V(0.125, 0.185, z * 0.135), [0.8, 1, 1], 12).ball(0.036, '#17210f', V(0.182, 0.185, z * 0.137), [0.5, 1, 1], 8);
    smile(0.228, 0.03, '#1f5a24', 0.11);
  } else if (kind === 'alien') {
    H.ball(R * 1.08, '#9be36a', V(-0.02, 0.06), [1, 1.05, 1.05]).ball(0.155, '#9be36a', V(0.05, -0.13), [1, 0.9, 0.95]);
    for (const z of [1, -1]) {
      H.ball(0.085, '#16141f', V(0.19, 0.03, z * 0.105), [0.45, 0.75, 1.05], 12, new THREE.Euler(z * 0.55, 0, 0)).ball(0.018, '#ffffff', V(0.232, 0.065, z * 0.1), [0.5, 1, 1], 6);
      H.limb(V(-0.02, 0.28, z * 0.08), V(-0.04, 0.44, z * 0.16), 0.014, 0.012, '#7cc94f', 6).ball(0.042, h.silk, V(-0.04, 0.46, z * 0.165), [1, 1, 1], 8);
    }
    smile(0.196, -0.12, '#3b7a22', 0.045);
  } else if (kind === 'panda') {
    H.ball(R * 1.05, '#fbfbfb', V(0, 0), [1, 0.96, 1.06]).ball(0.09, '#fbfbfb', V(0.185, -0.075), [0.9, 0.75, 1.1]).ball(0.034, '#23232b', V(0.265, -0.045), [0.7, 0.7, 1.2], 8);
    for (const z of [1, -1]) H.ball(0.085, '#23232b', V(-0.03, 0.2, z * 0.18), [0.6, 1, 1], 10).ball(0.066, '#23232b', V(0.198, 0.04, z * 0.1), [0.45, 1.25, 0.95], 10, new THREE.Euler(z * 0.5, 0, 0)).ball(0.022, '#ffffff', V(0.232, 0.055, z * 0.095), [0.5, 1, 1], 6);
  } else {
    H.ball(R * 1.08, '#b5651d', V(0, 0), [0.8, 1, 1.02]);
    eyes(0.185, 0.045, 0.042, '#fbf6ec');
    for (const z of [1, -1]) H.ball(0.018, '#3a1c14', V(0.217, 0.045, z * 0.085), [0.6, 1, 1], 6);
    smile(0.185, -0.05, '#fbf6ec', 0.085);
    H.ball(0.035, '#e5484d', V(0.205, -0.01), [0.8, 1, 1], 8);
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.1; H.ball(0.024, '#fbf6ec', V(0.09, 0.2 - Math.abs(a) * 0.03 + 0.02 * (i % 2), Math.sin(a) * 0.17), [1, 1, 1], 6); }
    for (let i = 0; i < 2; i++) k.ball(0.036, '#e5484d', hip.clone().lerp(chest, 0.35 + i * 0.5).add(V(0.1, 0, 0.15)), [1, 1, 1], 8);
  }
  const hg = H.build();
  hg.applyMatrix4(new THREE.Matrix4().compose(head, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -0.62, 0.04)), V(1.12, 1.12, 1.12)));
  k.parts.push(hg);
  return k.build();
}
/** Where the name tag hangs: just above the jockey's hat. */
export const TAG_Y = 3.02;
