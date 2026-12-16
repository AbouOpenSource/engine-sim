import { useEffect, useRef } from 'react'

export function RotorMosaic({ words }: { words: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const node = canvas.current
    const ctx = node?.getContext('2d')
    if (!node || !ctx) return

    const letters = words.toUpperCase().replaceAll(' ', '·')
    const cells: { x: number; y: number; char: string; dx: number; dy: number; color: string }[] = []
    // A ring and twelve curved blades, typeset with the active engine's components.
    for (let y = -108; y <= 108; y += 9) {
      for (let x = -110; x <= 110; x += 5) {
        const r = Math.hypot(x, y)
        const blade = Math.sin(12 * Math.atan2(y, x) + r * .065)
        if (r > 110 || (r > 18 && r < 99 && (r > 88 || blade < -.1))) continue
        cells.push({ x, y, char: letters[cells.length % letters.length], dx: 0, dy: 0,
          color: r < 19 || r > 98 ? '#526d35' : '#171b1b' })
      }
    }
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    ctx.setTransform(2, 0, 0, 2, 240, 240)
    ctx.font = 'bold 9px monospace'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    const draw = () => {
      frame = 0
      ctx.clearRect(-120, -120, 240, 240)
      let moving = false
      for (const cell of cells) {
        const displaced = Math.abs(cell.dx) + Math.abs(cell.dy) > .1
        ctx.fillStyle = displaced ? '#728b50' : cell.color
        ctx.fillText(cell.char, cell.x + cell.dx, cell.y + cell.dy)
        cell.dx *= .89
        cell.dy *= .89
        moving ||= displaced
      }
      if (moving) frame = requestAnimationFrame(draw)
    }

    function scatter(event: PointerEvent) {
      if (motion.matches) return
      const box = (event.currentTarget as HTMLCanvasElement).getBoundingClientRect()
      for (const cell of cells) {
        const x = cell.x + 120 - (event.clientX - box.left) * 240 / box.width
        const y = cell.y + 120 - (event.clientY - box.top) * 240 / box.height
        const distance = Math.hypot(x, y)
        if (distance >= 50) continue
        const force = 30 * (1 - distance / 50) ** 2 / Math.max(distance, 1)
        cell.dx = (x - .4 * y) * force
        cell.dy = (y + .4 * x) * force
      }
      if (!frame) frame = requestAnimationFrame(draw)
    }

    draw()
    node.addEventListener('pointermove', scatter)
    node.addEventListener('pointerdown', scatter)
    return () => {
      cancelAnimationFrame(frame)
      node.removeEventListener('pointermove', scatter)
      node.removeEventListener('pointerdown', scatter)
    }
  }, [words])

  return <canvas ref={canvas} className="rotor" width="480" height="480" aria-hidden="true" />
}
