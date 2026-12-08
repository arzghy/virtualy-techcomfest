import * as THREE from "three";
import { disposeObject } from "./dispose";

export class PlayerHand {
  readonly group = new THREE.Group();

  private readonly fingers: THREE.Group[] = [];
  private readonly forearm: THREE.Mesh;
  private readonly cuff: THREE.Mesh;

  constructor(scene: THREE.Scene, side: "left" | "right" = "right") {
    this.group.name = `player-${side}-hand`;
    this.group.visible = false;
    scene.add(this.group);

    const skin = new THREE.MeshStandardMaterial({ color: "#C98F6B", roughness: 0.82 });
    const sleeve = new THREE.MeshStandardMaterial({ color: "#1D3557", roughness: 0.86 });

    const palm = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
    palm.scale.set(0.068, 0.032, 0.085);
    this.group.add(palm);

    const fingerPositions = [-0.045, -0.015, 0.015, 0.045];
    fingerPositions.forEach((x, index) => {
      const finger = new THREE.Group();
      finger.position.set(x, 0, 0.055);
      const fingerMesh = new THREE.Mesh(
        new THREE.CapsuleGeometry(0.011, index === 3 ? 0.045 : 0.06, 4, 10),
        skin,
      );
      fingerMesh.rotation.x = Math.PI / 2;
      fingerMesh.position.z = index === 3 ? 0.033 : 0.041;
      finger.add(fingerMesh);
      this.fingers.push(finger);
      this.group.add(finger);
    });

    const thumb = new THREE.Group();
    const thumbSide = side === "left" ? 1 : -1;
    thumb.position.set(thumbSide * 0.064, -0.004, 0.005);
    thumb.rotation.z = thumbSide * 0.55;
    const thumbMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.014, 0.052, 4, 10), skin);
    thumbMesh.rotation.x = Math.PI / 2;
    thumbMesh.position.z = 0.035;
    thumb.add(thumbMesh);
    this.fingers.push(thumb);
    this.group.add(thumb);

    this.forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.052, 0.32, 16), skin);
    this.forearm.rotation.x = Math.PI / 2;
    this.forearm.position.z = -0.22;
    this.group.add(this.forearm);

    this.cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.06, 0.15, 16), sleeve);
    this.cuff.rotation.x = Math.PI / 2;
    this.cuff.position.z = -0.43;
    this.group.add(this.cuff);
  }

  setPose(position: THREE.Vector3, lookAt: THREE.Vector3, grip: number, armLength = 0.32): void {
    this.group.visible = true;
    this.group.position.copy(position);
    this.group.lookAt(lookAt);
    for (const finger of this.fingers) finger.rotation.x = grip * 0.82;
    const length = THREE.MathUtils.clamp(armLength, 0.32, 1.8);
    this.forearm.scale.y = length / 0.32;
    this.forearm.position.z = -(0.06 + length * 0.5);
    this.cuff.position.z = -(0.06 + length + 0.075);
  }

  hide(): void {
    this.group.visible = false;
  }

  dispose(): void {
    disposeObject(this.group);
  }
}
