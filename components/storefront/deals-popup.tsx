"use client"

import Image from "next/image"
import { useEffect, useRef, useState } from "react"
import { createPortal } from "react-dom"
import { X } from "lucide-react"

interface DealsPopupProps {
  open: boolean
  percent: number
  title: string
  subtitle: string
  buttonLabel: string
  onClose: () => void
  onShopNow: () => void
}

type ConfettiShape = "rect" | "streamer" | "star4" | "star5" | "tri" | "dot"
type ConfettiLayer = "back" | "front"

interface ConfettiParticle {
  x: number
  y: number
  vx: number
  vy: number
  size: number
  color: string
  shape: ConfettiShape
  rot: number
  vRot: number
  tilt: number
  vTilt: number
  g: number
  drag: number
  phase: number
  wobble: number
  life: number
  maxLife: number
  layer: ConfettiLayer
}

const CONFETTI_PALETTE = [
  "#43d182",
  "#fbbf24",
  "#fb7185",
  "#38bdf8",
  "#a78bfa",
  "#ffffff",
] as const

const CONFETTI_SHAPES: readonly ConfettiShape[] = [
  "rect",
  "streamer",
  "star4",
  "star5",
  "tri",
  "dot",
]

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]
}

function drawStar(
  ctx: CanvasRenderingContext2D,
  pts: number,
  r1: number,
  r2: number
) {
  ctx.beginPath()
  for (let i = 0; i < pts * 2; i++) {
    const r = i % 2 === 0 ? r1 : r2
    const a = (i * Math.PI) / pts - Math.PI / 2
    if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r)
    else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r)
  }
  ctx.closePath()
  ctx.fill()
}

/**
 * Entry discount popup — shows on every home visit with Dual-Layer Halo Burst
 * party confetti (back canvas behind card + front canvas over card).
 */
export function DealsPopup({
  open,
  percent,
  title,
  subtitle,
  buttonLabel,
  onClose,
  onShopNow,
}: DealsPopupProps) {
  const [entered, setEntered] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [imageReady, setImageReady] = useState(false)
  const stageRef = useRef<HTMLDivElement>(null)
  const cardRef = useRef<HTMLDivElement>(null)
  const backCanvasRef = useRef<HTMLCanvasElement>(null)
  const frontCanvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  // Preload & decode the mascot image before showing the card + confetti
  // so the mascot and popup card appear together on the exact same frame.
  useEffect(() => {
    if (!open || !mounted) {
      setImageReady(false)
      return
    }
    let cancelled = false
    const finish = () => {
      if (!cancelled) setImageReady(true)
    }
    const img = new window.Image()
    img.src = "/images/discount/discount-white.png"
    if (img.complete && img.naturalWidth > 0) {
      finish()
    } else {
      img.onload = finish
      img.onerror = finish
      if (typeof img.decode === "function") {
        img.decode().then(finish).catch(() => {})
      }
    }
    const fallbackTimer = window.setTimeout(finish, 1200)
    return () => {
      cancelled = true
      window.clearTimeout(fallbackTimer)
    }
  }, [open, mounted])

  const isVisible = open && mounted && imageReady

  useEffect(() => {
    if (!isVisible) {
      setEntered(false)
      return
    }
    const raf = requestAnimationFrame(() => setEntered(true))
    return () => cancelAnimationFrame(raf)
  }, [isVisible])

  // Escape closes the popup — keyboard users had no way out.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose()
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [open, onClose])

  // Dual-Layer Halo Burst confetti (Option 1) — ref-driven, zero React setState in rAF.
  useEffect(() => {
    if (!isVisible) return
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return
    }

    const stage = stageRef.current
    const backCanvas = backCanvasRef.current
    const frontCanvas = frontCanvasRef.current
    if (!stage || !backCanvas || !frontCanvas) return

    const backCtx = backCanvas.getContext("2d")
    const frontCtx = frontCanvas.getContext("2d")
    if (!backCtx || !frontCtx) return

    let particles: ConfettiParticle[] = []
    let rafId: number | null = null
    let lastTime = 0
    let w = stage.clientWidth || window.innerWidth
    let h = stage.clientHeight || window.innerHeight
    const timers: number[] = []

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      w = stage.clientWidth || window.innerWidth
      h = stage.clientHeight || window.innerHeight
      for (const c of [backCanvas, frontCanvas]) {
        c.width = w * dpr
        c.height = h * dpr
        c.style.width = `${w}px`
        c.style.height = `${h}px`
        const ctx = c.getContext("2d")
        ctx?.setTransform(dpr, 0, 0, dpr, 0, 0)
      }
    }

    const makeP = (
      o: Partial<ConfettiParticle> & {
        x: number
        y: number
        vx: number
        vy: number
      }
    ): ConfettiParticle => ({
      x: o.x,
      y: o.y,
      vx: o.vx,
      vy: o.vy,
      size: o.size ?? 4 + Math.random() * 5.5,
      color: pick(CONFETTI_PALETTE),
      shape: pick(CONFETTI_SHAPES),
      rot: Math.random() * 6.28,
      vRot: (Math.random() - 0.5) * 10,
      tilt: Math.random() * 6.28,
      vTilt: (Math.random() - 0.5) * 12,
      g: o.g ?? 300,
      drag: o.drag ?? 0.98,
      phase: Math.random() * 6.28,
      wobble: o.wobble ?? 18,
      life: 0,
      maxLife: o.maxLife ?? 2.0 + Math.random() * 1.1,
      layer: o.layer ?? "front",
    })

    const getCardBox = () => {
      const card = cardRef.current
      if (card && card.offsetWidth > 0 && card.offsetHeight > 0) {
        const left = card.offsetLeft
        const top = card.offsetTop
        const width = card.offsetWidth
        const height = card.offsetHeight
        return {
          left,
          top,
          right: left + width,
          bottom: top + height,
          width,
          height,
          cx: left + width / 2,
          cy: top + height / 2,
        }
      }
      const cw = Math.min(448, w - 32)
      const ch = Math.min(420, h - 32)
      const left = (w - cw) / 2
      const top = (h - ch) / 2
      return {
        left,
        top,
        right: left + cw,
        bottom: top + ch,
        width: cw,
        height: ch,
        cx: w / 2,
        cy: h / 2,
      }
    }

    const burst360Behind = (n = 52, scale = 1.05) => {
      const box = getCardBox()
      const boost = Math.max(scale, Math.min(1.45, box.width / 320))
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.2
        const sp = (180 + Math.random() * 210) * boost
        particles.push(
          makeP({
            x: box.cx,
            y: box.cy,
            vx: Math.cos(a) * sp,
            vy: Math.sin(a) * sp - 35,
            g: 220,
            drag: 0.965,
            layer: "back",
          })
        )
      }
    }

    const frontShower = (n = 36) => {
      const box = getCardBox()
      const span = box.width + 80
      const startX = box.left - 40
      for (let i = 0; i < n; i++) {
        particles.push(
          makeP({
            x: startX + Math.random() * span,
            y: box.top - 16 - Math.random() * 48,
            vx: (Math.random() - 0.5) * 110,
            vy: 60 + Math.random() * 130,
            g: 260,
            wobble: 28,
            layer: "front",
          })
        )
      }
    }

    const sideCannons = (n = 24) => {
      const box = getCardBox()
      const sources = [
        // Left side of card: bursts up-left and up-across the card
        { x: box.left + 8, y: box.bottom - 24, a: -Math.PI * 0.62, spread: 0.65 },
        { x: box.left + 8, y: box.cy + 20, a: -Math.PI / 3.4, spread: 0.55 },
        // Right side of card: bursts up-right and up-across the card
        { x: box.right - 8, y: box.bottom - 24, a: -Math.PI * 0.38, spread: 0.65 },
        { x: box.right - 8, y: box.cy + 20, a: -Math.PI + Math.PI / 3.4, spread: 0.55 },
      ]
      const perSource = Math.max(8, Math.ceil(n / 2))
      for (const s of sources) {
        for (let i = 0; i < perSource; i++) {
          const a = s.a + (Math.random() - 0.5) * s.spread
          const sp = 210 + Math.random() * 185
          particles.push(
            makeP({
              x: s.x,
              y: s.y,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              g: 320,
              drag: 0.972,
              layer: i % 3 === 0 ? "back" : "front",
            })
          )
        }
      }
    }

    const step = (ts: number) => {
      const dt = Math.min((ts - lastTime) / 1000, 0.05)
      lastTime = ts
      backCtx.clearRect(0, 0, w, h)
      frontCtx.clearRect(0, 0, w, h)

      particles = particles.filter((p) => {
        p.life += dt
        if (p.life >= p.maxLife) return false
        const df = Math.pow(p.drag, dt * 60)
        p.vx *= df
        p.vy = p.vy * df + p.g * dt
        p.x += (p.vx + Math.sin(p.life * 6 + p.phase) * p.wobble) * dt
        p.y += p.vy * dt
        p.rot += p.vRot * dt
        p.tilt += p.vTilt * dt

        const ctx = p.layer === "back" ? backCtx : frontCtx
        const prog = p.life / p.maxLife
        ctx.save()
        ctx.globalAlpha = prog > 0.7 ? Math.max(0, 1 - (prog - 0.7) / 0.3) : 1
        ctx.translate(p.x, p.y)
        ctx.rotate(p.rot)
        ctx.fillStyle = p.color
        ctx.strokeStyle = p.color
        const s = p.size
        const f = Math.cos(p.tilt)

        if (p.shape === "rect") {
          ctx.scale(1, Math.max(0.25, Math.abs(f)))
          ctx.fillRect(-s * 0.75, -s * 0.45, s * 1.5, s * 0.9)
        } else if (p.shape === "streamer") {
          ctx.lineWidth = 2.2
          ctx.beginPath()
          ctx.moveTo(-s * 1.4, 0)
          ctx.quadraticCurveTo(-s * 0.5, -s * 0.75 * f, 0, 0)
          ctx.quadraticCurveTo(s * 0.5, s * 0.75 * f, s * 1.4, 0)
          ctx.stroke()
        } else if (p.shape === "star4") {
          drawStar(ctx, 4, s * 1.1, s * 0.38)
        } else if (p.shape === "star5") {
          drawStar(ctx, 5, s * 1.05, s * 0.46)
        } else if (p.shape === "tri") {
          ctx.beginPath()
          ctx.moveTo(0, -s)
          ctx.lineTo(s * 0.85, s * 0.75)
          ctx.lineTo(-s * 0.85, s * 0.75)
          ctx.closePath()
          ctx.fill()
        } else {
          ctx.beginPath()
          ctx.arc(0, 0, s * 0.52, 0, Math.PI * 2)
          ctx.fill()
        }
        ctx.restore()
        return true
      })

      rafId = particles.length ? requestAnimationFrame(step) : null
    }

    const startLoop = () => {
      if (!rafId) {
        lastTime = performance.now()
        rafId = requestAnimationFrame(step)
      }
    }

    resize()
    burst360Behind(96, 1.15)
    startLoop()
    timers.push(
      window.setTimeout(() => {
        sideCannons(44)
        startLoop()
      }, 90)
    )
    timers.push(
      window.setTimeout(() => {
        frontShower(72)
        startLoop()
      }, 140)
    )
    timers.push(
      window.setTimeout(() => {
        burst360Behind(54, 0.95)
        frontShower(48)
        startLoop()
      }, 260)
    )
    timers.push(
      window.setTimeout(() => {
        sideCannons(28)
        startLoop()
      }, 360)
    )

    window.addEventListener("resize", resize)

    return () => {
      window.removeEventListener("resize", resize)
      for (const id of timers) window.clearTimeout(id)
      if (rafId !== null) cancelAnimationFrame(rafId)
      backCtx.clearRect(0, 0, w, h)
      frontCtx.clearRect(0, 0, w, h)
    }
  }, [isVisible])

  if (!isVisible) return null

  return createPortal(
    <div
      ref={stageRef}
      className="fixed inset-0 z-[180] flex items-center justify-center bg-black/55 backdrop-blur-sm p-4 overflow-hidden animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={`${title} ${percent} percent off`}
      onClick={onClose}
    >
      {/* Back confetti layer (z-0, behind discount card) */}
      <canvas
        ref={backCanvasRef}
        className="pointer-events-none absolute inset-0 z-0"
        aria-hidden="true"
      />

      <div
        ref={cardRef}
        className={`overflow-hidden relative z-10 w-full max-w-[min(28rem,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] rounded-2xl bg-white text-sky-400 flex flex-col justify-end items-center gap-1.5 py-4 px-4 shadow-2xl transition-all duration-500 ${
          entered ? "opacity-100 scale-100" : "opacity-0 scale-90"
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Watermark bag */}
        <svg
          className="absolute opacity-30 -rotate-12 -bottom-16 -right-16 w-56 h-56 stroke-current pointer-events-none"
          height="100"
          preserveAspectRatio="xMidYMid meet"
          viewBox="0 0 100 100"
          width="100"
          aria-hidden
        >
          <path
            d="M65.8,46.1V30.3a15.8,15.8,0,1,0-31.6,0V46.1M22.4,38.2H77.6l4,47.3H18.4Z"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="8"
          />
        </svg>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close discount popup"
          className="absolute top-2.5 right-2.5 z-20 p-1 text-sky-500 hover:text-sky-700 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex flex-col items-center">
          <p className="text-xl sm:text-2xl font-extrabold text-sky-500">{title}</p>
          <p className="relative text-[13px] sm:text-sm inline-block text-sky-400 after:absolute after:content-[''] after:ml-2 after:top-1/2 after:bg-sky-200 after:w-12 after:h-0.5 before:absolute before:content-[''] before:-ml-14 before:top-1/2 before:bg-sky-200 before:w-12 before:h-0.5">
            {subtitle}
          </p>
        </div>
        <span className="font-extrabold text-5xl sm:text-7xl leading-none -skew-x-12 -skew-y-12 -mt-0.5 mb-0.5 text-sky-400">
          {percent}%
        </span>
        <div className="w-full max-w-[440px] rounded-xl bg-white overflow-hidden -my-1 flex items-center justify-center">
          <Image
            src="/images/discount/discount-white.png"
            alt="Discount mascot"
            width={480}
            height={270}
            priority
            unoptimized
            className="h-[160px] w-full object-contain object-center bg-white sm:h-[210px]"
          />
        </div>
        <button
          type="button"
          onClick={onShopNow}
          className="z-10 px-6 py-2.5 bg-sky-400 text-gray-50 hover:bg-sky-300 active:scale-95 transition-all cursor-pointer font-bold text-[15px] rounded-lg"
        >
          {buttonLabel}
        </button>
        <p className="text-[13px] mb-0.5 font-bold tracking-widest text-sky-400">BIG SAVINGS</p>
      </div>

      {/* Front confetti layer (z-20, over discount card) */}
      <canvas
        ref={frontCanvasRef}
        className="pointer-events-none absolute inset-0 z-20"
        aria-hidden="true"
      />
    </div>,
    document.body
  )
}
