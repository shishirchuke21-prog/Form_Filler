// Hand-drawn style icons. Slightly wobbly lines make them feel sketched.
// They use "currentColor", so they take the text colour of whatever holds them.

const pen = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
}

export function LogoSketch() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" {...pen}>
      <path d="M8 4.5 L21 4 L26 9.5 L25.5 27.5 L8.5 28 Z" />
      <path d="M12 14 L21.5 13.8" />
      <path d="M12 19 L19 19.2" />
      <path d="M11.5 23.5 L14 25.5 L19.5 21" />
    </svg>
  )
}

export function FolderSketch() {
  return (
    <svg viewBox="0 0 120 90" aria-hidden="true" {...pen}>
      {/* papers peeking out */}
      <path d="M24 30 L23 14 L80 13 L81 30" />
      <path d="M32 20 L70 19.5" opacity="0.5" />
      {/* folder body */}
      <path d="M9 24 C9 19 12 17 17 17 L41 16.5 C45 16.5 47 18 49 22 L52 27 L103 26.5 C108 26.5 111 29 111 34 L110.5 75 C110.5 80 107.5 82.5 102.5 82.5 L17.5 83 C12.5 83 9.5 80 9.5 75 Z" />
      {/* a second, offset stroke for the sketch look */}
      <path d="M11 31 L109 30" opacity="0.35" />
    </svg>
  )
}

export function FormSketch() {
  return (
    <svg viewBox="0 0 120 90" aria-hidden="true" {...pen}>
      <path d="M36 5 L80 4.5 L94 18 L93.5 86 L36.5 86.5 Z" />
      <path d="M80 4.5 L80.5 18.5 L94 18" />
      {/* blank lines */}
      <path d="M46 32 L84 31.5" />
      <path d="M46 44 L78 44.5" />
      {/* tick boxes */}
      <path d="M46 57 L53 56.5 L53.5 63.5 L46.5 64 Z" />
      <path d="M58 60 L82 59.5" opacity="0.5" />
      <path d="M46 71 L53 70.5 L53.5 77.5 L46.5 78 Z" />
      <path d="M58 74 L76 74.5" opacity="0.5" />
      {/* a tick in the accent colour */}
      <path d="M45 60 L49 64 L56 53" stroke="var(--accent)" strokeWidth="2.5" />
    </svg>
  )
}

export function HeroSketch() {
  return (
    <svg className="hero-sketch" viewBox="0 0 320 200" role="img" aria-label="Documents turning into a filled form" {...pen}>
      {/* stack of documents on the left */}
      <path d="M30 52 L92 50 L94 150 L32 152 Z" opacity="0.4" />
      <path d="M22 44 L84 42 L86 142 L24 144 Z" fill="var(--paper)" />
      <path d="M34 66 L72 65" />
      <path d="M34 78 L68 78.5" />
      <path d="M34 90 L74 89.5" />
      <path d="M34 102 L60 102.5" />
      <path d="M34 114 L70 113.5" opacity="0.5" />

      {/* curved arrow */}
      <path d="M108 104 C138 72 170 72 196 98" />
      <path d="M184 96 L197 99 L195 86" />

      {/* filled form on the right */}
      <path d="M214 36 L290 34 L293 162 L216 164 Z" fill="var(--card)" />
      <path d="M228 58 L278 57" />
      <path d="M228 58 L262 57.5" stroke="var(--accent)" strokeWidth="2.5" />
      <path d="M228 80 L276 80.5" />
      <path d="M228 80 L254 80" stroke="var(--accent)" strokeWidth="2.5" />
      <path d="M228 104 L236 103.5 L236.5 111.5 L228.5 112 Z" />
      <path d="M227 107 L231 111.5 L240 99" stroke="var(--accent)" strokeWidth="2.5" />
      <path d="M244 108 L278 107.5" opacity="0.5" />
      <path d="M228 128 L236 127.5 L236.5 135.5 L228.5 136 Z" />
      <path d="M244 132 L270 132.5" opacity="0.5" />

      {/* little sparkle */}
      <path d="M150 40 L150 52 M144 46 L156 46" stroke="var(--accent)" />
    </svg>
  )
}
