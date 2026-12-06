"use client";

import { useEffect, useRef } from "react";
import {
  Chart,
  LineController,
  BarController,
  LineElement,
  BarElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  type Plugin,
  type ChartOptions,
  type ChartDataset,
} from "chart.js";
import { useChartColors } from "@/lib/colors";

Chart.register(LineController, BarController, LineElement, BarElement, PointElement, LinearScale, CategoryScale, Tooltip);

interface SleepWindowPluginOptions {
  visible?: boolean;
  morningEnd?: number | null;
  eveningStart?: number | null;
}

// Tints the chart background across the hours spent asleep instead of
// plotting sleep as its own dataset — sleep has no hourly value to chart
// against HR/steps, just a span of time.
const sleepWindowPlugin: Plugin<"line", SleepWindowPluginOptions> = {
  id: "sleepWindow",
  beforeDraw(chart, _args, options) {
    if (!options?.visible) return;
    const { ctx, chartArea } = chart;
    if (!chartArea) return;
    const colWidth = chartArea.width / 24;
    ctx.save();
    ctx.fillStyle = "rgba(167,139,250,0.15)";
    // Morning sleep: a night that ended today (0:00 → wake-up time).
    if (options.morningEnd != null) {
      const endX = chartArea.left + Math.max(0, Math.ceil(options.morningEnd)) * colWidth;
      ctx.fillRect(chartArea.left, chartArea.top, endX - chartArea.left, chartArea.bottom - chartArea.top);
    }
    // Evening sleep: a night that starts today (bedtime → midnight).
    if (options.eveningStart != null) {
      const startX = chartArea.left + Math.floor(options.eveningStart) * colWidth;
      ctx.fillRect(startX, chartArea.top, chartArea.right - startX, chartArea.bottom - chartArea.top);
    }
    ctx.restore();
  },
};
Chart.register(sleepWindowPlugin);

interface TodayChartProps {
  labels: string[];
  hrData: (number | null)[];
  stepsData: (number | null)[];
  showHr: boolean;
  showSteps: boolean;
  showSleep?: boolean;
  sleepMorningEnd?: number | null;
  sleepEveningStart?: number | null;
  height?: number;
  ariaLabel?: string;
}

// Heart rate (roughly 50-110bpm) and hourly steps (0-a few thousand) live on
// wildly different scales — sharing one y-axis squashes the HR line to a
// near-flat sliver at the bottom, which reads as "no data" even though it's
// technically drawn. Each dataset gets its own axis instead.
export function TodayChart({
  labels,
  hrData,
  stepsData,
  showHr,
  showSteps,
  showSleep = false,
  sleepMorningEnd = null,
  sleepEveningStart = null,
  height = 320,
  ariaLabel,
}: TodayChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const colors = useChartColors();

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) chartRef.current.destroy();

    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    const datasets: ChartDataset<"line" | "bar", (number | null)[]>[] = [];
    if (showHr) {
      datasets.push({
        type: "line" as const,
        label: "Heart Rate",
        data: hrData,
        borderColor: "#F43F5E",
        backgroundColor: "transparent",
        borderWidth: 2,
        tension: 0.3,
        pointRadius: 2,
        yAxisID: "y",
        spanGaps: true,
      });
    }
    if (showSteps) {
      datasets.push({
        type: "bar" as const,
        label: "Steps",
        data: stepsData,
        backgroundColor: "#FF7A1A40",
        borderColor: "#FF7A1A",
        borderWidth: 1,
        borderRadius: 3,
        yAxisID: "y1",
      });
    }

    chartRef.current = new Chart(ctx, {
      type: "line",
      // Chart.js's own types don't model a "line" chart carrying a mixed-in
      // "bar" dataset well (each dataset does specify its own real type,
      // which is what Chart.js itself uses at runtime) — cast narrows the
      // TS-only mismatch, not a runtime concern.
      data: { labels, datasets } as unknown as { labels: string[]; datasets: ChartDataset<"line", (number | null)[]>[] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          sleepWindow: {
            visible: showSleep,
            morningEnd: sleepMorningEnd,
            eveningStart: sleepEveningStart,
          },
          tooltip: {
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
            grid: { color: colors.grid },
            ticks: { color: colors.ticks, maxTicksLimit: 12, font: { size: 10 } },
          },
          y: {
            display: showHr,
            position: "left",
            grid: { color: colors.grid },
            ticks: { color: colors.ticks, font: { size: 10 } },
          },
          y1: {
            display: showSteps,
            position: "right",
            grid: { display: false },
            ticks: { color: "#FF7A1A", font: { size: 10 } },
          },
        },
      } as ChartOptions<"line">,
    });

    return () => { chartRef.current?.destroy(); };
  }, [labels, hrData, stepsData, showHr, showSteps, showSleep, sleepMorningEnd, sleepEveningStart, colors]);

  return (
    <div style={{ height }} role={ariaLabel ? "img" : undefined} aria-label={ariaLabel}>
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}
