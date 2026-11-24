"use client"

import { useEffect, useRef } from "react"
import * as THREE from "three"
import { cn } from "@/lib/utils"

/**
 * ShaderAnimation — concentric light-ring shader (based on the provided
 * component) recoloured with the Trackademia palette from the design brief.
 *
 * - `variant="dark"`  → additive cobalt/electric glow on obsidian navy (#040711)
 * - `variant="light"` → sapphire ink rings on ice-white (#F4F8FF)
 *
 * Extras over the original: framerate-independent time, capped DPR,
 * pauses when off-screen / tab hidden, and honours prefers-reduced-motion.
 */
type Palette = {
  bg: string
  a: string
  b: string
  c: string
}

const PALETTES: Record<"dark" | "light", Palette> = {
  dark: { bg: "#040711", a: "#1D4ED8", b: "#3B82F6", c: "#38BDF8" },
  light: { bg: "#F4F8FF", a: "#2563EB", b: "#3B82F6", c: "#93C5FD" },
}

/** Hex → Color without sRGB→linear conversion (shader outputs raw values). */
const lin = (hex: string) => new THREE.Color().setStyle(hex, THREE.LinearSRGBColorSpace)

export interface ShaderAnimationProps {
  className?: string
  variant?: "dark" | "light"
  /** Time multiplier — 1 matches the original demo speed. */
  speed?: number
}

export function ShaderAnimation({
  className,
  variant = "dark",
  speed = 1,
}: ShaderAnimationProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const uniformsRef = useRef<{
    time: { value: number }
    resolution: { value: THREE.Vector2 }
    uBg: { value: THREE.Color }
    uA: { value: THREE.Color }
    uB: { value: THREE.Color }
    uC: { value: THREE.Color }
    uMode: { value: number }
  } | null>(null)
  const renderNowRef = useRef<(() => void) | null>(null)
  const speedRef = useRef(speed)
  useEffect(() => {
    speedRef.current = speed
  }, [speed])

  useEffect(() => {
    if (!containerRef.current) return
    const container = containerRef.current

    const vertexShader = /* glsl */ `
      void main() {
        gl_Position = vec4( position, 1.0 );
      }
    `

    const fragmentShader = /* glsl */ `
      #define TWO_PI 6.2831853072
      #define PI 3.14159265359
      precision highp float;
      uniform vec2 resolution;
      uniform float time;
      uniform vec3 uBg;
      uniform vec3 uA;
      uniform vec3 uB;
      uniform vec3 uC;
      uniform float uMode; // 0 = dark (additive), 1 = light (ink)

      void main(void) {
        vec2 uv = (gl_FragCoord.xy * 2.0 - resolution.xy) / min(resolution.x, resolution.y);
        float t = time * 0.05;
        float lineWidth = 0.002;
        vec3 c = vec3(0.0);
        for (int j = 0; j < 3; j++) {
          for (int i = 0; i < 5; i++) {
            c[j] += lineWidth * float(i * i) /
              abs(fract(t - 0.01 * float(j) + float(i) * 0.01) * 5.0 - length(uv) + mod(uv.x + uv.y, 0.2));
          }
        }

        vec3 col;
        if (uMode < 0.5) {
          vec3 glow = uA * c.r + uB * c.g + uC * c.b;
          col = uBg + (1.0 - exp(-glow * 1.6));
        } else {
          col = uBg;
          col = mix(col, uC, clamp(c.b * 0.9, 0.0, 0.72));
          col = mix(col, uB, clamp(c.g * 0.8, 0.0, 0.62));
          col = mix(col, uA, clamp(c.r * 0.7, 0.0, 0.58));
        }
        gl_FragColor = vec4(col, 1.0);
      }
    `

    const camera = new THREE.Camera()
    camera.position.z = 1
    const scene = new THREE.Scene()
    const geometry = new THREE.PlaneGeometry(2, 2)

    const p = PALETTES[variant]
    const uniforms = {
      time: { value: 1.0 },
      resolution: { value: new THREE.Vector2() },
      uBg: { value: lin(p.bg) },
      uA: { value: lin(p.a) },
      uB: { value: lin(p.b) },
      uC: { value: lin(p.c) },
      uMode: { value: variant === "light" ? 1 : 0 },
    }
    uniformsRef.current = uniforms

    const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader })
    const mesh = new THREE.Mesh(geometry, material)
    scene.add(mesh)

    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" })
    } catch {
      // WebGL unavailable — the CSS fallback background stays visible.
      geometry.dispose()
      material.dispose()
      return
    }
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5))
    renderer.domElement.style.display = "block"
    renderer.domElement.style.width = "100%"
    renderer.domElement.style.height = "100%"
    container.appendChild(renderer.domElement)

    const onResize = () => {
      const width = container.clientWidth
      const height = container.clientHeight
      renderer.setSize(width, height, false)
      uniforms.resolution.value.set(renderer.domElement.width, renderer.domElement.height)
    }
    onResize()
    const ro = new ResizeObserver(onResize)
    ro.observe(container)

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    let visible = true
    let rafId = 0
    let last = performance.now()

    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible && !rafId && !reduced) {
        last = performance.now()
        rafId = requestAnimationFrame(loop)
      }
    })
    io.observe(container)

    const loop = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      // original: +0.05 per frame @60fps ≈ 3 units / second
      uniforms.time.value += dt * 3 * speedRef.current
      renderer.render(scene, camera)
      rafId = visible && !document.hidden ? requestAnimationFrame(loop) : 0
    }

    const onVisibility = () => {
      if (!document.hidden && visible && !rafId && !reduced) {
        last = performance.now()
        rafId = requestAnimationFrame(loop)
      }
    }
    document.addEventListener("visibilitychange", onVisibility)

    renderNowRef.current = () => renderer.render(scene, camera)

    if (reduced) {
      uniforms.time.value = 14
      renderer.render(scene, camera)
    } else {
      rafId = requestAnimationFrame(loop)
    }

    return () => {
      cancelAnimationFrame(rafId)
      ro.disconnect()
      io.disconnect()
      document.removeEventListener("visibilitychange", onVisibility)
      if (renderer.domElement.parentNode === container) container.removeChild(renderer.domElement)
      renderer.dispose()
      geometry.dispose()
      material.dispose()
      uniformsRef.current = null
      renderNowRef.current = null
    }
    // Palette changes are handled by the effect below without re-creating the GL context.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const u = uniformsRef.current
    if (!u) return
    const p = PALETTES[variant]
    u.uBg.value.setStyle(p.bg, THREE.LinearSRGBColorSpace)
    u.uA.value.setStyle(p.a, THREE.LinearSRGBColorSpace)
    u.uB.value.setStyle(p.b, THREE.LinearSRGBColorSpace)
    u.uC.value.setStyle(p.c, THREE.LinearSRGBColorSpace)
    u.uMode.value = variant === "light" ? 1 : 0
    renderNowRef.current?.()
  }, [variant])

  return (
    <div
      ref={containerRef}
      aria-hidden
      className={cn("h-full w-full overflow-hidden", className)}
      style={{ background: PALETTES[variant].bg }}
    />
  )
}
