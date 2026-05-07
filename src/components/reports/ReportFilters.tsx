'use client'
// components/reports/ReportFilters.tsx
// Filter bar that drives URL searchParams — no client state, works with SSR.
// Changes push to the URL so the page re-fetches with new parameters.

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useTransition, useState } from 'react'
import { SlidersHorizontal, X, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'

type Props = {
  serviceLines: { id: string; name: string }[]
  procedures:   { id: string; name: string }[]
  current: {
    serviceLineId?: string
    procedureId?:   string
    since?:         string
    until?:         string
  }
}

const PRESETS = [
  { label: '7 days',  days: 7  },
  { label: '30 days', days: 30 },
  { label: '90 days', days: 90 },
  { label: 'All',     days: 0  },
]

export function ReportFilters({ serviceLines, procedures, current }: Props) {
  const router      = useRouter()
  const pathname    = usePathname()
  const params      = useSearchParams()
  const [isPending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)

  function update(key: string, value: string | null) {
    const next = new URLSearchParams(params.toString())
    if (value === null || value === '') {
      next.delete(key)
    } else {
      next.set(key, value)
    }
    startTransition(() => {
      router.push(`${pathname}?${next.toString()}`)
    })
  }

  function applyPreset(days: number) {
    const next = new URLSearchParams(params.toString())
    if (days === 0) {
      next.delete('since')
      next.delete('until')
    } else {
      const since = new Date(Date.now() - days * 86400000).toISOString().split('T')[0]
      next.set('since', since)
      next.delete('until')
    }
    startTransition(() => {
      router.push(`${pathname}?${next.toString()}`)
    })
  }

  function clearAll() {
    startTransition(() => {
      router.push(pathname)
    })
  }

  const hasFilters = !!(current.serviceLineId || current.procedureId || current.since || current.until)

  // Determine which preset is active
  const activePreset = (() => {
    if (!current.since) return 90  // default
    const diff = Math.round((Date.now() - new Date(current.since).getTime()) / 86400000)
    const match = PRESETS.find(p => Math.abs(p.days - diff) <= 2)
    return match?.days ?? null
  })()

  return (
    <div className="space-y-3">
      {/* Date presets + filter toggle */}
      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex items-center gap-1 bg-muted/50 p-1 rounded-lg">
          {PRESETS.map(p => (
            <button
              key={p.days}
              onClick={() => applyPreset(p.days)}
              disabled={isPending}
              className={cn(
                'px-3 py-1.5 rounded-md text-xs font-medium transition-all tap-target',
                activePreset === p.days
                  ? 'bg-card text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              {p.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => setOpen(v => !v)}
          className={cn(
            'flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium tap-target transition-colors',
            hasFilters
              ? 'border-primary bg-primary/5 text-primary'
              : 'border-border bg-card text-muted-foreground hover:text-foreground'
          )}
        >
          {isPending
            ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
            : <SlidersHorizontal className="w-3.5 h-3.5" />
          }
          Filters
          {hasFilters && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
        </button>

        {hasFilters && (
          <button
            onClick={clearAll}
            className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground tap-target"
          >
            <X className="w-3 h-3" />
            Clear
          </button>
        )}
      </div>

      {/* Expanded filter panel */}
      {open && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 rounded-xl bg-muted/40 border border-border">
          {/* Service line */}
          {serviceLines.length > 1 && (
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">
                Service line
              </label>
              <select
                value={current.serviceLineId ?? ''}
                onChange={e => update('serviceLineId', e.target.value || null)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-border bg-background outline-none tap-target"
              >
                <option value="">All service lines</option>
                {serviceLines.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Procedure */}
          {procedures.length > 1 && (
            <div>
              <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">
                Procedure
              </label>
              <select
                value={current.procedureId ?? ''}
                onChange={e => update('procedureId', e.target.value || null)}
                className="w-full text-sm px-3 py-2 rounded-lg border border-border bg-background outline-none tap-target"
              >
                <option value="">All procedures</option>
                {procedures.map(p => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Custom date range */}
          <div>
            <label className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wide block mb-1.5">
              Date range
            </label>
            <div className="flex items-center gap-1.5">
              <input
                type="date"
                value={current.since?.split('T')[0] ?? ''}
                onChange={e => update('since', e.target.value || null)}
                className="flex-1 text-xs px-2.5 py-2 rounded-lg border border-border bg-background outline-none"
              />
              <span className="text-xs text-muted-foreground">–</span>
              <input
                type="date"
                value={current.until?.split('T')[0] ?? ''}
                onChange={e => update('until', e.target.value || null)}
                className="flex-1 text-xs px-2.5 py-2 rounded-lg border border-border bg-background outline-none"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
