/**
 * The town at the foot of the front door: two rows of houses, the near row in
 * the footer's own colour so the footer sits on its street, a few windows lit
 * in ember. The same town dev.kith.town's hero rises from (apps/site's
 * Skyline.astro), drawn from the same fixed seeds, so it is one town on both.
 */

const WIDTH = 1600
const HEIGHT = 220
const GROUND = 206

// A house: two gables over an open book, in a 64-unit box.
const HOUSE = 'M10 46V26l11-9 11 9 11-9 11 9v20c-7-3-15-3-22 2-7-5-15-5-22-2z'
const CHIMNEY = 'M13 23.5V16h4v4.2z'
const WINDOWS: readonly (readonly [number, number])[] = [
  [15, 30],
  [23, 30],
  [15, 38],
  [37, 30],
  [45, 30],
  [37, 38],
  [45, 38]
]

/** mulberry32: a small seeded generator, so the town never changes. */
function seeded(seed: number): () => number {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    const t0 = Math.imul(a ^ (a >>> 15), 1 | a)
    const t1 = (t0 + Math.imul(t0 ^ (t0 >>> 7), 61 | t0)) ^ t0
    return ((t1 ^ (t1 >>> 14)) >>> 0) / 4294967296
  }
}

interface House {
  x: number
  y: number
  scale: number
  chimney: boolean
  windows: { x: number; y: number; lit: boolean }[]
}

function row(seed: number, min: number, max: number, overlap: number, litChance: number): House[] {
  const random = seeded(seed)
  const houses: House[] = []
  let cursor = -30
  while (cursor < WIDTH) {
    const scale = min + random() * (max - min)
    const windows = WINDOWS.map(([x, y]) => ({ x, y, lit: random() < litChance }))
    houses.push({
      x: cursor - 10 * scale,
      y: GROUND - 42 * scale,
      scale,
      chimney: random() < 0.45,
      windows
    })
    cursor += 44 * scale * overlap + random() * 14
  }
  return houses
}

const FAR = row(7, 1.1, 1.9, 0.78, 0)
const NEAR = row(42, 1.5, 2.8, 0.9, 0.14)

export function Skyline() {
  return (
    <svg
      className="skyline"
      viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="xMidYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <g className="skyline-far">
        {FAR.map((h, i) => (
          <g
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing; its houses and windows never move
            key={i}
            transform={`translate(${h.x.toFixed(1)} ${(h.y - 18).toFixed(1)}) scale(${h.scale.toFixed(3)})`}
          >
            <path d={HOUSE} />
            {h.chimney ? <path d={CHIMNEY} /> : null}
          </g>
        ))}
      </g>
      <g className="skyline-near">
        {NEAR.map((h, i) => (
          <g
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing; its houses and windows never move
            key={i}
            transform={`translate(${h.x.toFixed(1)} ${h.y.toFixed(1)}) scale(${h.scale.toFixed(3)})`}
          >
            <path d={HOUSE} />
            {h.chimney ? <path d={CHIMNEY} /> : null}
            {h.windows.map((w, j) => (
              <rect
                // biome-ignore lint/suspicious/noArrayIndexKey: a fixed drawing; its houses and windows never move
                key={j}
                className={w.lit ? 'window lit' : 'window'}
                x={w.x}
                y={w.y}
                width="4"
                height="5"
                rx="0.6"
              />
            ))}
          </g>
        ))}
        <rect x="0" y={GROUND - 2} width={WIDTH} height={HEIGHT - GROUND + 2} />
      </g>
    </svg>
  )
}
