import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { disposeObject } from "./dispose";

const MAX_YAW = THREE.MathUtils.degToRad(60);
const MAX_PITCH = THREE.MathUtils.degToRad(18);
const GAZE_RADIUS = 3.25;
const EYE_X = 0.078;
const EYE_Y = 0.225;
const EYE_Z = -0.196;

function createLimb(
  start: THREE.Vector3,
  end: THREE.Vector3,
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const direction = new THREE.Vector3().subVectors(end, start);
  const limb = new THREE.Mesh(
    new THREE.CapsuleGeometry(radius, Math.max(0.01, direction.length() - radius * 2), 6, 16),
    material,
  );
  limb.position.copy(start).add(end).multiplyScalar(0.5);
  limb.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  limb.castShadow = true;
  return limb;
}

function createTube(
  points: THREE.Vector3[],
  radius: number,
  material: THREE.Material,
): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  return new THREE.Mesh(new THREE.TubeGeometry(curve, 20, radius, 8, false), material);
}

export class Cashier {
  readonly group = new THREE.Group();

  private readonly headPivot = new THREE.Group();
  private readonly leftPupil = new THREE.Group();
  private readonly rightPupil = new THREE.Group();
  private readonly eyeGroups: THREE.Group[] = [];
  private readonly headWorldPosition = new THREE.Vector3();
  private readonly toPlayer = new THREE.Vector3();
  private elapsed = 0;

  constructor(position: THREE.Vector3) {
    this.group.name = "cashier-person";
    this.group.position.copy(position);

    const skin = new THREE.MeshPhysicalMaterial({
      color: "#BD8262",
      roughness: 0.7,
      specularIntensity: 0.32,
    });
    const skinDetail = new THREE.MeshStandardMaterial({ color: "#9E654F", roughness: 0.82 });
    const shirt = new THREE.MeshPhysicalMaterial({
      color: "#385979",
      roughness: 0.84,
      sheen: 0.32,
      sheenColor: new THREE.Color("#9EB3C7"),
      sheenRoughness: 0.86,
    });
    const apron = new THREE.MeshPhysicalMaterial({
      color: "#172B42",
      roughness: 0.9,
      sheen: 0.2,
      sheenColor: new THREE.Color("#63768B"),
    });
    const trousers = new THREE.MeshStandardMaterial({ color: "#202B38", roughness: 0.9 });
    const shoes = new THREE.MeshStandardMaterial({ color: "#202224", roughness: 0.48 });
    const hair = new THREE.MeshStandardMaterial({ color: "#2B2421", roughness: 0.8 });
    const eyeWhite = new THREE.MeshPhysicalMaterial({
      color: "#F4F0E9",
      roughness: 0.3,
      clearcoat: 0.18,
    });
    const iris = new THREE.MeshStandardMaterial({ color: "#51392A", roughness: 0.34 });
    const pupil = new THREE.MeshStandardMaterial({ color: "#111418", roughness: 0.3 });
    const eyeHighlight = new THREE.MeshBasicMaterial({ color: "#FFFFFF" });
    const mouth = new THREE.MeshStandardMaterial({ color: "#874D48", roughness: 0.76 });
    const tagMaterial = new THREE.MeshStandardMaterial({ color: "#E9E7DF", roughness: 0.5 });

    for (const side of [-1, 1]) {
      const hip = new THREE.Vector3(side * 0.135, 0.88, 0.025);
      const ankle = new THREE.Vector3(side * 0.15, 0.19, 0.015);
      this.group.add(createLimb(hip, ankle, 0.105, trousers));
      const shoe = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), shoes);
      shoe.position.set(side * 0.15, 0.095, -0.065);
      shoe.scale.set(0.11, 0.075, 0.19);
      shoe.castShadow = true;
      this.group.add(shoe);
    }

    const hips = new THREE.Mesh(new THREE.CapsuleGeometry(0.23, 0.13, 6, 20), trousers);
    hips.position.set(0, 0.86, 0.025);
    hips.scale.set(1.05, 0.9, 0.78);
    hips.castShadow = true;
    this.group.add(hips);

    const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), shirt);
    torso.position.set(0, 1.19, 0.02);
    torso.scale.set(0.305, 0.385, 0.205);
    torso.castShadow = torso.receiveShadow = true;
    this.group.add(torso);

    const waist = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.25, 0.24, 24), shirt);
    waist.position.set(0, 0.965, 0.02);
    waist.scale.z = 0.8;
    waist.castShadow = true;
    this.group.add(waist);

    const apronFront = new THREE.Mesh(new RoundedBoxGeometry(0.39, 0.49, 0.026, 3, 0.025), apron);
    apronFront.position.set(0, 1.105, -0.194);
    apronFront.castShadow = true;
    this.group.add(apronFront);

    const apronWaist = new THREE.Mesh(new RoundedBoxGeometry(0.45, 0.034, 0.03, 2, 0.008), apron);
    apronWaist.position.set(0, 0.93, -0.17);
    this.group.add(apronWaist);

    for (const side of [-1, 1]) {
      const strap = createTube(
        [
          new THREE.Vector3(side * 0.13, 1.29, -0.195),
          new THREE.Vector3(side * 0.16, 1.42, -0.14),
          new THREE.Vector3(side * 0.17, 1.48, -0.045),
        ],
        0.016,
        apron,
      );
      this.group.add(strap);
    }

    const nameTag = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.047, 0.01, 2, 0.006), tagMaterial);
    nameTag.position.set(0.095, 1.295, -0.214);
    this.group.add(nameTag);
    for (let index = 0; index < 2; index += 1) {
      const tagLine = new THREE.Mesh(new THREE.BoxGeometry(index === 0 ? 0.068 : 0.045, 0.004, 0.003), apron);
      tagLine.position.set(index === 0 ? 0.095 : 0.084, 1.303 - index * 0.013, -0.221);
      this.group.add(tagLine);
    }

    for (const side of [-1, 1]) {
      const shoulder = new THREE.Vector3(side * 0.275, 1.39, 0);
      const elbow = new THREE.Vector3(side * 0.34, 1.165, -0.14);
      const wrist = new THREE.Vector3(side * 0.255, 1.015, -0.34);
      this.group.add(
        createLimb(shoulder, elbow, 0.076, shirt),
        createLimb(elbow, wrist, 0.054, skin),
      );

      const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
      palm.position.copy(wrist).add(new THREE.Vector3(0, -0.006, -0.035));
      palm.scale.set(0.058, 0.032, 0.078);
      palm.castShadow = true;
      this.group.add(palm);

      for (let finger = 0; finger < 4; finger += 1) {
        const offset = (finger - 1.5) * 0.021;
        const start = wrist.clone().add(new THREE.Vector3(offset, -0.008, -0.075));
        const end = start.clone().add(new THREE.Vector3(0, -0.012, -0.058 + Math.abs(finger - 1.5) * 0.008));
        this.group.add(createLimb(start, end, 0.009, skin));
      }
      const thumbStart = wrist.clone().add(new THREE.Vector3(-side * 0.052, -0.008, -0.025));
      const thumbEnd = thumbStart.clone().add(new THREE.Vector3(-side * 0.025, -0.015, -0.055));
      this.group.add(createLimb(thumbStart, thumbEnd, 0.012, skin));
    }

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.15, 20), skin);
    neck.position.y = 1.525;
    neck.castShadow = true;
    this.group.add(neck);

    this.headPivot.name = "cashier-head-pivot";
    this.headPivot.position.set(0, 1.55, 0);
    this.group.add(this.headPivot);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.215, 32, 24), skin);
    head.position.y = 0.205;
    head.scale.set(0.94, 1.08, 0.95);
    head.castShadow = true;
    this.headPivot.add(head);

    const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.155, 28, 18), skin);
    jaw.position.set(0, 0.09, -0.012);
    jaw.scale.set(1.03, 0.82, 0.94);
    jaw.castShadow = true;
    this.headPivot.add(jaw);

    const backHair = new THREE.Mesh(new THREE.SphereGeometry(0.216, 28, 20), hair);
    backHair.position.set(0, 0.21, 0.047);
    backHair.scale.set(0.98, 1.01, 0.86);
    backHair.castShadow = true;
    this.headPivot.add(backHair);

    const hairCap = new THREE.Mesh(
      new THREE.SphereGeometry(0.224, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.48),
      hair,
    );
    hairCap.position.set(0, 0.215, -0.002);
    hairCap.scale.set(0.96, 1.04, 0.97);
    hairCap.castShadow = true;
    this.headPivot.add(hairCap);

    for (let index = 0; index < 5; index += 1) {
      const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.05, 16, 10), hair);
      fringe.position.set((index - 2) * 0.038, 0.36 - Math.abs(index - 2) * 0.008, -0.135);
      fringe.scale.set(1, 0.65, 0.52);
      fringe.rotation.z = (index - 2) * 0.12;
      this.headPivot.add(fringe);
    }

    for (const side of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.041, 18, 12), skin);
      ear.position.set(side * 0.207, 0.19, -0.002);
      ear.scale.set(0.58, 1.08, 0.72);
      this.headPivot.add(ear);
      const innerEar = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), skinDetail);
      innerEar.position.set(side * 0.218, 0.19, -0.009);
      innerEar.scale.set(0.42, 0.85, 0.55);
      this.headPivot.add(innerEar);

      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * EYE_X, EYE_Y, EYE_Z);
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.043, 24, 16), eyeWhite);
      eye.scale.set(1, 0.7, 0.4);
      eyeGroup.add(eye);

      const pupilGroup = side < 0 ? this.leftPupil : this.rightPupil;
      pupilGroup.position.set(0, 0, -0.016);
      const irisMesh = new THREE.Mesh(new THREE.SphereGeometry(0.018, 18, 12), iris);
      irisMesh.scale.z = 0.42;
      pupilGroup.add(irisMesh);
      const pupilMesh = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 14, 10), pupil);
      pupilMesh.position.z = -0.007;
      pupilMesh.scale.z = 0.45;
      pupilGroup.add(pupilMesh);
      const highlight = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), eyeHighlight);
      highlight.position.set(-0.005, 0.006, -0.012);
      pupilGroup.add(highlight);
      eyeGroup.add(pupilGroup);

      const upperLid = new THREE.Mesh(new THREE.TorusGeometry(0.041, 0.0035, 6, 24, Math.PI), skinDetail);
      upperLid.position.z = -0.009;
      upperLid.scale.y = 0.68;
      eyeGroup.add(upperLid);
      this.eyeGroups.push(eyeGroup);
      this.headPivot.add(eyeGroup);

      const eyebrow = createLimb(
        new THREE.Vector3(side * EYE_X - 0.034, 0.283, -0.191),
        new THREE.Vector3(side * EYE_X + 0.034, 0.287, -0.194),
        0.006,
        hair,
      );
      this.headPivot.add(eyebrow);
    }

    const noseBridge = createLimb(
      new THREE.Vector3(0, 0.207, -0.197),
      new THREE.Vector3(0, 0.143, -0.229),
      0.017,
      skin,
    );
    this.headPivot.add(noseBridge);
    const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.027, 20, 14), skin);
    noseTip.position.set(0, 0.134, -0.239);
    noseTip.scale.set(1, 0.78, 0.95);
    this.headPivot.add(noseTip);
    for (const side of [-1, 1]) {
      const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 10, 8), skinDetail);
      nostril.position.set(side * 0.013, 0.119, -0.254);
      this.headPivot.add(nostril);
    }

    const upperLip = createTube(
      [
        new THREE.Vector3(-0.047, 0.077, -0.166),
        new THREE.Vector3(0, 0.068, -0.181),
        new THREE.Vector3(0.047, 0.077, -0.166),
      ],
      0.006,
      mouth,
    );
    const lowerLip = createTube(
      [
        new THREE.Vector3(-0.039, 0.064, -0.168),
        new THREE.Vector3(0, 0.057, -0.179),
        new THREE.Vector3(0.039, 0.064, -0.168),
      ],
      0.0045,
      mouth,
    );
    this.headPivot.add(upperLip, lowerLip);

    this.group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
  }

  update(playerPosition: THREE.Vector3, delta: number): void {
    this.headPivot.getWorldPosition(this.headWorldPosition);
    this.toPlayer.subVectors(playerPosition, this.headWorldPosition);
    const distance = this.toPlayer.length();
    const horizontalDistance = Math.hypot(this.toPlayer.x, this.toPlayer.z);
    const playerWithinGazeRadius = horizontalDistance <= GAZE_RADIUS;
    const dampingDelta = THREE.MathUtils.clamp(delta, 0, 0.1);
    this.elapsed += dampingDelta;
    let desiredYaw = 0;
    let desiredPitch = 0;
    let residualYaw = 0;
    let residualPitch = 0;

    if (playerWithinGazeRadius && distance > 0.001) {
      this.toPlayer.divideScalar(distance);
      const rawYaw = Math.atan2(-this.toPlayer.x, -this.toPlayer.z);
      const rawPitch = Math.asin(THREE.MathUtils.clamp(this.toPlayer.y, -1, 1));
      desiredYaw = THREE.MathUtils.clamp(rawYaw, -MAX_YAW, MAX_YAW);
      desiredPitch = THREE.MathUtils.clamp(rawPitch, -MAX_PITCH, MAX_PITCH);
      residualYaw = rawYaw - desiredYaw;
      residualPitch = rawPitch - desiredPitch;
    }

    this.headPivot.rotation.y = THREE.MathUtils.damp(
      this.headPivot.rotation.y,
      desiredYaw,
      6,
      dampingDelta,
    );
    this.headPivot.rotation.x = THREE.MathUtils.damp(
      this.headPivot.rotation.x,
      desiredPitch,
      6,
      dampingDelta,
    );

    const gazeX = THREE.MathUtils.clamp(-residualYaw * 0.015, -0.009, 0.009);
    const gazeY = THREE.MathUtils.clamp(residualPitch * 0.02, -0.006, 0.006);
    for (const pupilGroup of [this.leftPupil, this.rightPupil]) {
      pupilGroup.position.x = THREE.MathUtils.damp(pupilGroup.position.x, gazeX, 9, dampingDelta);
      pupilGroup.position.y = THREE.MathUtils.damp(pupilGroup.position.y, gazeY, 9, dampingDelta);
    }

    const blinkPhase = this.elapsed % 5.1;
    const blink = blinkPhase < 0.17 ? Math.sin((blinkPhase / 0.17) * Math.PI) : 0;
    for (const eyeGroup of this.eyeGroups) eyeGroup.scale.y = 1 - blink * 0.9;
  }

  dispose(): void {
    disposeObject(this.group);
  }
}
