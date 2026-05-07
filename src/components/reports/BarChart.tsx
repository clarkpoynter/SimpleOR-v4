// components/reports/BarChart.tsx
// Tiny inline bar chart. No chart library — just SVG.
// Used for stage breakdown and top missing items.
// Server-renderable (no hooks needed, but exported as plain component).

type BarChartProps = {
  bars: {
    label:     string
    value:     number
    max:       number
    color?:    string
    sublabel?: string   // e.g. "2 delays"
    warning?:  boolean
  }[]
  height?: number
}

export function BarChart({ bars, height = 160 }: BarChartProps) {
  const barWidth = Math.floor(100 / bars.length) - 3
  const chartHeight = height - 32  // leave room for labels at bottom

  return (
    <div className="w-full overflow-x-auto">
      <svg
        viewBox={`0 0 100 ${height}`}
        preserveAspectRatio="none"
        className="w-full"
        style={{ height: `${height}px` }}
        aria-hidden="true"
      >
        {bars.map((bar, i) => {
          const x   = i * (100 / bars.length) + 1.5
          const pct = bar.max > 0 ? bar.value / bar.max : 0
          const bh  = Math.max(pct * chartHeight, bar.value > 0 ? 2 : 0)
          const by  = chartHeight - bh
          const fill = bar.warning
            ? 'hsl(25 90% 48%)'
            : (bar.color ?? 'hsl(173 58% 39%)')

          return (
            <g key={bar.label}>
              {/* Background track */}
              <rect
                x={x} y={0} width={barWidth} height={chartHeight}
                fill="hsl(220 13% 94%)" rx="2"
              />
              {/* Value bar */}
              {bh > 0 && (
                <rect
                  x={x} y={by} width={barWidth} height={bh}
                  fill={fill} rx="2"
                  opacity="0.85"
                />
              )}
              {/* Value label on bar */}
              {bar.value > 0 && (
                <text
                  x={x + barWidth / 2} y={by - 2}
                  textAnchor="middle"
                  fontSize="4.5"
                  fill="hsl(220 13% 30%)"
                  fontWeight="600"
                  fontFamily="DM Sans, system-ui"
                >
                  {bar.value}
                </text>
              )}
            </g>
          )
        })}
      </svg>

      {/* X-axis labels */}
      <div className="flex" style={{ marginTop: '4px' }}>
        {bars.map(bar => (
          <div
            key={bar.label}
            className="text-center"
            style={{ width: `${100 / bars.length}%` }}
          >
            <p className="text-[10px] font-medium text-foreground leading-tight truncate px-0.5">
              {bar.label}
            </p>
            {bar.sublabel && (
              <p className="text-[9px] text-muted-foreground">{bar.sublabel}</p>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Rate bar (horizontal) — used for completion rates ─────────────────────

type RateBarProps = {
  label:    string
  rate:     number    // 0–1
  color?:   'success' | 'warning' | 'danger'
  sublabel?:string
}

export function RateBar({ label, rate, color = 'success', sublabel }: RateBarProps) {
  const pct = Math.round(rate * 100)
  const fillColor = {
    success: 'hsl(var(--success))',
    warning: 'hsl(var(--warning))',
    danger:  'hsl(var(--flagged))',
  }[color]

  const rateColor = pct >= 90 ? 'hsl(var(--success))' : pct >= 70 ? 'hsl(var(--warning))' : 'hsl(var(--flagged))'

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <div>
          <span className="text-sm font-medium">{label}</span>
          {sublabel && <span className="text-xs text-muted-foreground ml-2">{sublabel}</span>}
        </div>
        <span className="text-sm font-semibold tabular-nums" style={{ color: rateColor }}>
          {pct}%
        </span>
      </div>
      <div className="h-2.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all duration-500"
          style={{ width: `${pct}%`, background: rateColor }}
        />
      </div>
    </div>
  )
}
