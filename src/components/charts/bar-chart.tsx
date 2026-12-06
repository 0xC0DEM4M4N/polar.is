"use client";

import { useEffect, useRef } from "react";
import {
  Chart,
  BarController,
  BarElement,
  LinearScale,
  CategoryScale,
  Title,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import { useChartColors } from "@/lib/colors";

Chart.register(BarController, BarElement, LinearScale, CategoryScale, Title, Tooltip, Legend);

interface BarChartProps {
  labels: string[];
  datasets: Array<{
    label: string;
    data: (number | null)[];
    // One colour for every bar, or one per bar (e.g. to highlight the current week).
    backgroundColor: string | string[];
    borderColor?: string;
    borderWidth?: number;
    borderRadius?: number;
  }>;
  height?: number;
  ariaLabel?: string;
  // Hides axes/gridlines/tooltip for a bare glance-at-the-shape summary —
  // see LineChart's `sparkline` for the reasoning.
  sparkline?: boolean;
  // Stacks multiple datasets into one bar per label instead of grouping them
  // side by side — for composition (e.g. sleep stages within one night)
  // rather than comparison.
  stacked?: boolean;
  showLegend?: boolean;
}

export function BarChart({ labels, datasets, height = 200, ariaLabel, sparkline = false, stacked = false, showLegend = false }: BarChartProps) {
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
      type: "bar",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: showLegend, labels: { color: colors.textDim, font: { size: 10 }, boxWidth: 10 } },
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
            stacked,
            display: !sparkline,
            grid: { color: colors.grid },
            ticks: { color: colors.ticks, maxTicksLimit: 8, font: { size: 10 } },
          },
          y: {
            stacked,
            display: !sparkline,
            grid: { color: colors.grid },
            ticks: { color: colors.ticks, font: { size: 10 } },
          },
        },
      } as ChartOptions<"bar">,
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
    const legend = chart.options.plugins?.legend;
    if (legend && legend.labels) {
      legend.labels.color = colors.textDim;
    }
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
