// Small animations that need code rather than just CSS. They do nothing for
// people whose device is set to reduce motion.

import { el } from './dom.ts'

export function reducedMotion(): boolean {
  return matchMedia('(prefers-reduced-motion: reduce)').matches
}

// Makes the numbers marked "count-up" run up from zero to their value.
export function countUp(container: HTMLElement): void {
  if (reducedMotion()) return
  for (const node of container.querySelectorAll<HTMLElement>('.count-up')) {
    const target = Number(node.textContent?.replace(/\D/g, '')) // whole numbers, maybe written "12,450"
    let start: number | null = null
    const step = (now: number): void => {
      start ??= now
      const progress = Math.min((now - start) / 900, 1)
      node.textContent = (progress < 1 ? Math.round(target * (1 - (1 - progress) ** 3)) : target).toLocaleString()
      if (progress < 1) requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }
}

const CONFETTI_COLOURS = ['#22d3ee', '#fbc02d', '#ff9f43', '#b79cff', '#4ade80']

// A short burst of confetti over the page, for a new personal best.
export function confetti(): void {
  if (reducedMotion()) return
  const layer = el('div', 'confetti')
  layer.setAttribute('aria-hidden', 'true')
  document.body.append(layer)

  const falls = Array.from({ length: 70 }, (_, i) => {
    const piece = el('span')
    piece.style.background = CONFETTI_COLOURS[i % CONFETTI_COLOURS.length]
    layer.append(piece)
    const angle = Math.random() * Math.PI * 2
    const across = Math.cos(angle) * (60 + Math.random() * 160)
    const up = -80 - Math.random() * 180
    const spin = Math.random() * 900 - 450
    return piece.animate(
      [
        { transform: 'translate(0, 0) rotate(0)', opacity: 1, easing: 'cubic-bezier(0.1, 0.7, 0.4, 1)' },
        { transform: `translate(${across}px, ${up}px) rotate(${spin / 2}deg)`, opacity: 1, offset: 0.3, easing: 'ease-in' },
        { transform: `translate(${across * 1.4}px, ${window.innerHeight * 0.75}px) rotate(${spin}deg)`, opacity: 0 },
      ],
      { duration: 1800 + Math.random() * 900, fill: 'forwards' },
    ).finished
  })
  void Promise.allSettled(falls).then(() => layer.remove())
}
