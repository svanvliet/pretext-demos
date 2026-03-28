/**
 * UI Control helpers — factory functions for demo control panels.
 */

export type SliderControl = {
  element: HTMLElement
  getValue(): number
  setValue(v: number): void
  setRange(min: number, max: number): void
}

export function createSlider(options: {
  label: string
  min: number
  max: number
  value: number
  step?: number
  unit?: string
  onChange: (value: number) => void
}): SliderControl {
  const { label, min, max, value, step = 1, unit = 'px', onChange } = options

  const container = document.createElement('label')
  container.innerHTML = `
    <span>${label}</span>
    <input type="range" min="${min}" max="${max}" value="${value}" step="${step}">
    <span class="val">${value}${unit}</span>
  `

  const input = container.querySelector('input')! as HTMLInputElement
  const valSpan = container.querySelector('.val')! as HTMLSpanElement

  input.addEventListener('input', () => {
    const v = Number(input.value)
    valSpan.textContent = `${v}${unit}`
    onChange(v)
  })

  return {
    element: container,
    getValue: () => Number(input.value),
    setValue(v: number) {
      input.value = String(v)
      valSpan.textContent = `${v}${unit}`
    },
    setRange(newMin: number, newMax: number) {
      input.min = String(newMin)
      input.max = String(newMax)
    },
  }
}

export type ToggleControl = {
  element: HTMLElement
  getValue(): boolean
  setValue(v: boolean): void
}

export function createToggle(options: {
  labelA: string
  labelB: string
  onChange: (active: boolean) => void
}): ToggleControl {
  const { labelA, labelB, onChange } = options
  let active = false

  const btnA = document.createElement('button')
  btnA.textContent = labelA
  btnA.className = 'active'

  const btnB = document.createElement('button')
  btnB.textContent = labelB

  const container = document.createElement('span')
  container.style.display = 'inline-flex'
  container.style.gap = '4px'
  container.appendChild(btnA)
  container.appendChild(btnB)

  function update(): void {
    btnA.className = active ? '' : 'active'
    btnB.className = active ? 'active' : ''
    onChange(active)
  }

  btnA.addEventListener('click', () => { active = false; update() })
  btnB.addEventListener('click', () => { active = true; update() })

  return {
    element: container,
    getValue: () => active,
    setValue(v: boolean) { active = v; update() },
  }
}

export function createButton(label: string, onClick: () => void): HTMLElement {
  const btn = document.createElement('button')
  btn.textContent = label
  btn.addEventListener('click', onClick)
  return btn
}

export function createSelect(options: {
  label: string
  choices: string[]
  value?: string
  onChange: (value: string) => void
}): { element: HTMLElement; getValue(): string; setValue(v: string): void } {
  const { label, choices, onChange } = options

  const container = document.createElement('label')
  const span = document.createElement('span')
  span.textContent = label
  container.appendChild(span)

  const select = document.createElement('select')
  for (const choice of choices) {
    const opt = document.createElement('option')
    opt.value = choice
    opt.textContent = choice
    select.appendChild(opt)
  }
  if (options.value) select.value = options.value
  container.appendChild(select)

  select.addEventListener('change', () => onChange(select.value))

  return {
    element: container,
    getValue: () => select.value,
    setValue(v: string) { select.value = v },
  }
}

export function createSeparator(): HTMLElement {
  const sep = document.createElement('span')
  sep.className = 'sep'
  return sep
}

export function createToolbar(...controls: HTMLElement[]): HTMLElement {
  const bar = document.createElement('div')
  bar.className = 'toolbar'
  for (const c of controls) bar.appendChild(c)
  return bar
}
