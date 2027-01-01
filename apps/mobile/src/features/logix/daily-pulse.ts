import type { TransactionListItem } from "./types";

export type DailyPulsePeriod = "today" | "7d" | "30d" | "month";

export type DailyPulsePoint = {
  key?: string;
  day: string;
  label?: string;
  pillLabel?: string;
  total: number;
  count: number;
};

export type DailyPulseSeries = {
  subtitle: string;
  points: DailyPulsePoint[];
  defaultIndex: number;
};

const DAY_NAMES = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];
const MONTH_NAMES = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

const TODAY_SLOTS: readonly { key: string; label: string; pillLabel: string; maxHour: number }[] = [
  { key: "h-09", label: "09", pillLabel: "00-09", maxHour: 9 },
  { key: "h-11", label: "11", pillLabel: "10-11", maxHour: 11 },
  { key: "h-13", label: "13", pillLabel: "12-13", maxHour: 13 },
  { key: "h-15", label: "15", pillLabel: "14-15", maxHour: 15 },
  { key: "h-17", label: "17", pillLabel: "16-17", maxHour: 17 },
  { key: "h-19", label: "19", pillLabel: "18-19", maxHour: 19 },
  { key: "h-23", label: "20+", pillLabel: "20-23", maxHour: 23 },
];

function parseIsoDayParts(isoDay: string): { year: number; month: number; day: number; weekday: number } | null {
  const parsed = new Date(`${isoDay}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth(),
    day: parsed.getUTCDate(),
    weekday: parsed.getUTCDay(),
  };
}

function shortDayName(isoDay: string): string {
  const parts = parseIsoDayParts(isoDay);
  if (!parts) return isoDay.slice(-2);
  return DAY_NAMES[parts.weekday] ?? isoDay.slice(-2);
}

function formatCompactDate(isoDay: string): string {
  const parts = parseIsoDayParts(isoDay);
  if (!parts) return isoDay.slice(-2);
  return `${parts.day}/${parts.month + 1}`;
}

function formatDateRangePill(startIso: string, endIso: string): string {
  const start = parseIsoDayParts(startIso);
  const end = parseIsoDayParts(endIso);
  if (!start || !end) return startIso.slice(-5);
  if (startIso === endIso) return `${end.day} ${MONTH_NAMES[end.month]}`;
  if (start.month === end.month) return `${start.day}-${end.day} ${MONTH_NAMES[end.month]}`;
  return `${start.day} ${MONTH_NAMES[start.month]}-${end.day} ${MONTH_NAMES[end.month]}`;
}

function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function hourSlotIndex(hour: number): number {
  for (let i = 0; i < TODAY_SLOTS.length; i += 1) {
    if (hour <= TODAY_SLOTS[i].maxHour) return i;
  }
  return TODAY_SLOTS.length - 1;
}

function pickDefaultIndex(points: DailyPulsePoint[], fallbackIndex: number): number {
  for (let i = points.length - 1; i >= 0; i -= 1) {
    if (points[i].total > 0) return i;
  }
  return Math.max(0, Math.min(points.length - 1, fallbackIndex));
}

export function buildDailyPulseSeries(params: {
  period: DailyPulsePeriod;
  daily: { day: string; total: number; count: number }[];
  transactions?: TransactionListItem[];
  todayFallback?: { sales: number; transactions: number };
  now?: Date;
}): DailyPulseSeries {
  const { period, daily, transactions = [], todayFallback, now = new Date() } = params;

  if (period === "today") {
    const todayLocal = localDateKey(now);
    const todayUtc = now.toISOString().slice(0, 10);
    const points: DailyPulsePoint[] = TODAY_SLOTS.map((slot) => ({
      key: `today-${slot.key}`,
      day: todayLocal,
      label: slot.label,
      pillLabel: slot.pillLabel,
      total: 0,
      count: 0,
    }));

    let matchedCount = 0;
    for (const tx of transactions) {
      if (tx.status !== "paid") continue;
      const created = new Date(tx.created_at);
      if (Number.isNaN(created.getTime())) continue;
      if (localDateKey(created) !== todayLocal && tx.created_at.slice(0, 10) !== todayUtc) continue;
      const idx = hourSlotIndex(created.getHours());
      points[idx].total += tx.total;
      points[idx].count += 1;
      matchedCount += 1;
    }

    if (matchedCount === 0 && todayFallback && todayFallback.sales > 0) {
      const currentIdx = hourSlotIndex(now.getHours());
      points[currentIdx].total = todayFallback.sales;
      points[currentIdx].count = Math.max(1, todayFallback.transactions);
    }

    return {
      subtitle: "Hari ini · per jam",
      points,
      defaultIndex: pickDefaultIndex(points, hourSlotIndex(now.getHours())),
    };
  }

  if (period === "7d") {
    const lastSeven = daily.slice(-7).map((item) => {
      const name = shortDayName(item.day);
      return {
        key: `7d-${item.day}`,
        day: item.day,
        label: name,
        pillLabel: name,
        total: item.total,
        count: item.count,
      };
    });
    return {
      subtitle: "7 hari terakhir",
      points: lastSeven,
      defaultIndex: pickDefaultIndex(lastSeven, lastSeven.length - 1),
    };
  }

  // 30d or month: group all days chronologically into up to 7 balanced buckets so every day counts.
  const source = daily;
  const subtitle = period === "month" ? "Bulan ini" : "30 hari terakhir";
  if (source.length <= 7) {
    const direct = source.map((item) => {
      const label = formatCompactDate(item.day);
      return {
        key: `${period}-${item.day}`,
        day: item.day,
        label,
        pillLabel: formatDateRangePill(item.day, item.day),
        total: item.total,
        count: item.count,
      };
    });
    return {
      subtitle,
      points: direct,
      defaultIndex: pickDefaultIndex(direct, direct.length - 1),
    };
  }

  const bucketCount = 7;
  const baseSize = Math.floor(source.length / bucketCount);
  const remainder = source.length % bucketCount;
  const points: DailyPulsePoint[] = [];
  let cursor = 0;

  for (let b = 0; b < bucketCount; b += 1) {
    // Put extra days on the most recent buckets so the latest bucket stays anchored on today.
    const size = baseSize + (b >= bucketCount - remainder ? 1 : 0);
    const slice = source.slice(cursor, cursor + size);
    cursor += size;
    if (!slice.length) continue;
    const firstDay = slice[0].day;
    const lastDay = slice[slice.length - 1].day;
    const total = slice.reduce((sum, item) => sum + item.total, 0);
    const count = slice.reduce((sum, item) => sum + item.count, 0);
    points.push({
      key: `${period}-${firstDay}-${lastDay}`,
      day: lastDay,
      label: formatCompactDate(lastDay),
      pillLabel: formatDateRangePill(firstDay, lastDay),
      total,
      count,
    });
  }

  return {
    subtitle,
    points,
    defaultIndex: pickDefaultIndex(points, points.length - 1),
  };
}
