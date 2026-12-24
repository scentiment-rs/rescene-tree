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

  private fit() {
    const half = Math.tan(MathUtils.degToRad(this.camera.fov / 2));
    return Math.max(EXTENT.height / 2 / half, EXTENT.width / 2 / half / this.camera.aspect) + 1;
  }

  resize(width: number, height: number) {
    const first = this.controls.maxDistance === Infinity;
    const before = first ? 1 : this.fit();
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
    if (!this.touching) this.idle += dt;
    this.controls.autoRotate = !this.reduced && !this.touching && this.idle >= RESUME_AFTER;
    this.controls.update(dt);
  }
}
