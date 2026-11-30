import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { ForecastData } from "../lib/api";
import { dayLabel, dayShort, num } from "../lib/format";

export function ForecastChart({ data, height = 300 }: { data: ForecastData; height?: number }) {
  const last = data.history[data.history.length - 1];
  const rows = [
    ...data.history.map((h) => ({ day: h.day, actual: h.parcels })),
    ...(last ? [{ day: last.day, forecast: last.parcels, range: [last.parcels, last.parcels] as [number, number] }] : []),
    ...data.forecast.map((f) => ({ day: f.day, forecast: Math.round(f.value), range: [Math.round(f.low), Math.round(f.high)] as [number, number] })),
  ];
  // punkt styku historii i prognozy występuje dwa razy – scalamy go
  const merged: any[] = [];
  for (const r of rows) {
    const prev = merged[merged.length - 1];
    if (prev && prev.day === r.day) Object.assign(prev, r); else merged.push({ ...r });
  }
  return (
    <ResponsiveContainer width="100%" height={height}>
      <ComposedChart data={merged} margin={{ top: 10, right: 12, left: -12, bottom: 0 }}>
        <defs>
          <linearGradient id="hist" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#111" stopOpacity={0.12} /><stop offset="100%" stopColor="#111" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid vertical={false} strokeDasharray="3 4" stroke="currentColor" className="text-stone-200 dark:text-ink-700" />
        <XAxis dataKey="day" tickFormatter={dayShort} tick={{ fontSize: 11, fill: "#888" }} axisLine={false} tickLine={false} minTickGap={24} />
        <YAxis tick={{ fontSize: 11, fill: "#888" }} axisLine={false} tickLine={false} width={48} />
        <Tooltip
          contentStyle={{ borderRadius: 12, border: "1px solid #e7e5e4", fontSize: 12 }}
          labelFormatter={(d) => dayLabel(String(d))}
          formatter={(v: any, name: any) => {
            if (name === "range") return [`${num(v[0])} – ${num(v[1])}`, "Przedział 80%"];
            return [num(v), name === "actual" ? "Rzeczywiście" : "Prognoza"];
          }} />
        {data.forecast[0] && <ReferenceLine x={data.forecast[0].day} stroke="#a8a29e" strokeDasharray="4 4" label={{ value: "prognoza →", position: "insideTopLeft", fontSize: 11, fill: "#a8a29e" }} />}
        <Area dataKey="range" stroke="none" fill="#F28C00" fillOpacity={0.16} isAnimationActive={false} />
        <Area dataKey="actual" stroke="#111" className="dark:[&_path]:stroke-stone-300" strokeWidth={2} fill="url(#hist)" dot={false} />
        <Line dataKey="forecast" stroke="#F28C00" strokeWidth={2.5} strokeDasharray="6 4" dot={{ r: 2.5, fill: "#F28C00" }} />
      </ComposedChart>
    </ResponsiveContainer>
  );
}
