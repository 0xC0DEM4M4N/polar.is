"use client";

import { useEffect, useRef } from "react";
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Title,
  Tooltip,
  Legend,
  Filler,
  type ChartOptions,
} from "chart.js";
import { useChartColors } from "@/lib/colors";

Chart.register(LineController, LineElement, PointElement, LinearScale, CategoryScale, Title, Tooltip, Legend, Filler);

interface LineChartProps {
  labels: string[];
  datasets: Array<{
    label: string;
    data: (number | null)[];
    borderColor: string;
    backgroundColor?: string;
    // string values like "+1"/"-1" fill relative to a neighboring dataset —
    // used for a shaded band between an upper/lower bound pair.
    fill?: boolean | string;
    tension?: number;
    borderWidth?: number;
    borderDash?: number[];
    pointRadius?: number;
  }>;
  height?: number;
  // A screen-reader-only description of what the chart shows — the canvas
  // itself is hidden from assistive tech (its pixels carry no text), so
  // without this the chart is invisible to anyone not looking at it.
  ariaLabel?: string;
  // Hides axes/gridlines/tooltip for a bare glance-at-the-shape trend line —
  // for an at-a-glance summary (e.g. Overview) sitting alongside a numeric
  // stat, not a chart meant to be read in detail.
  sparkline?: boolean;
}

export function LineChart({ labels, datasets, height = 200, ariaLabel, sparkline = false }: LineChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const colors = useChartColors();

  // Create the chart once on mount and destroy it once on unmount — kept
  // separate from the data/options update effect below so a re-render never
  // tears down and rebuilds the whole Chart.js instance.
  useEffect(() => {
    if (!canvasRef.current) return;
    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    chartRef.current = new Chart(ctx, {
      type: "line",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: sparkline
            ? { enabled: false }
            : {
                backgroundColor: colors.tooltipBg,
                borderColor: colors.tooltipBorder,
                borderWidth: 1,
                titleColor: colors.tooltipTitle,
                bodyColor: colors.tooltipBody,
                padding: 10,
              },
        },
        scales: {
          x: {
            display: !sparkline,
            grid: { color: colors.grid },
            ticks: { color: colors.ticks, maxTicksLimit: 8, font: { size: 10 } },
          },
          y: {
            display: !sparkline,
            grid: { color: colors.grid },
            ticks: { color: colors.ticks, font: { size: 10 } },
          },
        },
      } as ChartOptions<"line">,
    });

    return () => {
      chartRef.current?.destroy();
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Datasets/labels/colors are commonly recreated as new array/object
  // literals on every parent render even when the underlying values haven't
  // changed — push updates into the existing chart instance instead of
  // recreating it.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    chart.data.labels = labels;
    chart.data.datasets = datasets;
    const tooltip = chart.options.plugins?.tooltip;
    if (tooltip) {
      tooltip.backgroundColor = colors.tooltipBg;
      tooltip.borderColor = colors.tooltipBorder;
      tooltip.titleColor = colors.tooltipTitle;
      tooltip.bodyColor = colors.tooltipBody;
    }
    const xScale = chart.options.scales?.x;
    const yScale = chart.options.scales?.y;
    if (xScale) {
      xScale.grid = { ...xScale.grid, color: colors.grid };
      xScale.ticks = { ...xScale.ticks, color: colors.ticks };
    }
    if (yScale) {
      yScale.grid = { ...yScale.grid, color: colors.grid };
      yScale.ticks = { ...yScale.ticks, color: colors.ticks };
    }
    chart.update();
  }, [labels, datasets, colors]);

  return (
    <div style={{ height }} role={ariaLabel ? "img" : undefined} aria-label={ariaLabel}>
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}
