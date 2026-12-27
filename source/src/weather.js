import * as T from 'three'
import { random, turbulence } from './textures.js'
import { flameY } from './island.js'
import * as glsl from './shaders.js'

const up = new T.Vector3(0, 1, 0)
const V = T.Vector3
const uniform = (value) => ({ value })
function oceanGrid(N) {
  const grid = new T.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2)
  const p = grid.attributes.position
  // Keep the mesh dense near the island, then stretch it out to the horizon.
  const stretch = (x) => x * (37 + 24 * x * x + 440 * Math.pow(x, 16))
  for (let i = 0; i < p.count; i++) p.setXYZ(i, stretch(p.getX(i)), 0, stretch(p.getZ(i)))
  return grid
}
function precipitation(scene, uniforms) {
  const max = 14500
  // Add precipitation to RGB without writing to the bloom mask.
  const particleBlend = {
    transparent: true,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.SrcAlphaFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  }
  const rain = new T.BufferGeometry(),
    points = [],
    ends = []
  for (let i = 0; i < max; i++) {
    const x = random(),
      y = random(),
      z = random()
    points.push(x, y, z, x, y, z)
    ends.push(0, 1)
  }
  rain.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  rain.setAttribute('tip', new T.Float32BufferAttribute(ends, 1))
  const streaks = new T.LineSegments(
    rain,
    new T.ShaderMaterial({
      uniforms,
      ...particleBlend,
      vertexShader: `
      attribute float tip;
      uniform float storm,time,wind;
      varying float alpha;
      void main(){
        vec3 span=vec3(51.,36.,51.);
        vec3 velocity=vec3(wind*316.,-time*19.,time*1.4);
        vec3 p=mod(position*span+velocity-cameraPosition,span)-.5*span;
        float d=length(p);
        p+=cameraPosition;
        p+=vec3(.025+.15*storm,-.27,.015)*tip*(.6+.66*position.z);
        alpha=(1.-smoothstep(6.,29.,d))*smoothstep(1.,6.,d)*smoothstep(0.,.4,p.y)*(.3+.7*tip);
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }`,
      fragmentShader: `varying float alpha;
      void main(){gl_FragColor=vec4(.52,.73,1.,alpha*.115);}`,
    }),
  )
  streaks.frustumCulled = false
  scene.add(streaks)
  const drops = new T.BufferGeometry()
  drops.setAttribute(
    'position',
    new T.Float32BufferAttribute(Float32Array.from({ length: 8100 }, random), 3),
  )
  const spray = new T.Points(
    drops,
    new T.ShaderMaterial({
      uniforms,
      ...particleBlend,
      vertexShader: `
      uniform float time,storm,density;
      varying float opacity;
      void main(){
        float a=floor(position.x*19.)*6.283/19.;
        float t=fract(time*.57+position.z*.38+sin(a*12.));
        float energy=.4+.6*pow(.5+.5*sin(time*1.8+a*3.),2.);
        vec3 p=vec3(cos(a)*9.1,0.,sin(a)*6.6);
        p.xz+=(position.xy-.5)*2.7+vec2(1.9,.5)*t;
        p.y=.32+storm*energy*(1.+3.6*position.y)*4.*t*(1.-t);
        vec4 mv=viewMatrix*vec4(p,1.);
        opacity=(1.-t)*energy*storm*.63*exp(-density*density*dot(mv.xyz,mv.xyz));
        gl_PointSize=clamp(110./-mv.z,1.,6.);
        gl_Position=projectionMatrix*mv;
      }`,
      fragmentShader: `varying float opacity;
      void main(){gl_FragColor=vec4(.65,.82,1.,opacity*(1.-smoothstep(.06,.5,length(gl_PointCoord-.5))));}`,
    }),
  )
  spray.frustumCulled = false
  scene.add(spray)
  return (s) => {
    rain.setDrawRange(0, 2 * Math.floor(max * s.weather))
    streaks.visible = s.rain
    drops.setDrawRange(0, Math.floor(2700 * s.weather))
  }
}

function lightning(scene, uniforms) {
  const light = new T.DirectionalLight(0xaccfff, 0)
  const path = new T.BufferGeometry()
  const bolt = new T.LineSegments(
    path,
    new T.LineBasicMaterial({ color: new T.Color(7, 10, 15), fog: false }),
  )
  bolt.frustumCulled = false
  scene.add(bolt, light)
  let countdown = 8,
    age = 10
  function strike(camera) {
    const direction = camera
      .getWorldDirection(new V())
      .setY(0)
      .normalize()
      .applyAxisAngle(up, (random() - 0.5) * 1.42)
    const origin = camera.position.clone().addScaledVector(direction, 92)
    origin.y = 32 + random() * 20
    uniforms.strike.value.copy(origin).normalize()
    light.position.copy(origin)
    const vertices = []
    function fork(start, n, step, branch) {
      let p = start.clone()
      for (let i = 0; i < n; i++) {
        const q = p.clone().add(new V((random() - 0.48) * step * 2, -step, (random() - 0.5) * step * 2))
        vertices.push(...p.toArray(), ...q.toArray())
        if (branch && random() < 0.08) fork(q, 9, 0.55, false)
        p = q
      }
    }
    fork(origin, 46, 0.71, true)
    path.dispose()
    path.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  }
  return (dt, s, camera) => {
    age += dt
    if (s.bolt && (countdown -= dt * s.weather * s.weather) < 0) {
      countdown = 6 + random() * 11
      age = 0
      strike(camera)
    }
    const power = s.bolt
      ? s.weather * (Math.exp(-age * 18) + 0.58 * Math.exp(-Math.abs(age - 0.19) * 33))
      : 0
    uniforms.flash.value = power
    bolt.visible = power > 0.19
    light.intensity = power * 5
  }
}
export function weatherSystem(scene) {
  scene.fog = new T.FogExp2(0x88a9be, 0.01)
  const source = new V(0, flameY, 0)
  const spot = new T.SpotLight(0xffbd68, 3500, 0, 0.213, 0.82, 2)
  spot.position.copy(source)
  scene.add(spot, spot.target)
  const uniforms = {
    time: uniform(0),
    waveTime: uniform(0),
    wind: uniform(0),
    storm: uniform(0.75),
    mist: uniform(0.35),
    haze: uniform(scene.fog.color),
    density: uniform(0),
    flash: uniform(0),
    strike: uniform(new V(0, 1, 0)),
    field: uniform(turbulence),
    lantern: uniform(source),
    beamDir: uniform(new V()),
    spotColor: uniform(spot.color.clone().multiplyScalar(spot.intensity)),
    spotCone: uniform(new T.Vector2(Math.cos(spot.angle), Math.cos(spot.angle * (1 - spot.penumbra)))),
  }
  const sky = new T.Mesh(
    new T.SphereGeometry(1, 40, 24),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: glsl.skyVert,
      fragmentShader: glsl.skyFrag,
      side: T.BackSide,
      depthWrite: false,
    }),
  )
  sky.frustumCulled = false
  sky.renderOrder = 2
  let segments = window.innerWidth < 750 ? 238 : 360
  const ocean = new T.Mesh(
    oceanGrid(segments),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: glsl.seaVert,
      fragmentShader: glsl.seaFrag,
      side: T.DoubleSide,
    }),
  )
  const beam = new T.Mesh(
    new T.CylinderGeometry(10, 0.39, 86, 64, 1, true).translate(0, 43, 0),
    new T.ShaderMaterial({
      uniforms,
      vertexShader: glsl.beamVert,
      fragmentShader: glsl.beamFrag,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.BackSide,
    }),
  )
  beam.position.copy(source)
  const aura = new T.Mesh(
    new T.PlaneGeometry(7.5, 7.5),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 v;
      void main(){v=uv-.5;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);
        p.xy+=position.xy;p.z+=1.23;gl_Position=projectionMatrix*p;}`,
      fragmentShader: `varying vec2 v;
      void main(){float r=length(v)*2.; gl_FragColor=vec4(vec3(1.,.43,.06)*(.84*exp(-r*6.)+.081*exp(-r*3.))*(1.-smoothstep(.7,1.,r)),1.);}`,
    }),
  )
  aura.position.copy(source)
  scene.add(sky, ocean, beam, aura)
  const rain = precipitation(scene, uniforms)
  const flash = lightning(scene, uniforms)
  let angle = -0.14
  function update(dt, s, camera) {
    uniforms.time.value += dt
    uniforms.wind.value += dt * (0.002 + 0.034 * s.weather)
    uniforms.waveTime.value += dt * (0.32 + 0.8 * s.weather)
    uniforms.storm.value = s.weather
    uniforms.mist.value = s.fog
    scene.fog.density = uniforms.density.value = 0.002 + 0.032 * s.fog ** 2.05
    scene.fog.color.setRGB(0.144, 0.243, 0.349).multiplyScalar(1.42 - 1.03 * s.weather + 0.23 * s.fog)
    if (s.beam) angle += dt * 0.194
    const dir = uniforms.beamDir.value.set(Math.cos(angle), -0.246, Math.sin(angle)).normalize()
    beam.quaternion.setFromUnitVectors(up, dir)
    spot.target.position.copy(source).addScaledVector(dir, 64)
    rain(s)
    flash(dt, s, camera)
  }
  update.reduceDetail = () => {
    if (segments <= 196) return
    segments = 196
    ocean.geometry.dispose()
    ocean.geometry = oceanGrid(segments)
  }
  return update
}
