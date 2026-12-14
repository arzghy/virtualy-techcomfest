import * as THREE from "three";
import { disposeObject } from "./dispose";

/** Titik berdiri pembeli di depan meja kasir (koordinat dunia). */
export const CASHIER_INTERACTION = Object.freeze({ x: 6.85, z: 4.85, radius: 2.2 });

/** Posisi berdiri & arah pandang saat "Jalan ke kasir" (±2 m di depan meja, bukan menempel). */
export const CASHIER_VIEW = Object.freeze({
  position: new THREE.Vector3(6.85, 1.65, 4.0),
  target: new THREE.Vector3(6.85, 1.3, 6.55),
});

const COUNTER_TOP_Y = 0.98;
const CEILING_Y = 4.2;
const BAG_VISIBLE_MS = 9000;
const CELEBRATION_MS = 2600;

const VIRTY = {
  white: "#FFFFFF",
  royal: "#4169E1",
  sky: "#8FCDF3",
  navy: "#1D2B53",
  beak: "#F59E0B",
} as const;

function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function signTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, 224, (ctx) => {
    ctx.fillStyle = "#1D2B53";
    ctx.fillRect(0, 0, 1024, 224);
    ctx.strokeStyle = "#8FCDF3";
    ctx.lineWidth = 6;
    ctx.strokeRect(14, 14, 996, 196);
    ctx.fillStyle = "#FFFFFF";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = "700 96px system-ui, sans-serif";
    ctx.fillText("KASIR", 512, 92);
    ctx.fillStyle = "#8FCDF3";
    ctx.font = "600 44px system-ui, sans-serif";
    ctx.fillText("CHECKOUT · BAYAR DI SINI", 512, 168);
  });
}

function posScreenTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 320, (ctx) => {
    ctx.fillStyle = "#F4F8FF";
    ctx.fillRect(0, 0, 512, 320);
    ctx.fillStyle = "#4169E1";
    ctx.fillRect(0, 0, 512, 64);
    ctx.fillStyle = "#FFFFFF";
    ctx.font = "700 32px system-ui, sans-serif";
    ctx.textBaseline = "middle";
    ctx.fillText("Virtualy POS", 24, 34);
    ctx.fillStyle = "#1D2B53";
    ctx.font = "500 26px system-ui, sans-serif";
    ["Scan keranjang", "Cek harga & diskon", "Bayar QRIS / VA / kartu"].forEach((line, index) => {
      ctx.fillText(`• ${line}`, 28, 118 + index * 52);
    });
    ctx.fillStyle = "#8FCDF3";
    ctx.fillRect(24, 272, 464, 8);
  });
}

function qrTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx) => {
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = "#111827";
    // Pola dekoratif menyerupai QR; bukan kode yang bisa dipindai.
    let seed = 7;
    for (let y = 0; y < 16; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        seed = (seed * 9301 + 49297) % 233280;
        if (seed / 233280 > 0.52) ctx.fillRect(8 + x * 7, 8 + y * 7, 7, 7);
      }
    }
    for (const [x, y] of [[8, 8], [78, 8], [8, 78]]) {
      ctx.fillStyle = "#111827";
      ctx.fillRect(x, y, 42, 42);
      ctx.fillStyle = "#FFFFFF";
      ctx.fillRect(x + 7, y + 7, 28, 28);
      ctx.fillStyle = "#111827";
      ctx.fillRect(x + 14, y + 14, 14, 14);
    }
  });
}

function mesh(geometry: THREE.BufferGeometry, material: THREE.Material, shadow = true): THREE.Mesh {
  const object = new THREE.Mesh(geometry, material);
  object.castShadow = shadow;
  object.receiveShadow = shadow;
  return object;
}

interface Confetti {
  object: THREE.Mesh;
  velocity: THREE.Vector3;
  spin: number;
}

/**
 * Perlengkapan meja kasir: papan nama, monitor POS, EDC/QRIS, lampu gantung,
 * maskot Virty, penanda arah saat keranjang berisi, dan kantong belanja.
 */
export class CashierCounter3D {
  /** Objek yang bisa diklik untuk membuka kasir. */
  readonly pickRoot: THREE.Object3D;

  private readonly desk: THREE.Group;
  private readonly beacon = new THREE.Group();
  private readonly beaconArrow = new THREE.Group();
  private readonly beaconRing: THREE.Mesh;
  private readonly virty = new THREE.Group();
  private readonly virtyWings: THREE.Mesh[] = [];
  private readonly bag = new THREE.Group();
  private readonly lampMaterial: THREE.MeshStandardMaterial;
  private readonly screenMaterial: THREE.MeshStandardMaterial;
  private readonly lampLight: THREE.PointLight;
  private readonly confetti: Confetti[] = [];
  private beaconWanted = false;
  private clock = 0;
  private celebrateUntil = 0;
  private bagHideAt = 0;

  constructor(desk: THREE.Group, room: THREE.Group) {
    this.desk = desk;
    this.pickRoot = desk;

    this.addSign();
    this.screenMaterial = this.addMonitor();
    this.addPaymentTerminal();
    this.lampMaterial = new THREE.MeshStandardMaterial({
      color: "#FFF4DC",
      emissive: "#FFD08A",
      emissiveIntensity: 0.3,
      roughness: 0.35,
    });
    this.addPendants();
    this.lampLight = new THREE.PointLight("#FFD9A0", 0.6, 4.5, 2);
    this.lampLight.position.set(0, 2.0, -0.1);
    desk.add(this.lampLight);
    this.buildVirty();
    this.buildBag();

    this.beaconRing = this.buildBeacon();
    this.beacon.position.set(desk.position.x, 0, desk.position.z);
    this.beacon.visible = false;
    room.add(this.beacon);
  }

  private addSign(): void {
    const sign = new THREE.Group();
    sign.position.set(0, 2.85, -0.3);
    const panel = mesh(
      new THREE.PlaneGeometry(1.9, 0.42),
      new THREE.MeshStandardMaterial({ map: signTexture(), roughness: 0.6, side: THREE.DoubleSide }),
      false,
    );
    panel.rotation.y = Math.PI;
    sign.add(panel);
    const rodMaterial = new THREE.MeshStandardMaterial({ color: "#2B2F36", metalness: 0.6, roughness: 0.4 });
    for (const x of [-0.8, 0.8]) {
      const length = CEILING_Y - 3.06;
      const rod = mesh(new THREE.CylinderGeometry(0.008, 0.008, length, 6), rodMaterial, false);
      rod.position.set(x, 0.21 + length / 2, 0);
      sign.add(rod);
    }
    this.desk.add(sign);
  }

  private addMonitor(): THREE.MeshStandardMaterial {
    const monitor = new THREE.Group();
    monitor.position.set(-0.4, COUNTER_TOP_Y, 0.08);
    monitor.rotation.y = Math.PI - 0.18;
    const dark = new THREE.MeshStandardMaterial({ color: "#20242B", roughness: 0.5, metalness: 0.3 });
    const base = mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.02, 24), dark);
    base.position.y = 0.01;
    monitor.add(base);
    const neck = mesh(new THREE.BoxGeometry(0.04, 0.2, 0.04), dark);
    neck.position.y = 0.11;
    monitor.add(neck);
    const frame = mesh(new THREE.BoxGeometry(0.5, 0.33, 0.035), dark);
    frame.position.y = 0.36;
    frame.rotation.x = -0.12;
    monitor.add(frame);
    const screenTexture = posScreenTexture();
    const screenMaterial = new THREE.MeshStandardMaterial({
      map: screenTexture,
      emissive: "#FFFFFF",
      emissiveMap: screenTexture,
      emissiveIntensity: 0.08,
      roughness: 0.25,
    });
    const screen = mesh(new THREE.PlaneGeometry(0.46, 0.29), screenMaterial, false);
    screen.position.set(0, 0, 0.019);
    frame.add(screen);
    this.desk.add(monitor);
    return screenMaterial;
  }

  private addPaymentTerminal(): void {
    const terminal = new THREE.Group();
    terminal.position.set(0.6, COUNTER_TOP_Y, -0.2);
    terminal.rotation.set(0, Math.PI + 0.25, 0);
    const shell = mesh(
      new THREE.BoxGeometry(0.1, 0.04, 0.18),
      new THREE.MeshStandardMaterial({ color: "#2F3A4A", roughness: 0.55 }),
    );
    shell.position.y = 0.02;
    terminal.add(shell);
    const screen = mesh(
      new THREE.PlaneGeometry(0.08, 0.06),
      new THREE.MeshStandardMaterial({ color: "#8FCDF3", emissive: "#4169E1", emissiveIntensity: 0.4 }),
      false,
    );
    screen.rotation.x = -Math.PI / 2;
    screen.position.set(0, 0.041, 0.045);
    terminal.add(screen);
    const keypad = mesh(
      new THREE.PlaneGeometry(0.08, 0.07),
      new THREE.MeshStandardMaterial({ color: "#C9D2DE", roughness: 0.7 }),
      false,
    );
    keypad.rotation.x = -Math.PI / 2;
    keypad.position.set(0, 0.041, -0.04);
    terminal.add(keypad);

    const stand = new THREE.Group();
    stand.position.set(0.22, 0, 0.05);
    const card = mesh(
      new THREE.BoxGeometry(0.16, 0.2, 0.01),
      new THREE.MeshStandardMaterial({ color: "#FFFFFF", roughness: 0.6 }),
    );
    card.position.y = 0.11;
    card.rotation.x = -0.18;
    stand.add(card);
    const qr = mesh(new THREE.PlaneGeometry(0.12, 0.12), new THREE.MeshBasicMaterial({ map: qrTexture() }), false);
    qr.position.set(0, -0.015, 0.006);
    card.add(qr);
    terminal.add(stand);
    this.desk.add(terminal);
  }

  private addPendants(): void {
    const cord = new THREE.MeshStandardMaterial({ color: "#1F2329", roughness: 0.8 });
    const shade = new THREE.MeshStandardMaterial({
      color: "#1D2B53",
      roughness: 0.55,
      metalness: 0.2,
      side: THREE.DoubleSide,
    });
    for (const x of [-0.8, 0, 0.8]) {
      const lamp = new THREE.Group();
      lamp.position.set(x, 2.15, 0.12);
      const length = CEILING_Y - 2.35;
      const wire = mesh(new THREE.CylinderGeometry(0.005, 0.005, length, 6), cord, false);
      wire.position.y = 0.2 + length / 2;
      lamp.add(wire);
      const cone = mesh(new THREE.ConeGeometry(0.16, 0.2, 24, 1, true), shade, false);
      cone.position.y = 0.1;
      lamp.add(cone);
      const bulb = mesh(new THREE.SphereGeometry(0.055, 16, 12), this.lampMaterial, false);
      bulb.position.y = 0.02;
      lamp.add(bulb);
      this.desk.add(lamp);
    }
  }

  private buildVirty(): void {
    const white = new THREE.MeshStandardMaterial({ color: VIRTY.white, roughness: 0.55 });
    const royal = new THREE.MeshStandardMaterial({ color: VIRTY.royal, roughness: 0.5 });
    const sky = new THREE.MeshStandardMaterial({ color: VIRTY.sky, roughness: 0.55 });
    const navy = new THREE.MeshStandardMaterial({ color: VIRTY.navy, roughness: 0.3 });
    const beak = new THREE.MeshStandardMaterial({ color: VIRTY.beak, roughness: 0.45 });

    const body = mesh(new THREE.SphereGeometry(0.1, 24, 18), white);
    body.scale.set(1, 1.08, 0.95);
    body.position.y = 0.1;
    this.virty.add(body);
    const belly = mesh(new THREE.SphereGeometry(0.075, 20, 14), sky);
    belly.scale.set(1, 1.1, 0.6);
    belly.position.set(0, 0.085, 0.055);
    this.virty.add(belly);
    const crest = mesh(new THREE.ConeGeometry(0.03, 0.07, 12), royal);
    crest.position.set(0, 0.215, -0.01);
    crest.rotation.x = -0.35;
    this.virty.add(crest);
    for (const side of [-1, 1]) {
      const wing = mesh(new THREE.SphereGeometry(0.06, 16, 12), royal);
      wing.scale.set(0.35, 0.85, 1);
      wing.position.set(side * 0.095, 0.1, -0.005);
      this.virty.add(wing);
      this.virtyWings.push(wing);
      const eye = mesh(new THREE.SphereGeometry(0.016, 12, 10), navy, false);
      eye.position.set(side * 0.038, 0.145, 0.085);
      this.virty.add(eye);
      const foot = mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.03, 6), beak);
      foot.position.set(side * 0.035, 0.008, 0.01);
      this.virty.add(foot);
    }
    const beakMesh = mesh(new THREE.ConeGeometry(0.02, 0.05, 12), beak);
    beakMesh.rotation.x = Math.PI / 2;
    beakMesh.position.set(0, 0.12, 0.105);
    this.virty.add(beakMesh);

    // Virty berdiri di samping monitor, menghadap pembeli.
    this.virty.position.set(-0.85, COUNTER_TOP_Y, -0.05);
    this.virty.rotation.y = Math.PI;
    this.desk.add(this.virty);
  }

  private buildBag(): void {
    const paper = new THREE.MeshStandardMaterial({ color: "#C8A27A", roughness: 0.9 });
    const band = new THREE.MeshStandardMaterial({ color: VIRTY.royal, roughness: 0.6 });
    const body = mesh(new THREE.BoxGeometry(0.3, 0.34, 0.14), paper);
    body.position.y = 0.17;
    this.bag.add(body);
    const stripe = mesh(new THREE.BoxGeometry(0.302, 0.05, 0.142), band);
    stripe.position.y = 0.24;
    this.bag.add(stripe);
    for (const z of [-0.05, 0.05]) {
      const handle = mesh(new THREE.TorusGeometry(0.06, 0.006, 6, 18, Math.PI), band);
      handle.position.set(0, 0.34, z);
      this.bag.add(handle);
    }
    this.bag.position.set(0.15, COUNTER_TOP_Y, -0.15);
    this.bag.rotation.y = Math.PI + 0.2;
    this.bag.visible = false;
    this.desk.add(this.bag);
  }

  private buildBeacon(): THREE.Mesh {
    const glow = new THREE.MeshBasicMaterial({ color: VIRTY.sky, transparent: true, opacity: 0.9, depthWrite: false });
    const core = new THREE.MeshBasicMaterial({ color: VIRTY.royal });
    const head = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.2, 20), core);
    head.rotation.x = Math.PI;
    this.beaconArrow.add(head);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.18, 12), core);
    shaft.position.y = 0.19;
    this.beaconArrow.add(shaft);
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 8, 32), glow);
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.08;
    this.beaconArrow.add(halo);
    this.beaconArrow.position.set(0, 2.3, -0.45);
    this.beacon.add(this.beaconArrow);

    const ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.52, 48), glow.clone());
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(0, 0.02, CASHIER_INTERACTION.z - this.desk.position.z);
    this.beacon.add(ring);
    return ring;
  }

  /** Titik dunia tempat keranjang diletakkan di atas meja. */
  getBasketDock(): { position: THREE.Vector3; quaternion: THREE.Quaternion } {
    this.desk.updateWorldMatrix(true, false);
    const position = this.desk.localToWorld(new THREE.Vector3(0.18, COUNTER_TOP_Y + 0.01, -0.18));
    const quaternion = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.15, 0));
    return { position, quaternion };
  }

  setBeaconVisible(visible: boolean): void {
    this.beaconWanted = visible;
    this.beacon.visible = visible;
  }

  /** Pembeli sudah di meja: sembunyikan panah agar tidak menutupi pandangan. */
  setPlayerAtCounter(atCounter: boolean): void {
    this.beacon.visible = this.beaconWanted && !atCounter;
  }

  celebrate(reducedMotion: boolean): void {
    const now = this.clock * 1000;
    this.bag.visible = true;
    this.bagHideAt = now + BAG_VISIBLE_MS;
    if (reducedMotion) return;
    this.celebrateUntil = now + CELEBRATION_MS;
    const colors = [VIRTY.royal, VIRTY.sky, VIRTY.beak, "#FFFFFF"];
    for (let index = 0; index < 28; index += 1) {
      const piece = new THREE.Mesh(
        new THREE.PlaneGeometry(0.035, 0.02),
        new THREE.MeshBasicMaterial({ color: colors[index % colors.length], side: THREE.DoubleSide }),
      );
      piece.position.set(-0.85, COUNTER_TOP_Y + 0.25, -0.05);
      this.desk.add(piece);
      const angle = (index / 28) * Math.PI * 2;
      this.confetti.push({
        object: piece,
        velocity: new THREE.Vector3(Math.cos(angle) * 0.6, 1.4 + (index % 5) * 0.12, Math.sin(angle) * 0.6 - 0.3),
        spin: 4 + (index % 7),
      });
    }
  }

  setTheme(night: boolean): void {
    this.lampMaterial.emissiveIntensity = night ? 3.2 : 0.3;
    this.screenMaterial.emissiveIntensity = night ? 0.55 : 0.08;
    this.lampLight.intensity = night ? 5.5 : 0.6;
  }

  update(delta: number): void {
    this.clock += delta;
    const now = this.clock * 1000;

    if (this.beacon.visible) {
      this.beaconArrow.position.y = 2.3 + Math.sin(this.clock * 3) * 0.06;
      this.beaconArrow.rotation.y += delta * 1.6;
      const pulse = 0.55 + Math.sin(this.clock * 4) * 0.25;
      (this.beaconRing.material as THREE.MeshBasicMaterial).opacity = pulse;
    }

    const celebrating = now < this.celebrateUntil;
    const hop = celebrating ? Math.abs(Math.sin(this.clock * 9)) * 0.07 : Math.abs(Math.sin(this.clock * 1.4)) * 0.008;
    this.virty.position.y = COUNTER_TOP_Y + hop;
    this.virty.rotation.z = celebrating ? Math.sin(this.clock * 6) * 0.18 : 0;
    const flap = celebrating ? Math.sin(this.clock * 24) * 0.7 : Math.sin(this.clock * 2) * 0.05;
    this.virtyWings.forEach((wing, index) => {
      wing.rotation.z = (index === 0 ? 1 : -1) * Math.max(0, flap);
    });

    for (let index = this.confetti.length - 1; index >= 0; index -= 1) {
      const piece = this.confetti[index];
      piece.velocity.y -= 3.2 * delta;
      piece.object.position.addScaledVector(piece.velocity, delta);
      piece.object.rotation.x += piece.spin * delta;
      piece.object.rotation.y += piece.spin * 0.7 * delta;
      if (piece.object.position.y < COUNTER_TOP_Y - 0.9) {
        disposeObject(piece.object);
        this.confetti.splice(index, 1);
      }
    }

    if (this.bag.visible && now > this.bagHideAt) this.bag.visible = false;
  }

  dispose(): void {
    for (const piece of this.confetti) disposeObject(piece.object);
    this.confetti.length = 0;
    this.lampLight.removeFromParent();
    this.lampLight.dispose();
    disposeObject(this.beacon);
  }
}
