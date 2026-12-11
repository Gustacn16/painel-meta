"use client";

import {
  Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, LabelList,
} from "recharts";
import { fmt } from "@/lib/format";

type FmtName = "money" | "money0" | "int" | "compact" | "pct" | "dec";
type XFmtName = "month" | "date";
const num = (k: FmtName) => fmt[k] as (n: number) => string;
const xf = (k?: XFmtName) => (k ? (fmt[k] as (s: string) => string) : undefined);

const axisProps = {
  stroke: "var(--axis)",
  tick: { fill: "#666", fontSize: 11 },
  tickLine: false,
} as const;

function Tip({ active, payload, label, labelFmt, valueFmt, name }: any) {
  if (!active || !payload?.length) return null;
  return (
    <div className="tooltip">
      <div className="t">{labelFmt ? labelFmt(label) : label}</div>
      {payload.map((p: any) => (
        <div key={p.dataKey}>
          {name ?? p.name}: <b>{valueFmt(p.value)}</b>
        </div>
      ))}
    </div>
  );
}

/** Barras verticais (ex.: investimento por mês). */
export function ColumnChart({
  data, x, y, name, color = "var(--series-1)", format, xFormat, height = 240, labels = true,
}: {
  data: any[]; x: string; y: string; name: string; color?: string; format: FmtName; xFormat?: XFmtName;
  height?: number; labels?: boolean;
}) {
  const valueFmt = num(format);
  const xFmt = xf(xFormat);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 20, right: 8, left: 0, bottom: 0 }} barCategoryGap="18%">
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey={x} {...axisProps} tickFormatter={xFmt as any} />
        <YAxis {...axisProps} axisLine={false} width={64} tickFormatter={(v) => fmt.compact(v)} />
        <Tooltip cursor={{ fill: "rgba(0,0,0,.04)" }} content={<Tip valueFmt={valueFmt} labelFmt={xFmt} name={name} />} />
        <Bar dataKey={y} name={name} fill={color} radius={[4, 4, 0, 0]} maxBarSize={40}>
          {labels ? <LabelList dataKey={y} position="top" formatter={(v: number) => fmt.compact(v)} style={{ fontSize: 10, fill: "#666" }} /> : null}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

/** Linha ao longo do tempo (ex.: investimento diário, alcance diário). */
export function TrendChart({
  data, x, y, name, color = "var(--series-1)", format, height = 220,
}: { data: any[]; x: string; y: string; name: string; color?: string; format: FmtName; height?: number }) {
  const valueFmt = num(format);
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey={x} {...axisProps} tickFormatter={(s) => fmt.date(s)} minTickGap={24} />
        <YAxis {...axisProps} axisLine={false} width={64} tickFormatter={(v) => fmt.compact(v)} />
        <Tooltip
          cursor={{ stroke: "var(--axis)", strokeDasharray: "3 3" }}
          content={<Tip valueFmt={valueFmt} labelFmt={(s: string) => fmt.date(s)} name={name} />}
        />
        <Line type="monotone" dataKey={y} name={name} stroke={color} strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** Barras horizontais com rótulo direto (ex.: posts por formato, interações). */
export function HBarChart({
  data, x, y, name, color = "var(--series-1)", format, height,
}: { data: any[]; x: string; y: string; name: string; color?: string; format: FmtName; height?: number }) {
  const valueFmt = num(format);
  return (
    <ResponsiveContainer width="100%" height={height ?? Math.max(120, data.length * 40)}>
      <BarChart data={data} layout="vertical" margin={{ top: 0, right: 48, left: 0, bottom: 0 }} barCategoryGap="22%">
        <XAxis type="number" hide />
        <YAxis type="category" dataKey={x} {...axisProps} axisLine={false} width={110} />
        <Tooltip cursor={{ fill: "rgba(0,0,0,.04)" }} content={<Tip valueFmt={valueFmt} name={name} />} />
        <Bar dataKey={y} name={name} fill={color} radius={[0, 4, 4, 0]} maxBarSize={24}>
          <LabelList dataKey={y} position="right" formatter={(v: number) => valueFmt(v)} style={{ fontSize: 11, fill: "#191919" }} />
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
