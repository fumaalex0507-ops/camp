"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import MapView from "@/components/MapViewLoader";
import WeathernewsCheck from "@/components/WeathernewsCheck";
import RecordsPanel from "@/components/RecordsPanel";
import { formatYen, formatMinutes, formatKm, describeRoute } from "@/lib/format";
import type { CampSiteDetailData, DriveplazaResult, DriveplazaRoute, GeocodeResult, IcMaster, Settings, TripPlan } from "@/lib/types";

const SOURCE_LABEL: Record<string, string> = {
  master: "IC間料金マスタを適用",
  "fallback-distance": "距離単価で概算(マスタに区間なし)",
  "no-highway": "高速不使用",
  "no-ic-found": "近隣ICが見つかりません",
};

export default function CampSiteDetail({ campSiteId }: { campSiteId: string }) {
  const router = useRouter();
  const [campSite, setCampSite] = useState<CampSiteDetailData | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [ics, setIcs] = useState<IcMaster[]>([]);

  const [useHighway, setUseHighway] = useState(true);
  const [useHolidayDiscount, setUseHolidayDiscount] = useState(false);
  const [manualOrigin, setManualOrigin] = useState<{ lat: string; lng: string; label?: string } | null>(null);
  const [originAddress, setOriginAddress] = useState("");
  const [geocodeLoading, setGeocodeLoading] = useState(false);
  const [geocodeError, setGeocodeError] = useState<string | null>(null);
  const [manualFromIcId, setManualFromIcId] = useState("");
  const [manualToIcId, setManualToIcId] = useState("");
  const [showDebug, setShowDebug] = useState(false);

  const [plan, setPlan] = useState<TripPlan | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [planLoading, setPlanLoading] = useState(false);
  const [editingFees, setEditingFees] = useState(false);

  const [verifyResult, setVerifyResult] = useState<DriveplazaResult | null>(null);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [registeringRouteLabel, setRegisteringRouteLabel] = useState<string | null>(null);

  const [feeScrapeLoading, setFeeScrapeLoading] = useState(false);
  const [feeScrapeError, setFeeScrapeError] = useState<string | null>(null);

  const reloadCampSite = useCallback(() => {
    return fetch(`/api/campsites/${campSiteId}`)
      .then((r) => r.json())
      .then((data) => {
        setCampSite(data);
        return data as CampSiteDetailData;
      });
  }, [campSiteId]);

  useEffect(() => {
    reloadCampSite();
    fetch("/api/settings").then((r) => r.json()).then(setSettings);
    fetch("/api/ics").then((r) => r.json()).then(setIcs);
  }, [reloadCampSite]);

  const handleScrapeFees = useCallback(() => {
    setFeeScrapeLoading(true);
    setFeeScrapeError(null);
    fetch(`/api/campsites/${campSiteId}/scrape-fees`, { method: "POST" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) {
          setFeeScrapeError(data.error ?? "料金情報の取得に失敗しました");
          return;
        }
        // scrape-feesのレスポンスにはlogs/memos/checklists関連が含まれないため、
        // それらを含む完全なデータを取り直す
        await reloadCampSite();
      })
      .catch(() => setFeeScrapeError("通信エラーが発生しました"))
      .finally(() => setFeeScrapeLoading(false));
  }, [campSiteId, reloadCampSite]);

  const runPlan = useCallback(async () => {
    setPlanLoading(true);
    setPlanError(null);
    setVerifyResult(null);
    setVerifyError(null);
    try {
      const origin =
        manualOrigin && manualOrigin.lat && manualOrigin.lng
          ? { lat: Number(manualOrigin.lat), lng: Number(manualOrigin.lng) }
          : undefined;

      const res = await fetch(`/api/campsites/${campSiteId}/plan`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origin,
          useHighway,
          useHolidayDiscount,
          manualFromIcId: manualFromIcId || undefined,
          manualToIcId: manualToIcId || undefined,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setPlanError(err.error ?? "計算に失敗しました");
        setPlan(null);
        return;
      }
      setPlan(await res.json());
    } catch {
      setPlanError("通信エラーが発生しました");
    } finally {
      setPlanLoading(false);
    }
  }, [campSiteId, manualOrigin, useHighway, useHolidayDiscount, manualFromIcId, manualToIcId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect, react-hooks/exhaustive-deps
    if (campSite && settings) runPlan();
  }, [campSite, settings, useHighway, useHolidayDiscount, manualFromIcId, manualToIcId]);

  async function handleDeleteCampSite() {
    if (!confirm(`「${campSite?.name}」を削除しますか？`)) return;
    await fetch(`/api/campsites/${campSiteId}`, { method: "DELETE" });
    router.push("/");
  }

  async function handleGeocodeOrigin() {
    if (!originAddress.trim()) return;
    setGeocodeLoading(true);
    setGeocodeError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(originAddress)}`);
      const data: GeocodeResult | { error: string } = await res.json();
      if (!res.ok || "error" in data) {
        setGeocodeError("error" in data ? data.error : "住所の検索に失敗しました");
        return;
      }
      setManualOrigin({ lat: String(data.lat), lng: String(data.lng), label: data.displayName });
    } catch {
      setGeocodeError("通信エラーが発生しました");
    } finally {
      setGeocodeLoading(false);
    }
  }

  async function handleVerify() {
    if (!plan?.toll.fromIc || !plan?.toll.toIc) return;
    setVerifyLoading(true);
    setVerifyError(null);
    try {
      const res = await fetch("/api/toll/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fromIcName: plan.toll.fromIc.name,
          toIcName: plan.toll.toIc.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setVerifyError(data.error ?? "検証に失敗しました");
        return;
      }
      setVerifyResult(data);
    } catch {
      setVerifyError("通信エラーが発生しました");
    } finally {
      setVerifyLoading(false);
    }
  }

  async function handleRegisterVerifiedRoute(route: DriveplazaRoute) {
    if (!verifyResult?.ok || route.etcFareYen == null || route.distanceKm == null) return;
    setRegisteringRouteLabel(route.routeLabel);
    try {
      await fetch(`/api/campsites/${campSiteId}/verified-route`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tollYenRoundTrip: route.etcFareYen * 2,
          distanceKm: route.distanceKm,
          durationMinutes: route.durationMinutes,
          routeLabel: route.routeLabel,
          fromIcName: verifyResult.startIc,
          toIcName: verifyResult.arriveIc,
        }),
      });
      await reloadCampSite();
      await runPlan();
    } finally {
      setRegisteringRouteLabel(null);
    }
  }

  async function handleClearVerifiedRoute() {
    if (!confirm("登録済みのルートデータを解除し、自動計算に戻しますか？")) return;
    await fetch(`/api/campsites/${campSiteId}/verified-route`, { method: "DELETE" });
    await reloadCampSite();
    await runPlan();
  }

  if (!campSite) return <p className="text-sm text-black/50">読み込み中...</p>;

  const originLat = manualOrigin?.lat ? Number(manualOrigin.lat) : settings?.homeLat;
  const originLng = manualOrigin?.lng ? Number(manualOrigin.lng) : settings?.homeLng;

  const markers = [
    ...(originLat != null && originLng != null
      ? [{ id: "origin", lat: originLat, lng: originLng, label: manualOrigin ? "🚗 出発地(変更後)" : `🏠 ${settings?.homeName}`, isHome: true }]
      : []),
    {
      id: campSite.id,
      lat: campSite.lat,
      lng: campSite.lng,
      label: campSite.napCampRating != null ? `${campSite.name} ★${campSite.napCampRating.toFixed(1)}` : campSite.name,
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold">
            {campSite.name}
            {campSite.napCampRating != null && (
              <span className="text-base text-amber-600 dark:text-amber-400 ml-2">
                ★{campSite.napCampRating.toFixed(1)}
                <span className="text-xs text-black/40 dark:text-white/40 ml-1">
                  ({campSite.napCampReviewCount ?? 0}件)
                </span>
              </span>
            )}
          </h1>
          <p className="text-sm text-black/60 dark:text-white/60">
            {campSite.prefecture} {campSite.address}
          </p>
          {campSite.tags && (
            <div className="flex flex-wrap gap-1 mt-2">
              {campSite.tags.split(",").map((t) => (
                <span key={t} className="text-xs bg-black/5 dark:bg-white/10 rounded-full px-2 py-0.5">
                  {t}
                </span>
              ))}
            </div>
          )}
        </div>
        <button onClick={handleDeleteCampSite} className="text-xs text-red-500 shrink-0">
          このキャンプ場を削除
        </button>
      </div>

      {campSite.description && <p className="text-sm">{campSite.description}</p>}

      <section className="border border-black/10 dark:border-white/10 rounded-lg p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold text-sm">料金・利用時間</h2>
          <div className="flex items-center gap-2">
            <button
              className="text-xs border border-black/20 dark:border-white/20 rounded px-2 py-1"
              onClick={handleScrapeFees}
              disabled={feeScrapeLoading || !campSite.website}
            >
              {feeScrapeLoading ? "取得中..." : "情報取得"}
            </button>
            <button
              className="text-xs border border-black/20 dark:border-white/20 rounded px-2 py-1"
              onClick={() => setEditingFees((v) => !v)}
            >
              {editingFees ? "閉じる" : "編集"}
            </button>
          </div>
        </div>

        {!editingFees && (
          <>
            {feeScrapeError && <p className="text-xs text-red-500">{feeScrapeError}</p>}

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
              <FeeTile label="オートサイト(1泊/普通車)" value={formatYen(campSite.sitePriceAutoYen)} />
              <FeeTile label="フリーサイト(1泊)" value={formatYen(campSite.sitePriceFreeYen)} />
              <FeeTile label="宿泊料(種別不明時の目安)" value={formatYen(campSite.pricePerNight)} />
              <FeeTile label="入場料" value={formatYen(campSite.entranceFee)} />
              <FeeTile label="駐車料" value={formatYen(campSite.parkingFee)} />
              <FeeTile label="チェックイン" value={campSite.checkInTime ?? "-"} />
              <FeeTile label="チェックアウト" value={campSite.checkOutTime ?? "-"} />
              <FeeTile label="デイキャンプ料金" value={formatYen(campSite.dayCampPrice)} />
              <FeeTile label="デイキャンプ時間" value={campSite.dayCampHours ?? "-"} />
            </div>

            <div className="flex flex-wrap items-center gap-4 text-sm">
              {campSite.website && (
                <a
                  href={campSite.website}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-600 dark:text-blue-400 hover:underline"
                >
                  公式サイト・詳細情報 ↗
                </a>
              )}
              {campSite.phone && <span className="text-black/60 dark:text-white/60">TEL: {campSite.phone}</span>}
            </div>

            {campSite.feeNotes && (
              <div className="bg-black/5 dark:bg-white/5 rounded-lg p-3 text-xs">
                <div className="font-medium mb-1">
                  メモ（なっぷ/公式サイトから抽出した諸条件。基本条件は普通車1台。要確認）
                </div>
                <pre className="whitespace-pre-wrap font-sans text-black/70 dark:text-white/70">{campSite.feeNotes}</pre>
              </div>
            )}
          </>
        )}

        {editingFees && (
          <CampSiteFeeEditForm
            campSite={campSite}
            onSaved={() => {
              setEditingFees(false);
              reloadCampSite();
            }}
          />
        )}
      </section>

      <MapView
        markers={markers}
        routeGeometry={plan?.route.geometry}
        highwaySegment={
          plan?.toll.fromIc?.routeIndex != null && plan?.toll.toIc?.routeIndex != null
            ? [plan.toll.fromIc.routeIndex, plan.toll.toIc.routeIndex]
            : undefined
        }
        zoom={9}
      />

      <section className="border border-black/10 dark:border-white/10 rounded-lg p-4 flex flex-col gap-4">
        <h2 className="font-semibold text-sm">ルート・コスト試算</h2>

        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={useHighway} onChange={(e) => setUseHighway(e.target.checked)} />
            高速を使う
          </label>
          {!useHighway && (
            <span className="text-xs text-amber-600 dark:text-amber-400 basis-full">
              ⚠️ 高速代のみ0円で試算します。無料のルート検索(OSRM)は一般道のみのルートに対応していないため、マップのルート線・距離・所要時間は高速利用時のまま変わりません。
            </span>
          )}
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={useHolidayDiscount}
              onChange={(e) => setUseHolidayDiscount(e.target.checked)}
              disabled={!useHighway}
            />
            休日割引
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={showDebug} onChange={(e) => setShowDebug(e.target.checked)} />
            検証モード（計算根拠を表示）
          </label>
          {plan?.toll.fromIc && plan?.toll.toIc && (
            <button
              onClick={() => {
                setShowDebug(true);
                handleVerify();
              }}
              disabled={verifyLoading}
              className="border border-black/20 dark:border-white/20 rounded px-2 py-1 text-xs"
            >
              {verifyLoading ? "ドラぷらで検証中..." : "検証（ドラぷらの実料金と照合）"}
            </button>
          )}
          {originLat != null && originLng != null && (
            <a
              href={`https://www.google.com/maps/dir/?api=1&origin=${originLat},${originLng}&destination=${campSite.lat},${campSite.lng}&travelmode=driving`}
              target="_blank"
              rel="noopener noreferrer"
              className="border border-black/20 dark:border-white/20 rounded px-2 py-1 text-xs"
            >
              Googleマップでルートを見る ↗
            </a>
          )}
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="flex flex-col gap-2 text-xs">
            <div className="font-medium text-sm">出発地の一時変更</div>
            <div className="flex gap-2">
              <input
                className="input flex-1"
                placeholder="住所を入力（例: 東京都新宿区西新宿2-8-1）"
                value={originAddress}
                onChange={(e) => setOriginAddress(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleGeocodeOrigin()}
              />
              <button
                className="border border-black/20 dark:border-white/20 rounded px-2 shrink-0"
                onClick={handleGeocodeOrigin}
                disabled={geocodeLoading}
              >
                {geocodeLoading ? "検索中..." : "この住所に設定"}
              </button>
            </div>
            {geocodeError && <p className="text-red-500">{geocodeError}</p>}
            {manualOrigin && (
              <div className="flex items-center justify-between gap-2 bg-black/5 dark:bg-white/5 rounded px-2 py-1">
                <span className="truncate">
                  📍 {manualOrigin.label ?? `${manualOrigin.lat}, ${manualOrigin.lng}`}
                </span>
                <button
                  className="border border-black/20 dark:border-white/20 rounded px-2 shrink-0"
                  onClick={() => {
                    setManualOrigin(null);
                    setOriginAddress("");
                  }}
                >
                  マイホームに戻す
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-2 text-xs">
            <div className="font-medium text-sm">IC手動上書き</div>
            <div className="flex gap-2">
              <select className="input flex-1" value={manualFromIcId} onChange={(e) => setManualFromIcId(e.target.value)}>
                <option value="">(自動選択)入口IC</option>
                {ics.map((ic) => (
                  <option key={ic.id} value={ic.id}>
                    {ic.name}（{ic.routeName}）
                  </option>
                ))}
              </select>
              <select className="input flex-1" value={manualToIcId} onChange={(e) => setManualToIcId(e.target.value)}>
                <option value="">(自動選択)出口IC</option>
                {ics.map((ic) => (
                  <option key={ic.id} value={ic.id}>
                    {ic.name}（{ic.routeName}）
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {planLoading && <p className="text-xs text-black/40">計算中...</p>}
        {planError && <p className="text-xs text-red-500">{planError}</p>}

        {plan && !planLoading && (
          <div className="flex flex-col gap-3">
            {plan.verified && (
              <div className="bg-green-500/10 border border-green-500/30 rounded-lg p-3 text-sm flex flex-wrap items-center justify-between gap-2">
                <span>
                  ✅ 検証済みルートを使用中: {plan.verified.routeLabel}（{plan.verified.fromIcName} → {plan.verified.toIcName}）
                  ・登録日時 {new Date(plan.verified.verifiedAt).toLocaleString("ja-JP")}
                </span>
                <button onClick={handleClearVerifiedRoute} className="text-xs border border-black/20 dark:border-white/20 rounded px-2 py-1 shrink-0">
                  登録解除
                </button>
              </div>
            )}

            <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-3 text-sm">
              <span className="font-medium">ルート: </span>
              {describeRoute(plan.toll)}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <CostTile label="距離(片道)" value={formatKm(plan.route.distanceKm)} />
              <CostTile label="所要時間(片道)" value={formatMinutes(plan.route.durationMinutes)} />
              <CostTile label="高速代(往復)" value={formatYen(plan.toll.tollYen * 2)} />
              <CostTile label="ガソリン代(往復)" value={formatYen(plan.fuelCostYen)} />
              <CostTile label="宿泊料(1泊)" value={formatYen(campSite.pricePerNight)} />
              <CostTile label="トータルコスト" value={formatYen(plan.totalCostYen)} emphasis />
            </div>

            {showDebug && (
              <div className="bg-black/5 dark:bg-white/5 rounded-lg p-3 text-xs flex flex-col gap-1">
                <div className="font-medium">検証モード: 計算根拠</div>
                <div>算出方式: {SOURCE_LABEL[plan.toll.source] ?? plan.toll.source}</div>
                {plan.toll.fromIc && (
                  <div>
                    入口IC: {plan.toll.fromIc.name}（{plan.toll.fromIc.routeName}、出発地から{plan.toll.fromIc.distanceFromPointKm}km）
                  </div>
                )}
                {plan.toll.toIc && (
                  <div>
                    出口IC: {plan.toll.toIc.name}（{plan.toll.toIc.routeName}、目的地から{plan.toll.toIc.distanceFromPointKm}km）
                  </div>
                )}
                <div>高速代(片道): {formatYen(plan.toll.tollYen)}</div>
                <div className="text-black/60 dark:text-white/60">{plan.toll.basis}</div>
                <div className="text-black/40 dark:text-white/40 mt-1">計算日時: {new Date(plan.calculatedAt).toLocaleString("ja-JP")}</div>

                {plan.toll.fromIc && plan.toll.toIc && (verifyLoading || verifyError || verifyResult) && (
                  <div className="mt-2 pt-2 border-t border-black/10 dark:border-white/10">
                    {verifyLoading && <p className="text-black/40">ドラぷらで検証中...</p>}

                    {verifyError && <p className="text-red-500">{verifyError}</p>}

                    {verifyResult && !verifyResult.ok && (
                      <p className="text-red-500">{verifyResult.message}</p>
                    )}

                    {verifyResult && verifyResult.ok && (
                      <div className="flex flex-col gap-1">
                        <div>
                          ドラぷら照合区間: {verifyResult.startIc} → {verifyResult.arriveIc}
                        </div>
                        <table className="mt-1 w-full text-left">
                          <thead>
                            <tr className="text-black/40 dark:text-white/40">
                              <th className="font-normal pr-3">ルート</th>
                              <th className="font-normal pr-3">通常料金</th>
                              <th className="font-normal pr-3">ETC料金</th>
                              <th className="font-normal pr-3">距離</th>
                              <th className="font-normal pr-3">所要時間</th>
                              <th className="font-normal"></th>
                            </tr>
                          </thead>
                          <tbody>
                            {verifyResult.routes.map((r) => (
                              <tr key={r.routeLabel}>
                                <td className="pr-3">{r.routeLabel}</td>
                                <td className="pr-3">{formatYen(r.normalFareYen)}</td>
                                <td className="pr-3">{formatYen(r.etcFareYen)}</td>
                                <td className="pr-3">{r.distanceKm != null ? formatKm(r.distanceKm) : "-"}</td>
                                <td className="pr-3">{r.durationMinutes != null ? formatMinutes(r.durationMinutes) : "-"}</td>
                                <td>
                                  <button
                                    onClick={() => handleRegisterVerifiedRoute(r)}
                                    disabled={registeringRouteLabel === r.routeLabel || r.etcFareYen == null || r.distanceKm == null}
                                    className="border border-black/20 dark:border-white/20 rounded px-2 py-0.5 text-[11px] whitespace-nowrap"
                                  >
                                    {registeringRouteLabel === r.routeLabel ? "登録中..." : "このルートを登録"}
                                  </button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                        <a
                          href={verifyResult.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-600 dark:text-blue-400 hover:underline mt-1"
                        >
                          ドラぷらで結果を見る ↗
                        </a>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </section>

      <section className="border border-black/10 dark:border-white/10 rounded-lg p-4 flex flex-col gap-4">
        <h2 className="font-semibold text-sm">天気予報</h2>
        <WeathernewsCheck address={campSite.address} />
      </section>

      <section className="border border-black/10 dark:border-white/10 rounded-lg p-4">
        <RecordsPanel
          campSiteId={campSiteId}
          logs={campSite.logs}
          checklists={campSite.checklists}
          memos={campSite.memos}
          onChange={reloadCampSite}
        />
      </section>
    </div>
  );
}

function CostTile({ label, value, emphasis }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="border border-black/10 dark:border-white/10 rounded-lg p-2">
      <div className="text-[10px] text-black/40 dark:text-white/40">{label}</div>
      <div className={emphasis ? "font-semibold text-base" : ""}>{value}</div>
    </div>
  );
}

function FeeTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-black/10 dark:border-white/10 rounded-lg p-2">
      <div className="text-[10px] text-black/40 dark:text-white/40">{label}</div>
      <div>{value}</div>
    </div>
  );
}

function CampSiteFeeEditForm({
  campSite,
  onSaved,
}: {
  campSite: CampSiteDetailData;
  onSaved: () => void;
}) {
  const [form, setForm] = useState({
    pricePerNight: campSite.pricePerNight?.toString() ?? "",
    sitePriceAutoYen: campSite.sitePriceAutoYen?.toString() ?? "",
    sitePriceFreeYen: campSite.sitePriceFreeYen?.toString() ?? "",
    entranceFee: campSite.entranceFee?.toString() ?? "",
    parkingFee: campSite.parkingFee?.toString() ?? "",
    checkInTime: campSite.checkInTime ?? "",
    checkOutTime: campSite.checkOutTime ?? "",
    dayCampPrice: campSite.dayCampPrice?.toString() ?? "",
    dayCampHours: campSite.dayCampHours ?? "",
    feeNotes: campSite.feeNotes ?? "",
    website: campSite.website ?? "",
    phone: campSite.phone ?? "",
  });
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    try {
      await fetch(`/api/campsites/${campSite.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pricePerNight: form.pricePerNight ? Number(form.pricePerNight) : null,
          sitePriceAutoYen: form.sitePriceAutoYen ? Number(form.sitePriceAutoYen) : null,
          sitePriceFreeYen: form.sitePriceFreeYen ? Number(form.sitePriceFreeYen) : null,
          entranceFee: form.entranceFee ? Number(form.entranceFee) : null,
          parkingFee: form.parkingFee ? Number(form.parkingFee) : null,
          checkInTime: form.checkInTime || null,
          checkOutTime: form.checkOutTime || null,
          dayCampPrice: form.dayCampPrice ? Number(form.dayCampPrice) : null,
          dayCampHours: form.dayCampHours || null,
          feeNotes: form.feeNotes || null,
          website: form.website || null,
          phone: form.phone || null,
        }),
      });
      onSaved();
    } finally {
      setSubmitting(false);
    }
  }

  function set(key: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3 text-xs">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        <EditField label="オートサイト(1泊/円)"><input className="input" value={form.sitePriceAutoYen} onChange={(e) => set("sitePriceAutoYen", e.target.value)} /></EditField>
        <EditField label="フリーサイト(1泊/円)"><input className="input" value={form.sitePriceFreeYen} onChange={(e) => set("sitePriceFreeYen", e.target.value)} /></EditField>
        <EditField label="宿泊料(種別不明時/円)"><input className="input" value={form.pricePerNight} onChange={(e) => set("pricePerNight", e.target.value)} /></EditField>
        <EditField label="入場料(円)"><input className="input" value={form.entranceFee} onChange={(e) => set("entranceFee", e.target.value)} /></EditField>
        <EditField label="駐車料(円)"><input className="input" value={form.parkingFee} onChange={(e) => set("parkingFee", e.target.value)} /></EditField>
        <EditField label="チェックイン"><input className="input" placeholder="13:00〜" value={form.checkInTime} onChange={(e) => set("checkInTime", e.target.value)} /></EditField>
        <EditField label="チェックアウト"><input className="input" placeholder="〜11:00" value={form.checkOutTime} onChange={(e) => set("checkOutTime", e.target.value)} /></EditField>
        <EditField label="デイキャンプ料金(円)"><input className="input" value={form.dayCampPrice} onChange={(e) => set("dayCampPrice", e.target.value)} /></EditField>
        <EditField label="デイキャンプ時間"><input className="input" placeholder="10:00〜16:00" value={form.dayCampHours} onChange={(e) => set("dayCampHours", e.target.value)} /></EditField>
        <EditField label="公式サイトURL"><input className="input" value={form.website} onChange={(e) => set("website", e.target.value)} /></EditField>
        <EditField label="電話番号"><input className="input" value={form.phone} onChange={(e) => set("phone", e.target.value)} /></EditField>
      </div>
      <EditField label="メモ（諸条件・補足）">
        <textarea className="input" rows={5} value={form.feeNotes} onChange={(e) => set("feeNotes", e.target.value)} />
      </EditField>
      <button type="submit" disabled={submitting} className="self-start border border-black/20 dark:border-white/20 rounded px-3 py-1.5">
        {submitting ? "保存中..." : "保存する"}
      </button>
    </form>
  );
}

function EditField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-black/60 dark:text-white/60">{label}</span>
      {children}
    </label>
  );
}
