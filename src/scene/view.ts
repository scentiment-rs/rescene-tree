import { MathUtils, PerspectiveCamera, Vector3 } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const CENTER = new Vector3(0, 5.7, 0);
/** 처음에 화면에 들어와야 하는 크기 (트리와 꼭대기 응원봉) */
const EXTENT = { width: 9.4, height: 14.4 };
const RESUME_AFTER = 4;

type Pose = { position: Vector3; target: Vector3 };

/** 카메라: 트리를 둘러보기, 굿즈로 다가가기, 되돌아오기 */
export class View {
  readonly camera = new PerspectiveCamera(32, 1, 0.3, 400);
  readonly controls: OrbitControls;
  private reduced: boolean;
  private idle = RESUME_AFTER;
  private touching = false;
  private home?: Pose;
  /** 꾸미는 동안에는 저절로 돌지 않는다 */
  still = false;
  private size = { width: 1, height: 1 };
  private inset = 0;
  private wantedInset = 0;
  private top = 0;
  private spin?: { from: number; by: number; t: number; done?: () => void };
  private move?: { from: Pose; to: Pose; t: number; done?: () => void };

  constructor(canvas: HTMLCanvasElement, reduced: boolean) {
    this.reduced = reduced;
    this.controls = new OrbitControls(this.camera, canvas);
    const c = this.controls;
    c.enablePan = false;
    c.enableDamping = true;
    c.rotateSpeed = 0.7;
    c.minPolarAngle = 1.0;
    c.maxPolarAngle = 1.62;
    c.autoRotateSpeed = 0.9;
    c.target.copy(CENTER);
    c.addEventListener('start', () => { this.touching = true; });
    c.addEventListener('end', () => { this.touching = false; this.idle = 0; });
  }

  get focused() { return this.home !== undefined; }

  private fit(aspect = this.camera.aspect, inset = this.inset + this.top) {
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const room = Math.max(0.4, 1 - inset / this.size.height);
    return Math.max(EXTENT.height / 2 / half / room, EXTENT.width / 2 / half / aspect) + 1;
  }

  /** 버튼 줄과 제목에 가리지 않는 곳의 가운데에 트리를 둔다 */
  setInset(bottom: number, top: number) {
    if (this.top !== top && this.controls.maxDistance !== Infinity) this.refit(() => { this.top = top; });
    else this.top = top;
    this.wantedInset = bottom;
  }

  /** 화면에 맞는 거리가 바뀌면 카메라도 같은 비율로 옮긴다 */
  private refit(change: () => void) {
    const before = this.fit();
    change();
    if (!this.home && !this.move) this.camera.position.sub(CENTER).multiplyScalar(this.fit() / before).add(CENTER);
    this.resize(this.size.width, this.size.height);
  }

  /** 지금 보는 각도 그대로, 다른 비율의 사진에 트리가 다 들어오는 카메라 */
  photo(aspect: number): PerspectiveCamera {
    const camera = this.camera.clone();
    camera.clear();
    camera.clearViewOffset();
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const target = this.controls.target;
    if (!this.home) camera.position.sub(target).multiplyScalar(this.fit(aspect, 0) / this.fit()).add(target);
    camera.updateMatrixWorld(true);
    return camera;
  }

  get azimuth() { return MathUtils.radToDeg(Math.atan2(this.camera.position.x, this.camera.position.z)); }

  /** 트리를 돌려 angle(도) 쪽이 앞에 오게 한다 */
  turnTo(angle: number, done?: () => void) {
    const by = MathUtils.euclideanModulo(angle - this.azimuth + 180, 360) - 180;
    this.idle = 0;
    this.spin = { from: this.azimuth, by, t: this.reduced || Math.abs(by) < 3 ? 1 : 0, done };
  }

  resize(width: number, height: number) {
    const first = this.controls.maxDistance === Infinity;
    const before = first ? 1 : this.fit();
    this.size = { width, height };
    if (first) this.inset = this.wantedInset;
    else this.inset += (this.wantedInset - this.inset) * (Math.abs(this.wantedInset - this.inset) < 1 || this.reduced ? 1 : 0.16);
    this.camera.setViewOffset(width, height, 0, (this.inset - this.top) / 2, width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const distance = this.fit();
    this.controls.minDistance = 7.5;
    this.controls.maxDistance = distance * 1.25;
    if (first) this.camera.position.copy(CENTER).add(new Vector3(0, 0.06, 1).normalize().multiplyScalar(distance));
    else if (!this.home && !this.move) this.camera.position.sub(CENTER).multiplyScalar(distance / before).add(CENTER);
  }

  focus(center: Vector3, normal: Vector3, size: number) {
    this.home ??= { position: this.camera.position.clone(), target: this.controls.target.clone() };
    this.controls.enabled = false;
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    const distance = Math.max(2.2, (size * 1.0) / half / Math.min(1, this.camera.aspect * 1.25));
    // 이름표가 아래를 가리므로 굿즈를 화면 가운데보다 조금 위에 둔다
    const target = center.clone().add(new Vector3(0, -distance * half * 0.16, 0));
    this.go({ position: target.clone().addScaledVector(normal, distance), target });
  }

  back() {
    if (!this.home) return;
    const home = this.home;
    this.home = undefined;
    this.go(home, () => { this.controls.enabled = true; this.idle = 0; });
  }

  private go(to: Pose, done?: () => void) {
    const from = { position: this.camera.position.clone(), target: this.controls.target.clone() };
    this.move = { from, to, t: this.reduced ? 1 : 0, done };
  }

  update(dt: number) {
    if (this.inset !== this.wantedInset) this.resize(this.size.width, this.size.height);
    if (this.move) {
      const m = this.move;
      m.t = Math.min(1, m.t + dt / 0.9);
      const k = 1 - (1 - m.t) ** 3;
      this.camera.position.lerpVectors(m.from.position, m.to.position, k);
      this.controls.target.lerpVectors(m.from.target, m.to.target, k);
      this.camera.lookAt(this.controls.target);
      if (m.t === 1) { this.move = undefined; m.done?.(); }
      return;
    }
    if (this.home) return;
    if (this.spin) {
      const s = this.spin;
      s.t = Math.min(1, s.t + dt / (0.35 + Math.abs(s.by) / 200));
      const k = s.t * s.t * (3 - 2 * s.t);
      const a = MathUtils.degToRad(s.from + s.by * k);
      const { x, z } = this.camera.position;
      const flat = Math.hypot(x, z);
      this.camera.position.set(Math.sin(a) * flat, this.camera.position.y, Math.cos(a) * flat);
      this.camera.lookAt(this.controls.target);
      if (s.t === 1 || this.touching) { this.spin = undefined; if (!this.touching) s.done?.(); }
      return;
    }
    if (!this.touching) this.idle += dt;
    this.controls.autoRotate = !this.reduced && !this.still && !this.touching && this.idle >= RESUME_AFTER;
    this.controls.update(dt);
  }
}
