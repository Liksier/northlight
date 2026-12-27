import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random, surface } from './textures.js'

const TAU = Math.PI * 2
export const flameY = 16.95
const standard = (color, options = {}) => new T.MeshStandardMaterial({ color, ...options })
const glow = (r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r, g, b) })
const up = new T.Vector3(0, 1, 0)
const vec = (...p) => new T.Vector3(...p)

// Bake static details by material to keep the railings and stonework inexpensive.
export function buildIsland(scene) {
  const parts = new Map()
  const iron = standard(0x25303a, { metalness: 0.56, roughness: 0.41 })
  const paint = standard(0xa72d19, { metalness: 0.28, roughness: 0.32 })
  const copper = standard(0xb97939, { metalness: 0.53, roughness: 0.34 })
  const chalk = surface(false),
    white = standard(0xfffcf4, chalk),
    red = standard(0xbb3924, chalk)
  const rock = standard(0xffffff, { ...surface(true), vertexColors: true, flatShading: true })
  const warm = glow(1.65, 0.59, 0.116)
  const lamp = glow(12, 5, 1.2)
  const glass = standard(0xffbb65, {
    emissive: 0xff952e,
    emissiveIntensity: 0.58,
    transparent: true,
    opacity: 0.29,
    roughness: 0.14,
    depthWrite: false,
    side: T.DoubleSide,
  })
  function add(geo, mat, x, y, z, rotation) {
    if (rotation) geo.applyQuaternion(rotation)
    geo.translate(x, y, z)
    if (!parts.has(mat)) parts.set(mat, [])
    parts.get(mat).push(geo.index ? geo.toNonIndexed() : geo)
  }
  function box(mat, w, h, d, x, y, z, angle = 0) {
    add(new T.BoxGeometry(w, h, d).rotateY(angle), mat, x, y, z)
  }
  function cyl(mat, b, t, y, h, x = 0, z = 0, segments = 64, open = false) {
    add(new T.CylinderGeometry(t, b, h, segments, 1, open), mat, x, y, z)
  }
  function ring(mat, r, t, y) {
    add(new T.TorusGeometry(r, t, 8, 72).rotateX(Math.PI / 2), mat, 0, y, 0)
  }
  function rod(mat, a, b, r = 0.03) {
    const dir = b.clone().sub(a),
      mid = a.clone().lerp(b, 0.5)
    add(
      new T.CylinderGeometry(r, r, dir.length(), 7),
      mat,
      ...mid.toArray(),
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    )
  }
  function bulb(x, y, z, intensity, range) {
    const light = new T.PointLight(0xff9d45, intensity, range)
    light.position.set(x, y, z)
    scene.add(light)
  }
  // Fractured basalt columns, cut by angled bedding planes.
  function crag(x, z, base, rx, rz, height, lean = 0) {
    const sides = 5 + Math.floor(random() * 5),
      phase = random() * TAU
    const verts = [],
      uv = [],
      tints = [],
      rows = []
    const tilt = (random() - 0.5) * 0.62,
      cross = (random() - 0.5) * 0.55
    const tint = 0.58 + random() * 0.56
    const rim = Array.from({ length: sides }, (_, i) => {
      const a = phase + (TAU * (i + random() * 0.45)) / sides
      return [(0.72 + random() * 0.45) * Math.cos(a), (0.76 + random() * 0.42) * Math.sin(a)]
    })
    for (const [s, h] of [
      [1.18, 0],
      [1, 0.48],
      [0.89, 0.84],
      [0.68, 1],
      [0.08, 1.02],
    ]) {
      rows.push(
        rim.map(([a, b]) => {
          const u = a * rx * s * (0.87 + random() * 0.26),
            v = b * rz * s * (0.84 + random() * 0.32)
          return [
            u + lean * (1 - h),
            height * (h + 0.11 * (random() - 0.5)) + h * (u * tilt + v * cross),
            v,
          ]
        }),
      )
    }
    function tri(a, b, c) {
      const tint2 = tint * (0.94 + random() * 0.12)
      // Planar UVs in the dominant projection avoid stretched cliffs.
      const face = vec(...b)
        .sub(vec(...a))
        .cross(vec(...c).sub(vec(...a)))
      const X = Math.abs(face.x),
        Y = Math.abs(face.y),
        Z = Math.abs(face.z)
      for (const [u, v, w] of [a, b, c]) {
        verts.push(u, v, w)
        uv.push((X > Math.max(Y, Z) ? w : u) / 2.9, (Y > Math.max(X, Z) ? w : v) / 2.9)
        const light = tint2 * (0.7 + 0.3 * Math.min(1, Math.max(0, (v + base) / 3)))
        tints.push(light, light, light)
      }
    }
    for (let j = 0; j < rows.length - 1; j++)
      for (let i = 0; i < sides; i++) {
        const k = (i + 1) % sides,
          lo = rows[j],
          hi = rows[j + 1]
        tri(lo[i], hi[i], lo[k])
        tri(lo[k], hi[i], hi[k])
        if (j === 3) tri(hi[i], [0, height * 1.02, 0], hi[k])
      }
    const g = new T.BufferGeometry()
    for (const [name, data, n] of [
      ['position', verts, 3],
      ['uv', uv, 2],
      ['color', tints, 3],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(data, n))
    g.computeVertexNormals()
    add(g, rock, x, base, z)
  }
  crag(0, 0, -2, 5.6, 4.8, 6.6)
  for (let i = 0; i < 140; i++) {
    const a = i * 2.4,
      d = Math.sqrt(random()),
      x = 7.6 * d * Math.cos(a),
      z = 5.3 * d * Math.sin(a)
    const top = Math.min(5.18, 5.28 - 4 * d * d + random() * 1.8 - 0.72 + Math.sin(3 * a) * d)
    crag(x, z, -1.6, 1 + random() * 1.7, 0.72 + random() * 1.2, top + 1.6, -1.25)
  }
  for (let i = 0; i < 100; i++) {
    const a = i * 2.4,
      d = 0.91 + random() * 0.55
    crag(
      8 * d * Math.cos(a),
      5.8 * d * Math.sin(a),
      -1.6,
      0.42 + random() * 1.6,
      0.48 + random(),
      1.55 + random() * 1.65,
      -0.65,
    )
  }
  for (const [x, z, h] of [
    [-13, 2, 1.4],
    [-16, 3, 0.7],
    [12, -3, 1.7],
    [14, -4, 0.9],
    [4, 8, 0.48],
  ]) {
    for (let j = 0; j < 9; j++)
      crag(x + random() * 3 - 1.5, z + random() * 2 - 1, -1, 0.7 + random(), 1, h * random() + 1.3, -1)
  }

  cyl(iron, 2.63, 2.53, 5.11, 0.54)
  cyl(white, 2.49, 2.35, 5.47, 0.29)
  cyl(white, 2.13, 1.6, 8.45, 5.8)
  cyl(red, 1.6, 1.39, 12.49, 2.28)
  cyl(white, 1.39, 1.27, 14.27, 1.28)
  cyl(iron, 2.24, 2.19, 5.81, 0.41)
  ring(iron, 2.19, 0.061, 6.04)
  for (const [y, r] of [
    [11.33, 1.61],
    [13.64, 1.4],
    [14.86, 1.34],
  ])
    ring(y < 14 ? red : white, r, 0.035, y)
  // Recessed window frames and mullions follow the taper.
  function facade(angle, y, r, w, h, door = false) {
    const at = (mat, width, height, depth, dr, dy = 0, side = 0) => {
      const dist = r + dr
      box(
        mat,
        width,
        height,
        depth,
        dist * Math.sin(angle) + side * Math.cos(angle),
        y + dy,
        dist * Math.cos(angle) - side * Math.sin(angle),
        angle,
      )
    }
    at(iron, w + 0.13, h + 0.17, 0.155, -0.012)
    at(door ? iron : warm, w, h, 0.032, 0.071)
    at(white, w + 0.23, 0.11, 0.25, 0.028, -h / 2 - 0.12)
    at(iron, w + 0.18, 0.101, 0.22, 0.052, h / 2 + 0.1)
    if (door) {
      at(warm, w * 0.6, h * 0.26, 0.04, 0.105, h * 0.21)
      at(iron, 0.052, h * 0.26, 0.045, 0.12, h * 0.21)
      at(iron, w * 0.6, 0.052, 0.045, 0.12, h * 0.21)
      for (const sign of [1, -1]) at(iron, w * 0.34, h * 0.37, 0.066, 0.104, -h * 0.22, w * 0.2 * sign)
      at(copper, 0.08, 0.1, 0.1, 0.117, -0.15, w * 0.32)
    } else {
      at(iron, 0.042, h, 0.04, 0.098)
      at(iron, w, 0.044, 0.04, 0.098, 0.07)
    }
  }
  for (let i = 0; i < 4; i++) {
    const a = 0.11 + (i * TAU) / 4
    facade(a, 9.12, 1.82, 0.43, 0.91)
    facade(a + 0.55, 12.36, 1.52, 0.36, 0.78)
    facade(a + 0.96, 7.23, 2, 0.39, 0.8)
  }
  facade(0.18, 6.83, 2.13, 0.96, 2.23, true)
  bulb(0.52, 8.14, 2.86, 7, 3.6)
  box(warm, 0.37, 0.17, 0.27, 0.44, 8.19, 2.33, 0.18)
  box(iron, 0.45, 0.09, 0.36, 0.44, 8.31, 2.33, 0.18)
  const stair = standard(0x757e84, chalk)
  function rail(i, s, h) {
    return vec(0.45 + i * 0.17 + s * 0.65, 5.69 - i * 0.258 + h, 2.56 + i * 0.27 - s * 0.41)
  }
  for (let i = 0; i < 22; i++) {
    box(stair, 1.65, 1.94, 0.41, 0.45 + i * 0.17, 4.72 - i * 0.258, 2.56 + i * 0.27, 0.55)
    if (i % 3 === 0) for (const s of [-1, 1]) rod(iron, rail(i, s, -0.1), rail(i, s, 0.72), 0.044)
  }
  for (const s of [-1, 1]) for (const h of [0.35, 0.72]) rod(iron, rail(0, s, h), rail(21, s, h), 0.035)
  // Balcony, corbels and handrails.
  cyl(white, 1.3, 1.86, 15.12, 0.48)
  cyl(iron, 1.88, 2.1, 15.4, 0.16)
  ring(iron, 2.07, 0.07, 15.48)
  for (let i = 0; i < 24; i++) {
    const a = (i * TAU) / 24,
      s = Math.sin(a),
      c = Math.cos(a)
    cyl(iron, 0.033, 0.033, 15.95, 0.97, s * 2, c * 2, 8)
    if (i % 2 === 0) rod(iron, vec(1.28 * s, 14.57, 1.28 * c), vec(1.95 * s, 15.38, 1.95 * c), 0.065)
  }
  for (const y of [15.57, 15.98, 16.43]) ring(iron, 2, y === 16.43 ? 0.048 : 0.024, y)
  cyl(iron, 1.24, 1.23, 15.8, 0.7)
  ring(paint, 1.22, 0.075, 16.12)
  cyl(glass, 1.14, 1.14, 16.96, 1.62, 0, 0, 12, true)
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12
    cyl(iron, 0.046, 0.046, 16.95, 1.68, 1.14 * Math.sin(a), 1.14 * Math.cos(a), 8)
  }
  ring(copper, 1.14, 0.026, 16.61)
  ring(copper, 1.14, 0.026, 17.36)
  cyl(copper, 0.51, 0.39, 16.31, 0.34)
  cyl(lamp, 0.47, 0.47, flameY, 1.01)
  for (let i = -5; i <= 5; i++) ring(lamp, 0.49 - 0.004 * i * i, 0.047, flameY + i * 0.097)
  bulb(0, 16.95, 0, 42, 6)
  cyl(iron, 1.27, 1.32, 17.81, 0.17)
  cyl(paint, 1.46, 1.39, 17.97, 0.19)
  cyl(paint, 1.4, 0.48, 18.43, 0.77)
  for (let i = 0; i < 16; i++) {
    const a = (i * TAU) / 16,
      s = Math.sin(a),
      c = Math.cos(a)
    rod(paint, vec(1.41 * s, 18.04, 1.41 * c), vec(0.45 * s, 18.85, 0.45 * c), 0.035)
  }
  cyl(iron, 0.5, 0.43, 18.88, 0.16)
  cyl(paint, 0.42, 0.2, 19.09, 0.29)
  cyl(iron, 0.05, 0.027, 19.82, 1.28)
  add(new T.SphereGeometry(0.1, 12, 8), copper, 0, 19.35, 0)
  for (const [mat, geos] of parts) {
    // Exclude reflective stone, metal and windows from bloom even under lightning.
    if (mat !== lamp && !mat.transparent) {
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\n gl_FragColor.a=0.0;',
        )
      }
    }
    const mesh = new T.Mesh(mergeGeometries(geos), mat)
    mesh.castShadow = mesh.receiveShadow = !mat.transparent && !mat.isMeshBasicMaterial
    scene.add(mesh)
    geos.forEach((g) => g.dispose())
  }
}
