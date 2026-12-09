import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js'

/** Materials the props borrow from the scene so instances stay shared. */
export type PropKit = {
  chrome: THREE.Material
  wood: THREE.Material
  ceramic: THREE.Material
  glass: THREE.Material
  leaf: THREE.Material
  soil: THREE.Material
  cloth: (color: string) => THREE.Material
  leather: (color: string) => THREE.Material
  rand: () => number
}

function castAll<T extends THREE.Object3D>(obj: T, cast = true) {
  obj.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = cast
      o.receiveShadow = true
    }
  })
  return obj
}

function mesh(geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  return m
}

/** Smooth-shaded copy of a geometry: welds seams so folds can be displaced without cracks. */
function softened(geo: THREE.BufferGeometry) {
  geo.deleteAttribute('normal')
  geo.deleteAttribute('uv')
  const merged = BufferGeometryUtils.mergeVertices(geo, 1e-4)
  geo.dispose()
  return merged
}

// ---------- garments ----------

function displaceCloth(geo: THREE.BufferGeometry, folds: number, depth: number, flare: number) {
  const pos = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const drop = THREE.MathUtils.clamp(-y / 0.8, 0, 1.6)
    // folds deepen toward the hem, and the hem flares slightly outward
    pos.setX(i, x * (1 + drop * flare))
    pos.setZ(i, pos.getZ(i) + Math.sin(x * folds + y * 4) * depth * drop + Math.sin(x * folds * 2.3) * depth * 0.25)
  }
  geo.computeVertexNormals()
  return geo
}

function extrudeCloth(shape: THREE.Shape) {
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.028,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 14,
  })
  geo.translate(0, 0, -0.014)
  return softened(geo)
}

/** Shirt / blouse silhouette with dropped sleeves. */
export function topGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-0.06, 0)
  s.lineTo(-0.19, -0.03)
  s.quadraticCurveTo(-0.24, -0.05, -0.27, -0.12)
  s.lineTo(-0.3, -0.5)
  s.lineTo(-0.25, -0.51)
  s.lineTo(-0.225, -0.24)
  s.lineTo(-0.225, -0.68)
  s.quadraticCurveTo(0, -0.71, 0.225, -0.68)
  s.lineTo(0.225, -0.24)
  s.lineTo(0.25, -0.51)
  s.lineTo(0.3, -0.5)
  s.lineTo(0.27, -0.12)
  s.quadraticCurveTo(0.24, -0.05, 0.19, -0.03)
  s.lineTo(0.06, 0)
  s.quadraticCurveTo(0, -0.08, -0.06, 0)
  return displaceCloth(extrudeCloth(s), 38, 0.008, 0.04)
}

/** Long A-line dress. */
export function dressGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-0.05, 0)
  s.lineTo(-0.15, -0.02)
  s.quadraticCurveTo(-0.19, -0.1, -0.17, -0.34)
  s.quadraticCurveTo(-0.15, -0.42, -0.17, -0.5)
  s.lineTo(-0.3, -1.12)
  s.quadraticCurveTo(0, -1.16, 0.3, -1.12)
  s.lineTo(0.17, -0.5)
  s.quadraticCurveTo(0.15, -0.42, 0.17, -0.34)
  s.quadraticCurveTo(0.19, -0.1, 0.15, -0.02)
  s.lineTo(0.05, 0)
  s.quadraticCurveTo(0, -0.1, -0.05, 0)
  return displaceCloth(extrudeCloth(s), 30, 0.016, 0.06)
}

/**
 * Hanger whose hook sits at the origin. `tube` sets the arm thickness (wire vs wood);
 * `bar` adds the straight trouser bar.
 */
export function hangerGeometry(tube = 0.006, bar = false) {
  // a wide, shallow arc so the shoulders span the garment
  const arc = 0.85
  const shoulder = new THREE.TorusGeometry(0.5, tube, 6, 28, arc)
  shoulder.rotateZ(Math.PI / 2 - arc / 2)
  shoulder.translate(0, -0.525, 0)
  const hook = new THREE.TorusGeometry(0.022, 0.0035, 6, 14, Math.PI * 1.3)
  const neck = new THREE.CylinderGeometry(0.003, 0.003, 0.03, 6).translate(0, -0.02, 0)
  const parts: THREE.BufferGeometry[] = [shoulder, hook, neck]
  if (bar) parts.push(new THREE.CylinderGeometry(tube, tube, 0.41, 8).rotateZ(Math.PI / 2).translate(0, -0.07, 0))
  const merged = BufferGeometryUtils.mergeGeometries(parts)!
  parts.forEach((g) => g.dispose())
  return merged
}

/** Trousers folded over a hanger bar: a long panel with a centre crease and a slight leg split. */
export function pantsGeometry() {
  const s = new THREE.Shape()
  s.moveTo(-0.17, -0.06)
  s.quadraticCurveTo(0, -0.075, 0.17, -0.06)
  s.lineTo(0.16, -0.62)
  s.lineTo(0.02, -0.63)
  s.lineTo(0, -0.58)
  s.lineTo(-0.02, -0.63)
  s.lineTo(-0.16, -0.62)
  s.lineTo(-0.17, -0.06)
  return displaceCloth(extrudeCloth(s), 24, 0.01, 0.02)
}

// ---------- dress form mannequin ----------

export function mannequin(kit: PropKit, dressColor: string, beltColor: string) {
  const group = new THREE.Group()
  const body = [
    [0.0, 0.86],
    [0.17, 0.87],
    [0.19, 0.95],
    [0.175, 1.05],
    [0.135, 1.14],
    [0.15, 1.24],
    [0.18, 1.32],
    [0.175, 1.4],
    [0.14, 1.46],
    [0.06, 1.5],
    [0.045, 1.58],
    [0.0, 1.6],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const torso = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(body).getPoints(40), 48), kit.cloth(dressColor))
  torso.scale.z = 0.74
  group.add(torso)

  // skirt: a lathe flared to the floor, rippled into soft godets
  const skirtProfile = [
    [0.138, 1.13],
    [0.2, 0.95],
    [0.3, 0.6],
    [0.4, 0.25],
    [0.45, 0.05],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const skirtGeo = new THREE.LatheGeometry(new THREE.SplineCurve(skirtProfile).getPoints(30), 96)
  const p = skirtGeo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const a = Math.atan2(z, x)
    const depth = THREE.MathUtils.clamp((1.13 - y) / 1.08, 0, 1)
    const k = 1 + Math.sin(a * 11) * 0.06 * depth + Math.sin(a * 5 + 1.3) * 0.03 * depth
    p.setXYZ(i, x * k, y, z * k * 0.85)
  }
  skirtGeo.computeVertexNormals()
  group.add(mesh(skirtGeo, kit.cloth(dressColor)))

  const belt = mesh(new THREE.TorusGeometry(0.139, 0.012, 8, 48), kit.leather(beltColor), 0, 1.14, 0)
  belt.rotation.x = Math.PI / 2
  belt.scale.y = 0.76
  group.add(belt)

  group.add(mesh(new THREE.CylinderGeometry(0.048, 0.05, 0.05, 24), kit.wood, 0, 1.62, 0))
  group.add(mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 12), kit.chrome, 0, 1.67, 0))
  group.add(mesh(new THREE.SphereGeometry(0.022, 16, 12), kit.wood, 0, 1.71, 0))
  group.add(mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.025, 40), kit.chrome, 0, 0.0125, 0))
  return castAll(group)
}

/** Male full-form mannequin in a shirt and trousers, standing on a glass-plate stand. */
export function maleMannequin(kit: PropKit, shirt: string, trousers: string, shoe: string, belt: string) {
  const group = new THREE.Group()
  const chest = [
    [0.0, 0.96],
    [0.165, 0.97],
    [0.175, 1.04],
    [0.168, 1.12],
    [0.175, 1.2],
    [0.195, 1.3],
    [0.205, 1.38],
    [0.218, 1.45],
    [0.205, 1.5],
    [0.13, 1.545],
    [0.062, 1.56],
    [0.056, 1.63],
    [0.0, 1.65],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const torso = mesh(new THREE.LatheGeometry(new THREE.SplineCurve(chest).getPoints(44), 48), kit.cloth(shirt))
  torso.scale.z = 0.66
  group.add(torso)

  // shirt collar and placket
  const collar = mesh(new THREE.TorusGeometry(0.064, 0.014, 8, 32), kit.cloth(shirt), 0, 1.565, 0)
  collar.rotation.x = Math.PI / 2
  collar.scale.y = 0.85
  group.add(collar)
  group.add(mesh(new THREE.BoxGeometry(0.03, 0.5, 0.008), kit.cloth(shirt), 0, 1.27, 0.128))

  // sleeves hanging from the shoulders, wooden hands
  for (const side of [-1, 1]) {
    const sleeve = mesh(new THREE.CapsuleGeometry(0.048, 0.5, 6, 16), kit.cloth(shirt), side * 0.245, 1.2, 0)
    sleeve.rotation.z = side * 0.07
    group.add(sleeve)
    group.add(mesh(new THREE.CapsuleGeometry(0.034, 0.07, 6, 12), kit.wood, side * 0.262, 0.89, 0.01))
  }

  // trousers: waistband, seat and two tapered legs
  const belted = mesh(new THREE.TorusGeometry(0.168, 0.016, 8, 48), kit.leather(belt), 0, 0.985, 0)
  belted.rotation.x = Math.PI / 2
  belted.scale.y = 0.66
  group.add(belted)
  const seat = mesh(new THREE.CylinderGeometry(0.17, 0.165, 0.2, 40), kit.cloth(trousers), 0, 0.88, 0)
  seat.scale.z = 0.7
  group.add(seat)
  for (const side of [-1, 1]) {
    const leg = mesh(new THREE.CylinderGeometry(0.085, 0.068, 0.76, 28), kit.cloth(trousers), side * 0.085, 0.42, 0)
    leg.scale.z = 0.9
    group.add(leg)
    group.add(mesh(new RoundedBoxGeometry(0.1, 0.06, 0.26, 2, 0.025), kit.leather(shoe), side * 0.09, 0.035, 0.04))
  }

  group.add(mesh(new THREE.CylinderGeometry(0.05, 0.052, 0.04, 24), kit.wood, 0, 1.665, 0))
  // support rod into the calf and a round base plate
  group.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 8), kit.chrome, 0.085, 0.16, -0.08))
  group.add(mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.012, 48), kit.glass, 0, 0.006, 0))
  return castAll(group)
}

// ---------- fiddle-leaf fig in a ceramic planter ----------

function leafGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.bezierCurveTo(0.09, 0.03, 0.13, 0.14, 0.1, 0.24)
  s.bezierCurveTo(0.08, 0.3, 0.03, 0.33, 0, 0.34)
  s.bezierCurveTo(-0.03, 0.33, -0.08, 0.3, -0.1, 0.24)
  s.bezierCurveTo(-0.13, 0.14, -0.09, 0.03, 0, 0)
  const geo = new THREE.ShapeGeometry(s, 10)
  const p = geo.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    // cup along the midrib, and droop toward the tip
    p.setZ(i, x * x * 3.2 - y * y * 0.9)
  }
  geo.computeVertexNormals()
  return geo
}

export function plant(kit: PropKit) {
  const group = new THREE.Group()
  const potProfile = [
    [0.0, 0.0],
    [0.16, 0.0],
    [0.19, 0.04],
    [0.22, 0.46],
    [0.235, 0.5],
    [0.21, 0.5],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  group.add(mesh(new THREE.LatheGeometry(potProfile, 48), kit.ceramic))
  group.add(mesh(new THREE.CircleGeometry(0.21, 32).rotateX(-Math.PI / 2), kit.soil, 0, 0.47, 0))

  const trunk = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.45, 0),
    new THREE.Vector3(0.02, 0.9, 0.01),
    new THREE.Vector3(-0.03, 1.4, 0.02),
    new THREE.Vector3(0.01, 1.95, 0),
  ])
  group.add(mesh(new THREE.TubeGeometry(trunk, 24, 0.018, 8), kit.wood))

  const count = 46
  const leaves = new THREE.InstancedMesh(leafGeometry(), kit.leaf, count)
  const o = new THREE.Object3D()
  const tint = new THREE.Color()
  for (let i = 0; i < count; i++) {
    const t = i / count
    const y = 0.95 + t * 1.05
    const at = trunk.getPoint(THREE.MathUtils.clamp((y - 0.45) / 1.5, 0, 1))
    const a = i * 2.39996 // golden-angle phyllotaxis
    o.position.set(at.x + Math.cos(a) * 0.03, y, at.z + Math.sin(a) * 0.03)
    o.rotation.set(0, -a + Math.PI / 2, 0)
    o.rotateX(-0.9 - kit.rand() * 0.5 + t * 0.4)
    o.scale.setScalar(0.75 + kit.rand() * 0.45 - t * 0.15)
    o.updateMatrix()
    leaves.setMatrixAt(i, o.matrix)
    tint.setHSL(0.29 + kit.rand() * 0.04, 0.28 + kit.rand() * 0.12, 0.26 + kit.rand() * 0.1)
    leaves.setColorAt(i, tint)
  }
  group.add(leaves)
  return castAll(group)
}

// ---------- small boutique objects ----------

function pumpGeometry() {
  const s = new THREE.Shape()
  s.moveTo(0, 0.012)
  s.quadraticCurveTo(0, 0, 0.02, 0)
  s.lineTo(0.1, 0)
  s.quadraticCurveTo(0.16, 0, 0.2, 0.062)
  s.lineTo(0.206, 0.006)
  s.lineTo(0.218, 0)
  s.lineTo(0.236, 0.075)
  s.lineTo(0.24, 0.112)
  s.quadraticCurveTo(0.17, 0.084, 0.11, 0.058)
  s.quadraticCurveTo(0.05, 0.048, 0.015, 0.034)
  s.quadraticCurveTo(0, 0.03, 0, 0.012)
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.05,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 10,
  })
  geo.translate(-0.12, 0, -0.025)
  return geo
}

/** A pair of pumps; pass a shared pump geometry so pairs reuse one buffer. */
export function shoes(kit: PropKit, pump: THREE.BufferGeometry, color: string) {
  const group = new THREE.Group()
  const right = mesh(pump, kit.leather(color), 0.035, 0, 0.045)
  right.rotation.y = -0.12
  group.add(mesh(pump, kit.leather(color), 0, 0, -0.045), right)
  group.rotation.y = -Math.PI / 2 + 0.5
  return castAll(group)
}
export { pumpGeometry }

export function perfume(kit: PropKit, tall = false) {
  const group = new THREE.Group()
  const h = tall ? 0.11 : 0.08
  group.add(mesh(new RoundedBoxGeometry(0.06, h, 0.04, 2, 0.008), kit.glass, 0, h / 2, 0))
  group.add(mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.03, 16), kit.chrome, 0, h + 0.015, 0))
  return castAll(group)
}

export function hatBox(kit: PropKit, color: string, bandColor: string) {
  const group = new THREE.Group()
  group.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.16, 40), kit.cloth(color), 0, 0.08, 0))
  group.add(mesh(new THREE.CylinderGeometry(0.157, 0.157, 0.035, 40), kit.cloth(color), 0, 0.165, 0))
  group.add(mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.02, 40), kit.cloth(bandColor), 0, 0.11, 0))
  return castAll(group)
}

/** Ceramic vase holding a hydrangea head built from tiny instanced florets. */
export function hydrangeaVase(kit: PropKit, florets: string[]) {
  const group = new THREE.Group()
  const vaseProfile = [
    [0, 0],
    [0.07, 0],
    [0.1, 0.08],
    [0.085, 0.2],
    [0.05, 0.27],
    [0.06, 0.3],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  group.add(mesh(new THREE.LatheGeometry(new THREE.SplineCurve(vaseProfile).getPoints(24), 40), kit.ceramic))

  const count = 90
  const bloom = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.026, 1), kit.cloth('#FFFFFF'), count)
  const o = new THREE.Object3D()
  const c = new THREE.Color()
  for (let i = 0; i < count; i++) {
    // scatter florets over an upper dome
    const theta = kit.rand() * Math.PI * 2
    const phi = Math.acos(1 - kit.rand() * 0.75)
    const r = 0.13 + kit.rand() * 0.02
    o.position.set(Math.sin(phi) * Math.cos(theta) * r, 0.36 + Math.cos(phi) * r * 0.8, Math.sin(phi) * Math.sin(theta) * r)
    o.rotation.set(kit.rand() * 3, kit.rand() * 3, 0)
    o.scale.setScalar(0.8 + kit.rand() * 0.5)
    o.updateMatrix()
    bloom.setMatrixAt(i, o.matrix)
    bloom.setColorAt(i, c.set(florets[Math.floor(kit.rand() * florets.length)]))
  }
  group.add(bloom)
  return castAll(group)
}

export type PendantStyle = {
  shade: THREE.Material
  inner: THREE.Material
  diffuser: THREE.Material
  strap: THREE.Material
}

/**
 * Bell pendant: painted metal shade with a glowing white interior, hung on a stem
 * by a leather saddle strap riveted to both sides. Returns the ceiling pivot so it can sway.
 */
export function bellPendant(kit: PropKit, drop: number, style: PendantStyle) {
  const pivot = new THREE.Group()
  const lamp = new THREE.Group()
  lamp.position.y = -drop
  pivot.add(lamp)

  // ceiling canopy and cord, in the shade colour
  pivot.add(mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.03, 40), style.shade, 0, -0.015, 0))
  pivot.add(mesh(new THREE.CylinderGeometry(0.003, 0.003, drop - 0.16, 6), style.shade, 0, -(drop - 0.16) / 2, 0))

  const profile = [
    [0.022, 0.0],
    [0.06, -0.006],
    [0.11, -0.04],
    [0.158, -0.12],
    [0.198, -0.235],
    [0.222, -0.318],
    [0.226, -0.33],
  ].map(([r, y]) => new THREE.Vector2(r, y))
  const curve = new THREE.SplineCurve(profile).getPoints(28)
  lamp.add(mesh(new THREE.LatheGeometry(curve, 72), style.shade))
  // closed at the top so the glowing interior cannot leak through the stem opening
  const innerCurve = [new THREE.Vector2(0, -0.012), ...curve.slice(1).map((v) => new THREE.Vector2(v.x * 0.965, v.y - 0.006))]
  lamp.add(mesh(new THREE.LatheGeometry(innerCurve, 72), style.inner))
  lamp.add(mesh(new THREE.CircleGeometry(0.2, 48).rotateX(Math.PI / 2), style.diffuser, 0, -0.3, 0))

  // stem and saddle strap
  lamp.add(mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.035, 24), style.shade, 0, 0.012, 0))
  lamp.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 10), style.shade, 0, 0.1, 0))
  // painted, not chrome: a mirror finish here reflects the environment's light panels into a hotspot
  const junction = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.016, 24), style.shade, 0, 0.13, 0)
  junction.rotation.x = Math.PI / 2
  lamp.add(junction)
  for (const side of [-1, 1]) {
    const top = new THREE.Vector2(0, 0.13)
    const rivet = new THREE.Vector2(side * 0.128, -0.058)
    const len = top.distanceTo(rivet)
    const strap = mesh(new THREE.BoxGeometry(0.026, len, 0.005), style.strap, (top.x + rivet.x) / 2, (top.y + rivet.y) / 2, 0)
    strap.rotation.z = Math.atan2(top.x - rivet.x, top.y - rivet.y) * -1
    lamp.add(strap)
    lamp.add(mesh(new THREE.SphereGeometry(0.011, 12, 8), kit.chrome, rivet.x, rivet.y, 0))
  }
  pivot.traverse((o) => {
    o.castShadow = false
  })
  return pivot
}
