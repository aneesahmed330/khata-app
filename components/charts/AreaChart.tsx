"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { linePath, areaPath, scaleLinear, niceTicks, compactNumber } from "@/lib/chart";
import { formatPKR } from "@/lib/format";
import { useHideBalances } from "@/lib/use-hide-balances";

export interface AreaPoint {
  /** Sparse x-axis text, e.g. "1", "15" */
  label: string;
  /** Full date for the tooltip, e.g. "15 Jul" */
  fullLabel: string;
  value: number;
}

const GUTTER = 40; // room for y-axis labels; the viewBox is measured in real px
const PAD_R = 4;
const PAD_TOP = 12;

/** Single-series trend, one hue. Upgrade over the old TrendChart: a real
 *  y-axis (snapped ticks + compact labels) so the shape is readable as
 *  magnitude rather than just direction, plus the hover crosshair the dataviz
 *  skill ships by default on line/area. Pointer Events cover mouse and touch
 *  identically, so there's no separate touch path. */
export function AreaChart({
  points,
  height = 168,
  ariaLabel,
  compare,
  compareLabel,
  xCount,
}: {
  points: AreaPoint[];
  height?: number;
  ariaLabel: string;
  /** Optional comparison series drawn as a dashed grey line, index-aligned with points. */
  compare?: number[];
  compareLabel?: string;
  /** Length of the x domain when it's longer than `points` (e.g. days in month). */
  xCount?: number;
}) {
  const [hoverIndex, setHoverIndex] = useState<number | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const gradientId = useId();
  const [hideBalances] = useHideBalances();
  // The viewBox tracks the real pixel width so the chart fills its card at
  // any size instead of letterboxing a fixed-aspect drawing.
  const [VB_W, setVbW] = useState(340);
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      if (entry) setVbW(Math.max(200, Math.round(entry.contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const domain = Math.max(points.length, xCount ?? 0, compare?.length ?? 0);
  const rawMax = Math.max(...points.map((p) => p.value), ...(compare ?? []), 1);
  const ticks = useMemo(() => niceTicks(rawMax, 3), [rawMax]);
  const axisMax = ticks[ticks.length - 1] || 1;

  const baseline = height - 18;
  const xScale = scaleLinear([0, Math.max(domain - 1, 1)], [GUTTER, VB_W - PAD_R]);
  const yScale = scaleLinear([0, axisMax], [baseline, PAD_TOP]);

  const coords = useMemo(
    () => points.map((p, i) => ({ x: xScale(i), y: yScale(p.value) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [points, axisMax, height, VB_W, domain],
  );
  const compareCoords = useMemo(
    () => (compare ?? []).map((v, i) => ({ x: xScale(i), y: yScale(v) })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [compare, axisMax, height, VB_W, domain],
  );

  function handlePointer(clientX: number) {
    const svg = svgRef.current;
    if (!svg || points.length === 0) return;
    const rect = svg.getBoundingClientRect();
    // Map client x into the plot area only, so the first/last point stay
    // reachable instead of needing an off-chart drag.
    const plotLeft = rect.left + (GUTTER / VB_W) * rect.width;
    const plotWidth = ((VB_W - PAD_R - GUTTER) / VB_W) * rect.width;
    const fraction = (clientX - plotLeft) / plotWidth;
    const idx = Math.round(fraction * (domain - 1));
    setHoverIndex(Math.min(points.length - 1, Math.max(0, idx)));
  }

  if (points.length < 2) return null;

  const hovered = hoverIndex !== null ? points[hoverIndex] ?? null : null;
  const hoveredCoord = hoverIndex !== null ? coords[hoverIndex] ?? null : null;
  const hoveredCompare = hoverIndex !== null ? compare?.[hoverIndex] : undefined;

  // Sparse x labels only — first, middle, last. Never one per point.
  const labelIdx = xCount
    ? []
    : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  return (
    <div ref={wrapRef} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${VB_W} ${height}`}
        className="w-full touch-none select-none overflow-visible"
        style={{ height }}
        onPointerMove={(e) => handlePointer(e.clientX)}
        onPointerDown={(e) => handlePointer(e.clientX)}
        onPointerLeave={() => setHoverIndex(null)}
        role="img"
        aria-label={ariaLabel}
      >
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--k-chart-mag)" stopOpacity={0.16} />
            <stop offset="100%" stopColor="var(--k-chart-mag)" stopOpacity={0} />
          </linearGradient>
        </defs>

        {/* Recessive gridlines + y labels. Solid hairlines, never dashed. */}
        {ticks.map((t) => {
          const y = yScale(t);
          return (
            <g key={t}>
              <line
                x1={GUTTER}
                x2={VB_W - PAD_R}
                y1={y}
                y2={y}
                className="stroke-rule"
                strokeWidth={1}
                strokeDasharray={t === 0 ? undefined : "2 4"}
              />
              <text
                x={GUTTER - 6}
                y={y + 3}
                textAnchor="end"
                className="tnum fill-fg-muted"
                style={{ fontSize: 11 }}
              >
                {hideBalances ? "···" : compactNumber(t)}
              </text>
            </g>
          );
        })}

        {compareCoords.length > 1 ? (
          <path
            d={linePath(compareCoords)}
            fill="none"
            className="stroke-chevron"
            strokeWidth={2}
            strokeDasharray="4 4"
            strokeLinejoin="round"
          />
        ) : null}
        <path d={areaPath(coords, baseline)} fill={`url(#${gradientId})`} />
        <path
          d={linePath(coords)}
          fill="none"
          className="stroke-chart-mag"
          strokeWidth={2.5}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        {hoveredCoord ? (
          <>
            <line
              x1={hoveredCoord.x}
              x2={hoveredCoord.x}
              y1={PAD_TOP}
              y2={baseline}
              className="stroke-fg-faint"
              strokeWidth={1}
            />
            {/* 2px surface ring so the dot reads against both line and wash */}
            <circle
              cx={hoveredCoord.x}
              cy={hoveredCoord.y}
              r={4}
              className="fill-chart-mag stroke-surface-lift"
              strokeWidth={2}
            />
          </>
        ) : null}

        {labelIdx.map((i) => (
          <text
            key={i}
            x={coords[i]!.x}
            y={height - 4}
            textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"}
            className="tnum fill-fg-muted"
            style={{ fontSize: 11 }}
          >
            {points[i]!.label}
          </text>
        ))}
      </svg>

      {hovered && hoveredCoord ? (
        <div
          className="pointer-events-none absolute z-10 rounded-lg bg-surface-lift px-2.5 py-1.5 shadow-[0_4px_16px_rgba(0,0,0,0.12)]"
          style={{
            left: `${Math.min(90, Math.max(10, (hoveredCoord!.x / VB_W) * 100))}%`,
            top: `${((hoveredCoord!.y - 10) / height) * 100}%`,
            transform: "translate(-50%, -100%)",
          }}
        >
          <div className="whitespace-nowrap text-[12px] text-fg-muted">{hovered.fullLabel}</div>
          <div className="tnum whitespace-nowrap text-[14px] font-semibold text-fg">
            {hideBalances ? "••••••" : `Rs ${formatPKR(hovered.value)}`}
          </div>
          {hoveredCompare !== undefined ? (
            <div className="tnum whitespace-nowrap text-[12px] text-fg-muted">
              {compareLabel ? `${compareLabel} ` : ""}
              {hideBalances ? "••••••" : `Rs ${formatPKR(hoveredCompare)}`}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
