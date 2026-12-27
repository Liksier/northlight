import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { buildIsland, flameY } from './island.js'
import { weatherSystem } from './weather.js'
import { setupUI, settings, setRange } from './ui.js'

const canvas = document.querySelector('#scene')
const renderer = new T.WebGLRenderer({ canvas, powerPreference: 'high-performance' })
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 0.99
renderer.shadowMap.enabled = true
renderer.shadowMap.type = T.PCFSoftShadowMap
renderer.shadowMap.autoUpdate = false
const scene = new T.Scene()
const camera = new T.PerspectiveCamera(43, 1, 0.12, 780)
const skyLight = new T.HemisphereLight(0xc4deff, 0x475363, 1.22)
const key = new T.DirectionalLight(0xffecd5, 2.12)
key.position.set(-15, 22, 11)
key.castShadow = true
key.shadow.mapSize.set(1024, 1024)
Object.assign(key.shadow.camera, { left: -16, right: 16, top: 21, bottom: -10, near: 1, far: 59 })
key.shadow.normalBias = 0.025
key.shadow.bias = -0.00025
const rim = new T.DirectionalLight(0x9dcfff, 2.3)
rim.position.set(5, 11, -12)
scene.add(skyLight, key, rim)
buildIsland(scene)
renderer.shadowMap.needsUpdate = true
const animateWeather = weatherSystem(scene)

// The offscreen alpha channel carries a bloom mask. This avoids a second scene pass.
const composer = new EffectComposer(renderer)
const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.36, 0.39, 0.62)
bloom.materialHighPassFilter.fragmentShader = bloom.materialHighPassFilter.fragmentShader.replace(
  'luminance( texel.xyz )',
  'luminance( texel.xyz ) * clamp(texel.a, 0.0, 1.0)',
)
composer.addPass(new RenderPass(scene, camera))
composer.addPass(bloom)
composer.addPass(new OutputPass())

const controls = new OrbitControls(camera, canvas)
controls.enablePan = false
controls.enableDamping = true
controls.dampingFactor = 0.082
controls.enableZoom = false
controls.minPolarAngle = 0.43
controls.touches.TWO = T.TOUCH.DOLLY_ROTATE
let wheelRemainder = 0
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault()
    wheelRemainder += T.MathUtils.clamp(e.deltaY * (e.deltaMode ? 1.4 : 0.045), -8, 8)
    const step = Math.trunc(wheelRemainder)
    wheelRemainder -= step
    if (step) setRange('zoom', settings.zoom * 100 - step)
  },
  { passive: false },
)
let pinch = 0
function gap(e) {
  const [a, b] = e.touches
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}
canvas.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length === 2) pinch = gap(e)
  },
  { passive: true },
)
canvas.addEventListener(
  'touchmove',
  (e) => {
    if (e.touches.length !== 2) return
    const d = gap(e)
    if (Math.abs(d - pinch) > 1.5) {
      setRange('zoom', settings.zoom * 100 + (d - pinch) * 0.22)
      pinch = d
    }
  },
  { passive: true },
)

let zoom = 0.2,
  offset = 0,
  shift = 0,
  time = 0
const delta = new T.Vector3()
function distance() {
  return 52 * Math.pow(0.181, zoom) * Math.max(1, Math.min(1.27, 0.77 / camera.aspect))
}
function targetY() {
  return 7.75 + (flameY - 7.75) * T.MathUtils.smoothstep(zoom, 0.08, 0.87)
}
function reset() {
  zoom = 0.2
  controls.enableDamping = false
  controls.update()
  controls.enableDamping = true
  controls.target.set(0, targetY(), 0)
  camera.position.set(0.37, -0.023, 1).setLength(distance()).add(controls.target)
  controls.update()
}
function reframe() {
  const panel = document.getElementById('panel')
  shift =
    panel.classList.contains('compact') || innerWidth < 750
      ? 0
      : Math.min(innerWidth * 0.15, panel.getBoundingClientRect().right * 0.47)
}
let ratio = 1
function resize() {
  const w = innerWidth,
    h = innerHeight
  camera.aspect = w / h
  camera.updateProjectionMatrix()
  renderer.setPixelRatio(ratio)
  renderer.setSize(w, h, false)
  composer.setPixelRatio(ratio)
  composer.setSize(w, h)
  bloom.setSize(Math.round(w * ratio * 0.64), Math.round(h * ratio * 0.64))
  reframe()
}
const maxRatio = () =>
  Math.min(devicePixelRatio, 2, Math.max(1, Math.sqrt(2400000 / (innerWidth * innerHeight))))
addEventListener('resize', () => {
  ratio = maxRatio()
  resize()
})
setupUI(reset, reframe)
ratio = maxRatio()
resize()
offset = shift
reset()
const dial = document.getElementById('dial')
const fps = document.querySelector('#fps span')
let prev = performance.now(),
  sample = prev,
  frames = 0,
  slow = 0
function frame(now) {
  const dt = Math.min(0.085, Math.max(0, (now - prev) * 0.001))
  time += dt
  prev = now
  zoom = T.MathUtils.damp(zoom, settings.zoom, 5.4, dt)
  offset = T.MathUtils.damp(offset, shift, 7, dt)
  camera.setViewOffset(innerWidth, innerHeight, -offset, 0, innerWidth, innerHeight)
  const d = distance(),
    y = targetY()
  delta.subVectors(camera.position, controls.target).setLength(d)
  controls.target.y = y + 0.064 * Math.sin(time * 0.84)
  camera.position.copy(controls.target).add(delta)
  controls.maxPolarAngle = Math.min(1.97, Math.acos(Math.max(-1, (3.15 - controls.target.y) / d)))
  controls.update(dt)
  camera.rotateZ(Math.sin(time * 0.68) * 0.0026)
  dial.setAttribute('transform', `rotate(${-T.MathUtils.radToDeg(controls.getAzimuthalAngle())})`)
  animateWeather(dt, settings, camera)
  key.intensity = 3.05 - 2.12 * settings.weather
  skyLight.intensity = 1.82 - 0.98 * settings.weather
  composer.render()
  frames++
  if (now - sample > 1100) {
    const measured = (1000 * frames) / (now - sample)
    fps.textContent = (measured < 1 ? measured.toFixed(1) : Math.round(measured)) + ' FPS'
    // Reduce shading load on high-DPI displays when sustained frame times rise.
    slow = measured < 49 ? slow + 1 : 0
    if (slow >= 2 && measured < 36) animateWeather.reduceDetail()
    if (slow >= 2 && ratio > 0.8) {
      ratio = Math.max(0.8, ratio * 0.86)
      resize()
      slow = 0
    }
    frames = 0
    sample = now
  }
}
renderer.setAnimationLoop(frame)
