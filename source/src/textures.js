import * as T from 'three'

let seed = 1988
export function random() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
  return seed / 4294967296
}
const size = 512
function canvasMap(draw, color = false) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const ctx = c.getContext('2d'),
    image = ctx.createImageData(size, size)
  for (let y = 0, i = 0; y < size; y++)
    for (let x = 0; x < size; x++, i += 4) {
      const rgb = draw(x, y)
      image.data[i] = rgb[0]
      image.data[i + 1] = rgb[1]
      image.data[i + 2] = rgb[2]
      image.data[i + 3] = 255
    }
  ctx.putImageData(image, 0, 0)
  const t = new T.CanvasTexture(c)
  t.wrapS = t.wrapT = T.RepeatWrapping
  if (color) t.colorSpace = T.SRGBColorSpace
  return t
}

// Periodic, multi-octave value noise. Store derivatives for small surface normals.
const field = new Float32Array(size * size)
const index = (x, y) => (x & 511) + ((y & 511) << 9)
const smooth = (x) => x * x * (3 - 2 * x)
for (let grid = 4, amp = 0.63; grid <= size; grid *= 2, amp *= 0.56) {
  const values = Float32Array.from({ length: grid * grid }, () => random() - 0.5)
  const sample = (i, j) => values[(i % grid) + (j % grid) * grid]
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x * grid) / size,
        v = (y * grid) / size,
        i = u | 0,
        j = v | 0,
        s = smooth(u - i),
        t = smooth(v - j)
      field[index(x, y)] +=
        amp *
        ((1 - t) * ((1 - s) * sample(i, j) + s * sample(i + 1, j)) +
          t * ((1 - s) * sample(i, j + 1) + s * sample(i + 1, j + 1)))
    }
}
const noise = (x, y) => field[index(x, y)]
export const turbulence = canvasMap((x, y) => [
  128 + 264 * noise(x, y),
  128 + 6000 * (noise(x + 1, y) - noise(x - 1, y)),
  128 + 6000 * (noise(x, y - 1) - noise(x, y + 1)),
])

export function surface(stone) {
  const blocks = Array.from({ length: 128 }, () => random())
  const map = canvasMap((x, y) => {
    const n = noise(x, y),
      f = noise(x * 6, y * 6),
      grain = random() - 0.5
    if (stone) {
      const vein = Math.abs(noise(x * 2, y * 3) + n * 0.45)
      const stratum = Math.abs(Math.sin((y * 0.03927 + n * 4 + f * 0.4) * 2))
      const l =
        97 +
        n * 105 +
        f * 73 +
        noise(x * 25, y * 11) * 52 +
        grain * 38 -
        48 * Math.exp(-vein * 52) -
        32 * Math.exp(-stratum * 11)
      return [l * 0.91, l * 0.97, l]
    }
    const u = (x + 32 * (Math.floor(y / 32) % 2) + 512 + 1.8 * f) % 512,
      v = (y + 512 + f * 1.9) % 512
    const d = Math.min(u % 64, 64 - (u % 64), v % 32, 32 - (v % 32))
    const l =
      204 +
      blocks[(u >> 6) + (v >> 5) * 8] * 29 +
      grain * 22 +
      f * 36 +
      n * 45 -
      Math.abs(noise(x * 5, y)) * 50 -
      (d < 0.8 ? 54 : d < 1.6 ? 15 : 0)
    return [l + 5, l + 1, l - 8]
  }, true)
  map.anisotropy = 4
  map.repeat.set(...(stone ? [1, 1] : [1.5, 1.6]))
  const relief = map.clone()
  relief.colorSpace = T.NoColorSpace
  return {
    map,
    bumpMap: relief,
    bumpScale: stone ? 0.19 : 0.045,
    roughnessMap: relief,
    roughness: stone ? 0.95 : 0.91,
  }
}
