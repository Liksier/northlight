const icons = {
  settings:
    'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
  left: 'm14 6-6 6 6 6',
  expand: 'M9 3H4a1 1 0 0 0-1 1v5m12-6h5a1 1 0 0 1 1 1v5M3 15v5a1 1 0 0 0 1 1h5m6 0h5a1 1 0 0 0 1-1v-5',
  shrink: 'M3 9h6V3m12 6h-6V3M3 15h6v6m6 0v-6h6',
  zoom: 'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM16 16l5 5M8 10.5h5m-2.5-2.5v5',
  fog: 'M3 5h11m4 0h3M6 10h15M3 15h4m4 0h9M5 20h12',
  waves: 'M2 6q2.5-3 5 0t5 0 5 0 5 0M2 12q2.5-3 5 0t5 0 5 0 5 0M2 18q2.5-3 5 0t5 0 5 0 5 0',
  rotate: 'M3 10a9 9 0 0 1 15-5l2 2m0-5v5h-5m6 7a9 9 0 0 1-15 5l-2-2m0 5v-5h5',
  rain: 'M6 15a4.5 4.5 0 0 1 .1-9 6 6 0 0 1 11.4 2A3.5 3.5 0 0 1 19 15M9 13l-2 5m7-5-3 8m6-4-1 3',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-8Z',
  reset: 'M3 4v6h6M3.5 10A9 9 0 1 1 5 18',
  mouse: 'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0ZM5 10h14M12 2v8',
  wheel: 'M5 9a7 7 0 1 1 14 0v6a7 7 0 1 1-14 0ZM12 6v4',
}
const get = (id) => document.getElementById(id)
function icon(node, name) {
  node.querySelector('svg')?.remove()
  node.insertAdjacentHTML(
    'afterbegin',
    `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[name]}"/></svg>`,
  )
}
export const settings = {}
export function setRange(id, value) {
  const el = get(id)
  el.value = Math.round(value)
  settings[id] = +el.value / 100
  el.style.setProperty('--value', el.value + '%')
  el.parentElement.querySelector('output').textContent = el.value + '%'
  if (id === 'zoom')
    for (const button of document.querySelectorAll('[data-scale]')) {
      button.setAttribute('aria-pressed', button.dataset.scale === el.value)
    }
}
export function setupUI(reset, reframe) {
  document.querySelectorAll('[data-icon]').forEach((el) => icon(el, el.dataset.icon))
  for (const input of document.querySelectorAll('input')) {
    input.oninput = () =>
      input.type === 'range' ? setRange(input.id, input.value) : (settings[input.id] = input.checked)
    input.oninput()
  }
  document
    .querySelectorAll('[data-scale]')
    .forEach((el) => (el.onclick = () => setRange('zoom', el.dataset.scale)))
  get('reset').onclick = () => {
    setRange('zoom', 20)
    reset()
  }
  const compact = matchMedia('(max-width:850px),(max-height:660px)')
  const panel = get('panel'),
    collapse = get('collapse')
  function fold(on) {
    panel.classList.toggle('compact', on)
    collapse.setAttribute('aria-expanded', !on)
    collapse.setAttribute('aria-label', on ? 'Управление' : 'Свернуть панель')
    icon(collapse, on ? 'settings' : 'left')
    reframe()
  }
  collapse.onclick = () => fold(!panel.classList.contains('compact'))
  compact.onchange = () => fold(compact.matches)
  fold(compact.matches)
  const full = get('fullscreen')
  if (!document.fullscreenEnabled) full.style.display = 'none'
  full.onclick = () =>
    document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
  document.onfullscreenchange = () => {
    icon(full, document.fullscreenElement ? 'shrink' : 'expand')
    full.title = document.fullscreenElement ? 'Выйти из полноэкранного режима' : 'На весь экран'
    full.setAttribute('aria-label', full.title)
  }
  for (let i = 0; i < 72; i++) {
    get('dial').insertAdjacentHTML(
      'beforeend',
      `<path d="M0 -36v${i % 9 === 0 ? 6 : i % 3 === 0 ? 4 : 2}" transform="rotate(${i * 5})" stroke="#e3f3ff" stroke-opacity=".76"/>`,
    )
  }
}
