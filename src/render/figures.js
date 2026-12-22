import * as THREE from '../vendor/three.module.min.js';
import { CitizenFigure, isCitizen } from './citizens.js';
import { characterModel, prefab, solidMaterial } from './assets3d.js';

/**
 * 뼈대가 달린 3D 캐릭터 하나를 움직인다: 게임 상태(자리·조준·속도)를 받아 동작(서기·달리기·점프·슬라이딩·쓰러짐·승리)을 섞고,
 * 하체는 걷는 쪽으로, 상체는 조준하는 쪽으로 돌리고, 두 팔을 손에 든 총의 손잡이·받침 자리에 맞춘다(역운동학).
 * 캐릭터 모델은 앞이 +X, 오른쪽이 +Z, 발바닥이 원점이다.
 */
const CLIPS = ['idle', 'run', 'jump', 'slide', 'death', 'victory'];
const ONCE = new Set(['death']);
const UP = new THREE.Vector3(0, 1, 0);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** 총을 드는 방법: 두 어깨 가운데에서 손잡이까지의 거리(팔 길이 비율, 앞·위·오른쪽)와 몸을 비스듬히 튼 각도(blade) */
const HOLDS = {
  long: { at: [0.5, -0.24, 0.3], blade: 0.55 },
  pistol: { at: [0.86, -0.12, 0.08], blade: 0.12 },
  pair: { at: [0.8, -0.18, 0.42], blade: 0 },
  hand: { at: [0.62, -0.42, 0.55], blade: 0 },
  launcher: { at: [0.5, 0.2, 0.34], blade: 0.4 },
  hip: { at: [0.36, -0.5, 0.78], blade: 0.3 },
  hipPair: { at: [0.36, -0.5, 0.98], blade: 0 },
};
const PISTOLS = new Set(['pistol', 'revolver', 'machinepistol', 'flaregun']);
const LAUNCHERS = new Set(['rpg', 'dualrpg']);
function holdOf(weapon, items, chibi) {
  if (LAUNCHERS.has(weapon)) return items.length > 1 ? HOLDS.hipPair : chibi ? HOLDS.hip : HOLDS.launcher;
  if (items.length > 1) return HOLDS.pair;
  if (PISTOLS.has(weapon)) return HOLDS.pistol;
  return items[0].userData.support ? HOLDS.long : HOLDS.hand;
}

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), qAim = new THREE.Quaternion();
const a1 = new THREE.Vector3(), a2 = new THREE.Vector3(), a3 = new THREE.Vector3();
const basis = new THREE.Matrix4();
/** 뼈를 세계 좌표의 축 둘레로 angle만큼 더 돌린다 */
function turn(bone, axis, angle) {
  if (!bone || Math.abs(angle) < 1e-4) return;
  bone.parent.getWorldQuaternion(q1).invert();
  a1.copy(axis).applyQuaternion(q1).normalize();
  bone.quaternion.premultiply(q2.setFromAxisAngle(a1, angle));
  bone.updateMatrixWorld(true);
}
/** 뼈의 지금 방향(from → to)이 되도록 세계 좌표에서 가장 짧게 돌린다 */
function swing(bone, from, to) {
  bone.parent.getWorldQuaternion(q1);
  const inv = q1.clone().invert();
  q2.setFromUnitVectors(a1.copy(from).applyQuaternion(inv).normalize(), a2.copy(to).applyQuaternion(inv).normalize());
  bone.quaternion.premultiply(q2);
  bone.updateMatrixWorld(true);
}
/** 앞(F)·위(U) 두 방향으로 정한 자세 */
function frame(F, U, out) {
  a3.crossVectors(F, U).normalize();
  a2.crossVectors(a3, F).normalize();
  return out.setFromRotationMatrix(basis.makeBasis(a1.copy(F).normalize(), a2, a3));
}

export class Figure {
  constructor(id, scene) {
    const { root, clips, fig } = characterModel(id);
    this.id = id;
    this.root = root;
    this.fig = fig;
    this.chibi = fig.hip < 60;
    this.reach = fig.upper + fig.fore;
    this.material = solidMaterial({ rim: 0.55 });
    this.bones = {};
    root.traverse((o) => { if (o.isBone) this.bones[o.name] = o; if (o.isSkinnedMesh) this.mesh = o; });
    this.mesh.material = this.material;
    // 손의 기본 방향(A 자세): 총을 쥘 때 여기서부터 돌린다
    root.updateMatrixWorld(true);
    this.handRest = {};
    for (const [side, z] of [['L', -1], ['R', 1]]) {
      const rest = frame(new THREE.Vector3(0, -1, z).normalize(), new THREE.Vector3(1, 0, 0), new THREE.Quaternion()).invert();
      this.handRest[side] = rest.multiply(this.bones[`hand${side}`].getWorldQuaternion(new THREE.Quaternion()));
    }
    this.mixer = new THREE.AnimationMixer(root);
    this.actions = {};
    for (const name of CLIPS) {
      const action = this.mixer.clipAction(clips.find((c) => c.name === name));
      if (ONCE.has(name)) { action.setLoop(THREE.LoopOnce); action.clampWhenFinished = true; }
      action.play().setEffectiveWeight(name === 'idle' ? 1 : 0);
      this.actions[name] = action;
    }
    this.state = 'idle';
    this.hip = 0;
    this.speed = 0;
    this.velocity = new THREE.Vector2();
    this.last = null;
    this.phase = Math.random() * 6;
    this.blade = 0;
    scene.add(root);
  }

  get visible() { return this.root.visible; }
  set visible(v) { this.root.visible = v; }
  dispose(scene) { scene.remove(this.root); this.mixer.stopAllAction(); this.material.dispose(); }

  play(state, dt, snap) {
    if (state !== this.state) {
      this.state = state;
      if (ONCE.has(state)) this.actions[state].reset().play();
      if (snap && ONCE.has(state)) this.actions[state].time = this.actions[state].getClip().duration;
    }
    const k = snap ? 1 : 1 - Math.exp(-dt * 14);
    for (const [name, action] of Object.entries(this.actions)) {
      const w = action.getEffectiveWeight();
      const to = name === state ? 1 : 0;
      action.setEffectiveWeight(Math.abs(to - w) < 0.005 ? to : w + (to - w) * k);
    }
  }

  /**
   * 자세를 맞춘다. pose: { x, y, h(발 높이), scale, aim, pitch, lying, sliding, airborne, victory(0~1), spin, alpha, hurt, shocked, held(손에 든 총), kick(반동 0~1) }
   * time은 초, dt는 지난 시간(멈춤이면 0)
   */
  update(pose, time, dt) {
    const { root, bones, fig } = this;
    const s = pose.scale ?? 1, aim = pose.aim ?? 0;
    const fresh = !this.last;
    if (dt > 0 && this.last) {
      const vx = (pose.x - this.last.x) / dt, vy = (pose.y - this.last.y) / dt;
      const jumped = Math.hypot(vx, vy) > 4000; // 순간이동
      const k = 1 - Math.exp(-dt * 16);
      if (!jumped) { this.velocity.x += (vx - this.velocity.x) * k; this.velocity.y += (vy - this.velocity.y) * k; }
    }
    this.last = { x: pose.x, y: pose.y };
    this.speed = this.velocity.length();
    const moving = this.speed > 40;
    const state = pose.lying ? 'death' : pose.victory > 0 ? 'victory' : pose.sliding ? 'slide' : pose.airborne ? 'jump' : moving ? 'run' : 'idle';
    // 하체는 움직이는 쪽으로(뒤로 갈 때는 앞을 본 채 거꾸로 달린다)
    let hip = 0, dir = 1;
    if (moving && !pose.lying && !(pose.victory > 0)) {
      hip = wrap(Math.atan2(this.velocity.y, this.velocity.x) - aim);
      if (state !== 'slide' && Math.abs(hip) > 1.75) { hip = wrap(hip + Math.PI); dir = -1; }
      if (state !== 'slide') hip = clamp(hip, -1.35, 1.35);
    }
    const ease = fresh ? 1 : 1 - Math.exp(-dt * 12);
    this.hip = wrap(this.hip + wrap(hip - this.hip) * ease);
    this.actions.run.timeScale = dir * clamp(this.speed / (fig.hip * s * 6.5), 0.75, 2.1);
    this.play(state, dt, fresh);
    this.mixer.update(dt);

    root.position.set(pose.x, pose.h ?? 0, pose.y);
    root.scale.setScalar(s);
    root.rotation.set(0, -(aim + (pose.lying ? 0 : this.hip)), pose.spin ?? 0);
    const m = this.material;
    m.opacity = pose.alpha ?? 1;
    m.transparent = m.opacity < 0.99;
    m.color.set(pose.lying ? '#9AA0AC' : pose.shocked ? '#9FF2FF' : '#FFFFFF');
    m.emissive.set(pose.hurt ? '#8A1410' : pose.shocked ? '#0E5A70' : '#000000');
    root.visible = m.opacity > 0.02;
    root.updateMatrixWorld(true);
    if (!root.visible || pose.lying) return;

    const pitch = pose.pitch ?? 0;
    const right = a3.set(-Math.sin(aim), 0, Math.cos(aim)).clone();
    this.sway(time, right);
    const items = pose.held?.visible ? pose.held.userData.items : null;
    const hold = items ? holdOf(pose.held.userData.weapon, items, this.chibi) : null;
    this.blade += ((hold && state !== 'victory' ? hold.blade : 0) - this.blade) * ease;
    if (state !== 'victory') {
      // 허리부터 조준하는 쪽으로 비틀고, 위아래 시선만큼 가슴과 고개를 든다
      turn(bones.spine, UP, this.hip * 0.5);
      turn(bones.chest, UP, this.hip * 0.5 - this.blade);
      turn(bones.chest, right, pitch * 0.35);
      turn(bones.head, UP, this.blade);
      turn(bones.head, right, pitch * 0.35);
    }
    if (hold) this.aimGun(pose, hold, items, aim, pitch, s, state === 'victory');
  }

  /** 머리 양갈래·목도리: 달리는 만큼 뒤로 날리고 가만히 있을 때는 살랑거린다 */
  sway(time, right) {
    const k = clamp(this.speed / 500, 0, 1);
    for (const side of ['L', 'R']) {
      const wave = Math.sin(time * (2 + k * 8) + this.phase + (side === 'L' ? 0 : 0.8));
      turn(this.bones[`sway1${side}`], right, -(k * 0.75 + wave * (0.05 + k * 0.1)));
      turn(this.bones[`sway2${side}`], right, -(k * 0.3 + wave * (0.08 + k * 0.16)));
    }
  }

  /** 총을 몸 앞에 놓고 두 팔을 손잡이·받침 자리로 뻗는다 */
  aimGun(pose, hold, items, aim, pitch, s, raise) {
    const { bones, reach } = this;
    const held = pose.held, R = reach * s;
    const shoulders = bones.upperarmL.getWorldPosition(new THREE.Vector3()).add(bones.upperarmR.getWorldPosition(a1)).multiplyScalar(0.5);
    const kick = pose.kick ?? 0;
    qAim.setFromEuler(new THREE.Euler(0, -aim, raise ? 1.2 : pitch + kick * 0.09, 'YXZ'));
    const [ax, ay, az] = raise ? [0.15, 0.78, 0.5] : hold.at;
    const pairs = items.length > 1;
    held.scale.setScalar((this.chibi ? 1.4 : 1.25) * s);
    held.quaternion.copy(qAim);
    held.position.set((ax - kick * 0.14) * R, ay * R, pairs ? 0 : az * R);
    if (raise) held.position.applyAxisAngle(UP, -aim); else held.position.applyQuaternion(qAim);
    held.position.add(shoulders);
    if (pairs) for (const item of items) item.position.z = (item.userData.side * az * R) / held.scale.z;
    held.updateMatrixWorld(true);
    const F = new THREE.Vector3(1, 0, 0).applyQuaternion(qAim), U = new THREE.Vector3(0, 1, 0).applyQuaternion(qAim), Z = new THREE.Vector3(0, 0, 1).applyQuaternion(qAim);
    this.arm('R', items[0].getWorldPosition(new THREE.Vector3()), F, U, s);
    if (raise) return;
    if (pairs) { this.arm('L', items[1].getWorldPosition(new THREE.Vector3()), F, U, s); return; }
    const u = items[0].userData;
    if (u.helperPoint) {
      // 장전하는 동안 왼손이 탄창을 쥔다
      this.arm('L', u.model.localToWorld(u.helperPoint.clone()), F.clone().addScaledVector(Z, 0.6).normalize(), U, s);
    } else if (u.support) {
      // 왼손은 받침 자리로. 팔이 닿지 않으면 총을 따라 뒤로 옮겨 쥔다
      const grip = u.model.localToWorld(new THREE.Vector3(u.grip.x, u.support.y ?? 0, 0));
      const front = u.model.localToWorld(new THREE.Vector3(u.support.x, (u.support.y ?? 0) - u.support.r * 0.8, 0));
      const from = bones.upperarmL.getWorldPosition(new THREE.Vector3());
      let at = front;
      for (let k = 1; k > 0.3; k -= 0.1) { at = grip.clone().lerp(front, k); if (at.distanceTo(from) < R * 1.02 + 6 * s) break; }
      const dir = F.clone().multiplyScalar(0.75).addScaledVector(Z, 0.55).addScaledVector(U, 0.2).normalize();
      const out = U.clone().multiplyScalar(-1).addScaledVector(Z, -0.7).normalize();
      this.arm('L', at, dir, new THREE.Vector3().crossVectors(dir, out), s);
    } else if (hold === HOLDS.pistol) {
      const at = items[0].getWorldPosition(new THREE.Vector3()).addScaledVector(Z, -2.4 * s).addScaledVector(U, -1.5 * s);
      this.arm('L', at, F.clone().addScaledVector(Z, 0.35).normalize(), U, s);
    }
  }

  /** 두 마디 팔(위팔·아래팔)을 grip에 닿게 굽히고 손을 F(앞)·U(위) 방향으로 돌린다 */
  arm(side, grip, F, U, s) {
    const upper = this.bones[`upperarm${side}`], fore = this.bones[`forearm${side}`], hand = this.bones[`hand${side}`];
    const l1 = this.fig.upper * s, l2 = this.fig.fore * s;
    const from = upper.getWorldPosition(new THREE.Vector3());
    const wrist = grip.clone().addScaledVector(F, -6.5 * s);
    const dir = wrist.clone().sub(from);
    const d = clamp(dir.length(), Math.abs(l1 - l2) + 1, (l1 + l2) * 0.985);
    dir.normalize();
    wrist.copy(from).addScaledVector(dir, d);
    // 팔꿈치는 아래 바깥쪽으로
    const pole = new THREE.Vector3(0, -1, 0).addScaledVector(new THREE.Vector3().crossVectors(F, U), side === 'R' ? 0.55 : -0.55);
    pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const cos = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const elbow = from.clone().addScaledVector(dir, cos * l1).addScaledVector(pole, Math.sqrt(1 - cos * cos) * l1);
    swing(upper, fore.getWorldPosition(new THREE.Vector3()).sub(from), elbow.clone().sub(from));
    const at = fore.getWorldPosition(new THREE.Vector3());
    swing(fore, hand.getWorldPosition(new THREE.Vector3()).sub(at), wrist.sub(at));
    fore.getWorldQuaternion(q1).invert();
    frame(F, U, q2).multiply(this.handRest[side]);
    hand.quaternion.copy(q1.multiply(q2));
    hand.updateMatrixWorld(true);
  }

  /** 이름표를 띄울 머리 위 높이 */
  get top() { return this.root.position.y + this.fig.top * this.root.scale.y; }
}

/** 사람이 아닌 배우(드론 R-10): 회전날개가 돌고 움직이는 쪽으로 기운다. Figure와 같은 방법으로 쓴다 */
export class DroneFigure {
  constructor(id, scene) {
    this.id = id;
    this.root = prefab('r10');
    this.root.traverse((o) => { if (o.isMesh && o.material.vertexColors) { this.material ??= o.material.clone(); o.material = this.material; } });
    this.tilt = new THREE.Vector2();
    scene.add(this.root);
  }
  get visible() { return this.root.visible; }
  set visible(v) { this.root.visible = v; }
  dispose(scene) { scene.remove(this.root); this.material.dispose(); }
  update(pose, time, dt) {
    const { root, material: m } = this, aim = pose.aim ?? 0;
    if (dt > 0 && this.last) {
      const vx = clamp((pose.x - this.last.x) / dt, -900, 900), vy = clamp((pose.y - this.last.y) / dt, -900, 900), k = 1 - Math.exp(-dt * 6);
      this.tilt.x += ((vx * Math.cos(aim) + vy * Math.sin(aim)) / 2600 - this.tilt.x) * k;
      this.tilt.y += ((-vx * Math.sin(aim) + vy * Math.cos(aim)) / 2600 - this.tilt.y) * k;
    }
    this.last = { x: pose.x, y: pose.y };
    root.position.set(pose.x, pose.h ?? 0, pose.y);
    root.scale.setScalar(pose.scale ?? 1);
    root.rotation.set(pose.lying ? 0.5 : this.tilt.y, -aim, pose.lying ? -0.4 : -this.tilt.x + (pose.spin ?? 0), 'YXZ');
    if (!pose.lying) for (const [i, r] of root.userData.rotors.entries()) r.rotation.y = time * (i % 2 ? 38 : -38);
    m.opacity = pose.alpha ?? 1; m.transparent = m.opacity < 0.99;
    m.color.set(pose.lying ? '#6A6E76' : pose.shocked ? '#9FF2FF' : '#FFFFFF');
    m.emissive.set(pose.hurt ? '#8A1410' : '#000000');
    root.visible = m.opacity > 0.02;
  }
  get top() { return this.root.position.y + 135 * this.root.scale.y; }
}

export const makeFigure = (id, scene) => (isCitizen(id) ? new CitizenFigure(id, scene) : id === 'r10' ? new DroneFigure(id, scene) : new Figure(id, scene));
