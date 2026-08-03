"use client";

import { useState } from "react";
import type { WeathernewsResult } from "@/lib/types";

export default function WeathernewsCheck({ address }: { address: string | null }) {
  const [result, setResult] = useState<WeathernewsResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCheck() {
    if (!address) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/weather/scrape", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ address }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "取得に失敗しました");
        return;
      }
      setResult(data);
    } catch {
      setError("通信エラーが発生しました");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-black/50 dark:text-white/50">
          ウェザーニュースの実データをその場で取得して確認できます
        </span>
        <button
          onClick={handleCheck}
          disabled={loading || !address}
          className="border border-black/20 dark:border-white/20 rounded px-2 py-1 text-xs shrink-0"
        >
          {loading ? "確認中..." : "天気を確認（ウェザーニュース）"}
        </button>
      </div>

      {error && <p className="text-xs text-red-500">{error}</p>}

      {result && (
        <div className="flex flex-col gap-3 text-sm">
          <div className="text-xs text-black/50 dark:text-white/50">地点: {result.locationName}</div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {result.cards.map((c) => (
              <div
                key={c.label}
                className="border border-black/10 dark:border-white/10 rounded-lg p-2 flex items-center gap-2"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.iconUrl} alt="" width={40} height={40} />
                <div className="text-xs">
                  <div className="font-medium">
                    {c.label}（{c.dateLabel}）
                  </div>
                  <div>{c.statusText}</div>
                  <div>
                    {c.highC}℃ / {c.lowC}℃
                  </div>
                  {(c.precipProbAmPercent != null || c.precipProbPmPercent != null) && (
                    <div className="text-black/50 dark:text-white/50">
                      降水確率 午前{c.precipProbAmPercent}% ・ 午後{c.precipProbPmPercent}%
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {result.week.length > 0 && (
            <div className="overflow-x-auto">
              <div className="text-xs text-black/50 dark:text-white/50 mb-1">週間</div>
              <div className="flex gap-2 min-w-max pb-1">
                {result.week.slice(0, 7).map((d, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-0.5 text-[11px] w-14 shrink-0 border border-black/10 dark:border-white/10 rounded p-1"
                  >
                    <div className="text-black/50 dark:text-white/50">
                      {d.day}
                      {d.dow}
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={d.iconUrl} alt="" width={32} height={24} />
                    <div>
                      {d.highC}° / {d.lowC}°
                    </div>
                    <div className="text-black/40 dark:text-white/40">☔{d.rainMm}mm</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {result.hourly.length > 0 && (
            <div className="overflow-x-auto">
              <div className="text-xs text-black/50 dark:text-white/50 mb-1">時間別</div>
              <div className="flex gap-2 min-w-max pb-1">
                {result.hourly.slice(0, 24).map((h, i) => (
                  <div
                    key={i}
                    className="flex flex-col items-center gap-0.5 text-[11px] w-14 shrink-0 border border-black/10 dark:border-white/10 rounded p-1"
                  >
                    <div className="text-black/50 dark:text-white/50">
                      {h.dateLabel} {h.hour}時
                    </div>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={h.iconUrl} alt="" width={28} height={20} />
                    <div>{h.tempC}°</div>
                    <div className="text-blue-500">☔{h.rainMm}mm</div>
                    <div className="flex items-center gap-0.5 text-lime-600 dark:text-lime-400">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {h.windIconUrl && <img src={h.windIconUrl} alt="" width={14} height={14} />}
                      {h.windSpeedMs}m/s
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <a
            href={result.sourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 dark:text-blue-400 hover:underline text-xs"
          >
            ウェザーニュースで見る ↗
          </a>
        </div>
      )}
    </div>
  );
}
