"use client";

import { useEffect, useRef } from "react";
import {
  Chart,
  RadarController,
  LineElement,
  PointElement,
  RadialLinearScale,
  Filler,
  Tooltip,
  Legend,
  type ChartOptions,
} from "chart.js";
import { useChartColors } from "@/lib/colors";

Chart.register(RadarController, LineElement, PointElement, RadialLinearScale, Filler, Tooltip, Legend);

interface RadarChartProps {
  labels: string[];
  datasets: Array<{
    label: string;
    data: number[];
    borderColor: string;
    backgroundColor?: string;
    borderWidth?: number;
    borderDash?: number[];
    pointBackgroundColor?: string;
  }>;
  height?: number;
  showLegend?: boolean;
  ariaLabel?: string;
}

export function RadarChart({ labels, datasets, height = 220, showLegend = true, ariaLabel }: RadarChartProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<Chart | null>(null);
  const colors = useChartColors();

  useEffect(() => {
    if (!canvasRef.current) return;
    if (chartRef.current) chartRef.current.destroy();

    const ctx = canvasRef.current.getContext("2d");
    if (!ctx) return;

    chartRef.current = new Chart(ctx, {
      type: "radar",
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: showLegend, labels: { color: colors.textDim, font: { size: 10 } } },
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
          r: {
            min: 0,
            max: 100,
            grid: { color: colors.grid },
            angleLines: { color: colors.grid },
            ticks: { display: false, backdropColor: "transparent" },
            pointLabels: { color: colors.textDim, font: { size: 10 } },
          },
        },
      } as ChartOptions<"radar">,
    });

    return () => { chartRef.current?.destroy(); };
  }, [labels, datasets, colors, showLegend]);

  return (
    <div style={{ height }} role={ariaLabel ? "img" : undefined} aria-label={ariaLabel}>
      <canvas ref={canvasRef} aria-hidden="true" />
    </div>
  );
}
