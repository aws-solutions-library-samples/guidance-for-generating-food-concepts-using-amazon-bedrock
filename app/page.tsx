'use client'

import Link from 'next/link'
import { useMemo } from 'react'

const STEPS = [
  { icon: '💡', title: 'Define', desc: 'Category & persona' },
  { icon: '🧪', title: 'Generate', desc: 'AI creates everything' },
  { icon: '📦', title: 'Review', desc: 'Explore all outputs' },
  { icon: '🚀', title: 'Export', desc: 'Supplier-ready package' },
]

const FOOD_ITEMS = [
  '🥗', '🍪', '🥤', '🍕', '🥘', '🧀', '🍫', '🥜', '🍓', '🌽',
  '🥑', '🍋', '🍞', '🥦', '🍇', '🧁', '🥕', '🍊', '🫐', '🥥',
  '✨', '⚡', '🔬', '🧬',
]

// Directions: 0=left-to-right, 1=right-to-left, 2=top-to-bottom, 3=bottom-to-top, 4=diagonal
const DIRECTIONS: { startX: number | 'rand', startY: number | 'rand', endX: number | 'rand', endY: number | 'rand' }[] = [
  { startX: -10, startY: 'rand', endX: 110, endY: 'rand' },   // left → right
  { startX: 110, startY: 'rand', endX: -10, endY: 'rand' },   // right → left
  { startX: 'rand', startY: -10, endX: 'rand', endY: 110 },   // top → bottom
  { startX: 'rand', startY: 110, endX: 'rand', endY: -10 },   // bottom → top
  { startX: -10, startY: 110, endX: 110, endY: -10 },         // bottom-left → top-right
  { startX: 110, startY: 110, endX: -10, endY: -10 },         // bottom-right → top-left
  { startX: -10, startY: -10, endX: 110, endY: 110 },         // top-left → bottom-right
  { startX: 110, startY: -10, endX: -10, endY: 110 },         // top-right → bottom-left
]

function seededRandom(seed: number) {
  const x = Math.sin(seed * 9301 + 49297) * 49297
  return x - Math.floor(x)
}

function generateItems() {
  return Array.from({ length: 30 }, (_, i) => {
    const r = (n: number) => seededRandom(i * 11 + n)
    const size = 28 + r(1) * 52
    const isLarge = size > 55
    const dir = DIRECTIONS[Math.floor(r(9) * DIRECTIONS.length)]
    const randY1 = r(2) * 100
    const randY2 = randY1 + (r(10) - 0.5) * 40 // slight drift on cross-axis
    const randX1 = r(3) * 100
    const randX2 = randX1 + (r(11) - 0.5) * 40

    return {
      emoji: FOOD_ITEMS[Math.floor(r(0) * FOOD_ITEMS.length)],
      size,
      opacity: isLarge ? 0.08 + r(4) * 0.08 : 0.12 + r(4) * 0.14,
      blur: isLarge ? 1.5 : 0,
      duration: 25 + r(5) * 35,
      delay: -(r(6) * 40),
      startX: dir.startX === 'rand' ? randX1 : dir.startX,
      startY: dir.startY === 'rand' ? randY1 : dir.startY,
      endX: dir.endX === 'rand' ? randX2 : dir.endX,
      endY: dir.endY === 'rand' ? randY2 : dir.endY,
      rotate: (r(7) - 0.5) * 360,
    }
  })
}

export default function Home() {
  const items = useMemo(() => generateItems(), [])

  // Build unique keyframes for each item
  const keyframesCSS = items.map((item, i) => `
    @keyframes drift${i} {
      0% {
        transform: translate(0, 0) rotate(0deg);
        opacity: 0;
      }
      5% { opacity: ${item.opacity}; }
      95% { opacity: ${item.opacity}; }
      100% {
        transform: translate(${(item.endX as number) - (item.startX as number)}vw, ${(item.endY as number) - (item.startY as number)}vh) rotate(${item.rotate}deg);
        opacity: 0;
      }
    }
  `).join('\n')

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '2rem', position: 'relative', overflow: 'hidden' }}>
      {/* Floating food items drifting across screen */}
      <div style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0 }}>
        {items.map((item, i) => (
          <div key={i} style={{
            position: 'absolute',
            left: `${item.startX}%`,
            top: `${item.startY}%`,
            fontSize: `${item.size}px`,
            opacity: 0,
            filter: item.blur > 0 ? `blur(${item.blur}px)` : undefined,
            animation: `drift${i} ${item.duration}s linear ${item.delay}s infinite`,
            willChange: 'transform, opacity',
          }}>
            {item.emoji}
          </div>
        ))}
      </div>

      {/* Gradient overlays */}
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 30% 20%, rgba(59,130,246,0.12) 0%, transparent 60%)', pointerEvents: 'none', zIndex: 1 }} />
      <div style={{ position: 'absolute', inset: 0, background: 'radial-gradient(ellipse at 70% 80%, rgba(16,185,129,0.08) 0%, transparent 60%)', pointerEvents: 'none', zIndex: 1 }} />

      {/* AWS Logo */}
      <div style={{ position: 'absolute', top: '2rem', left: '2rem', zIndex: 10 }}>
        <a href="/"><img src="/awslogo.png" alt="AWS" style={{ height: '40px', width: 'auto', opacity: 0.9, cursor: 'pointer' }} /></a>
      </div>

      <div style={{ maxWidth: '900px', width: '100%', textAlign: 'center', position: 'relative', zIndex: 5 }}>
        <div style={{ marginBottom: '3rem' }}>
          <div style={{ fontSize: '0.875rem', fontWeight: 600, color: '#3b82f6', letterSpacing: '0.1em', textTransform: 'uppercase', marginBottom: '1rem' }}>
            Powered by Amazon Bedrock
          </div>
          <h1 style={{ fontSize: '3.5rem', fontWeight: 800, color: 'white', marginBottom: '1rem', lineHeight: 1.1, letterSpacing: '-0.02em' }}>
            The Food Lab
          </h1>
          <p style={{ fontSize: '1.2rem', color: '#94a3b8', maxWidth: '600px', margin: '0 auto', lineHeight: 1.6 }}>
            Shelf-ready product ideas in minutes. AI generates concepts, recipes, packaging, and pricing — all at once.
          </p>
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', gap: '0.5rem', marginBottom: '3rem', flexWrap: 'wrap', alignItems: 'center' }}>
          {STEPS.map((step, idx) => (
            <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <div style={{
                background: 'rgba(15, 23, 42, 0.85)',
                border: '1px solid rgba(148, 163, 184, 0.15)',
                borderRadius: '12px',
                padding: '1rem 1.25rem',
                minWidth: '140px',
                backdropFilter: 'blur(16px)',
                animation: `fadeInUp 0.5s ease-out ${idx * 0.1}s both`
              }}>
                <div style={{ fontSize: '1.5rem', marginBottom: '0.25rem' }}>{step.icon}</div>
                <div style={{ fontSize: '0.875rem', fontWeight: 600, color: 'white' }}>{step.title}</div>
                <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{step.desc}</div>
              </div>
              {idx < STEPS.length - 1 && (
                <div style={{ color: '#475569', fontSize: '1.25rem' }}>→</div>
              )}
            </div>
          ))}
        </div>

        <Link href="/demo" className="btn btn-primary" style={{ fontSize: '1rem', padding: '1rem 2.5rem', textDecoration: 'none', display: 'inline-block' }}>
          Start Ideating →
        </Link>

        <div style={{ marginTop: '2rem' }}>
          <Link href="/architecture" style={{ color: '#64748b', fontSize: '0.875rem', textDecoration: 'none' }}>
            View Architecture →
          </Link>
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: keyframesCSS }} />
    </div>
  )
}
