import type { RadarPoint } from '@/lib/ergonomics/radar-data';

interface RadarChartProps {
  points: RadarPoint[];
  size?: number;
}

/**
 * Radar chart SVG murni, satu sumbu per parameter. Tanpa pustaka charting
 * eksternal (keputusan spec Rencana 3 -- menghindari risiko dependensi
 * pihak ketiga seperti insiden @mediapipe/pose).
 */
export function RadarChart({ points, size = 400 }: RadarChartProps) {
  const center = size / 2;
  const maxRadius = size / 2 - 40;
  const n = points.length;

  function axisPoint(index: number, radiusFraction: number): { x: number; y: number } {
    const angle = (2 * Math.PI * index) / n - Math.PI / 2;
    const radius = maxRadius * radiusFraction;
    return { x: center + radius * Math.cos(angle), y: center + radius * Math.sin(angle) };
  }

  const dataPolygon = points
    .map((p, i) => {
      const { x, y } = axisPoint(i, p.percent / 100);
      return `${x},${y}`;
    })
    .join(' ');

  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-auto">
      {[0.25, 0.5, 0.75, 1].map((frac) => (
        <polygon
          key={frac}
          points={points.map((_, i) => { const { x, y } = axisPoint(i, frac); return `${x},${y}`; }).join(' ')}
          fill="none"
          stroke="#334155"
          strokeWidth={1}
        />
      ))}
      {points.map((p, i) => {
        const { x, y } = axisPoint(i, 1);
        return <line key={p.code} x1={center} y1={center} x2={x} y2={y} stroke="#334155" strokeWidth={1} />;
      })}
      <polygon points={dataPolygon} fill="rgba(37,99,235,0.3)" stroke="#2563eb" strokeWidth={2} />
      {points.map((p, i) => {
        const { x, y } = axisPoint(i, 1.15);
        return (
          <text key={p.code} x={x} y={y} fill="#cbd5e1" fontSize={11} textAnchor="middle" dominantBaseline="middle">
            {p.code}
          </text>
        );
      })}
    </svg>
  );
}
