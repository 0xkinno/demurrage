"use client";
import { useEffect, useRef } from "react";
import { createChart, LineSeries, AreaSeries, ColorType, LineStyle, type IChartApi, type UTCTimestamp } from "lightweight-charts";

export interface Series { id: string; data: { t: number; v: number }[]; color: string; kind?: "line" | "area"; dashed?: boolean; width?: number }

/** TradingView Lightweight Charts, themed to the Demurrage tokens. x is hours (or any monotonic number). */
export function LineChart({ series, height = 240, format = (v: number) => v.toFixed(2), ariaLabel }: { series: Series[]; height?: number; format?: (v: number) => string; ariaLabel: string }) {
  const ref = useRef<HTMLDivElement>(null); const chartRef = useRef<IChartApi | null>(null);
  useEffect(() => {
    if (!ref.current) return;
    const chart = createChart(ref.current, {
      height, autoSize: true,
      layout: { background: { type: ColorType.Solid, color: "transparent" }, textColor: "#16121F99", fontFamily: "IBM Plex Mono, monospace", fontSize: 11, attributionLogo: false },
      grid: { vertLines: { visible: false }, horzLines: { color: "#16121F12" } },
      rightPriceScale: { borderVisible: false }, timeScale: { borderVisible: false, tickMarkFormatter: (t: number) => `${Math.round(t / 3600)}h` },
      crosshair: { vertLine: { color: "#6B2EE680", style: LineStyle.Dashed }, horzLine: { color: "#6B2EE680", style: LineStyle.Dashed } },
      localization: { priceFormatter: format, timeFormatter: (t: number) => `+${Math.round(t / 3600)}h` },
      handleScroll: false, handleScale: false,
    });
    for (const s of series) {
      const opts = { color: s.color, lineWidth: (s.width ?? 2) as 1 | 2 | 3 | 4, lineStyle: s.dashed ? LineStyle.Dashed : LineStyle.Solid, priceLineVisible: false, lastValueVisible: false };
      const api = s.kind === "area" ? chart.addSeries(AreaSeries, { ...opts, topColor: s.color + "33", bottomColor: s.color + "00", lineColor: s.color }) : chart.addSeries(LineSeries, opts);
      api.setData(s.data.map((d) => ({ time: (d.t * 3600) as UTCTimestamp, value: d.v })));
    }
    chart.timeScale().fitContent(); chartRef.current = chart;
    return () => { chart.remove(); chartRef.current = null; };
  }, [series, height, format]);
  return <div ref={ref} role="img" aria-label={ariaLabel} style={{ height }} className="w-full" />;
}
