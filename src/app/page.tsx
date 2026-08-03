"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import MapView, { type MapMarker } from "@/components/MapViewLoader";
import { estimateRoundTripYen } from "@/lib/cost/estimateRoundTrip";
import { formatYen, formatKm } from "@/lib/format";
import type { CampSite, Settings } from "@/lib/types";

const BUDGET_OPTIONS = [
  { label: "指定なし", value: "" },
  { label: "5,000円以下", value: "5000" },
  { label: "10,000円以下", value: "10000" },
  { label: "15,000円以下", value: "15000" },
  { label: "20,000円以下", value: "20000" },
  { label: "30,000円以下", value: "30000" },
  { label: "50,000円以下", value: "50000" },
  { label: "任意の金額を入力...", value: "custom" },
];

const RATING_OPTIONS = [
  { label: "指定なし", value: "" },
  { label: "★3以上", value: "3" },
  { label: "★3.5以上", value: "3.5" },
  { label: "★4以上", value: "4" },
  { label: "★4.5以上", value: "4.5" },
];

const REVIEW_COUNT_OPTIONS = [
  { label: "指定なし", value: "" },
  { label: "10件以上", value: "10" },
  { label: "30件以上", value: "30" },
  { label: "50件以上", value: "50" },
  { label: "100件以上", value: "100" },
];

function ratingLabel(rating: number | null): string {
  return rating != null ? `★${rating.toFixed(1)}` : "";
}

// なっぷ側で名称に【閉鎖】【休業中】等が付与されている施設は営業していないため一覧から除外する
const CLOSED_NAME_PATTERN = /閉鎖|休業|閉業|廃業|営業終了|閉園/;

function isClosedCampSite(name: string): boolean {
  return CLOSED_NAME_PATTERN.test(name);
}

// 検索条件はページ再訪のたびに入力し直さずに済むよう、ブラウザのlocalStorageに保存する
const FILTERS_STORAGE_KEY = "camp-search-filters";

type SavedFilters = {
  nameQuery: string;
  prefecture: string;
  budgetSelect: string;
  budgetCustom: string;
  minRating: string;
  minReviewCount: string;
};

function loadSavedFilters(): Partial<SavedFilters> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(FILTERS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export default function HomePage() {
  const [campSites, setCampSites] = useState<CampSite[] | null>(null);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [nameQuery, setNameQuery] = useState(() => loadSavedFilters().nameQuery ?? "");
  const [prefecture, setPrefecture] = useState(() => loadSavedFilters().prefecture ?? "");
  const [budgetSelect, setBudgetSelect] = useState(() => loadSavedFilters().budgetSelect ?? "");
  const [budgetCustom, setBudgetCustom] = useState(() => loadSavedFilters().budgetCustom ?? "");
  const budget = budgetSelect === "custom" ? budgetCustom : budgetSelect;
  const [minRating, setMinRating] = useState(() => loadSavedFilters().minRating ?? "");
  const [minReviewCount, setMinReviewCount] = useState(() => loadSavedFilters().minReviewCount ?? "");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusPosition, setFocusPosition] = useState<[number, number] | undefined>(undefined);
  const [showAddForm, setShowAddForm] = useState(false);

  function selectAndFocus(site: CampSite) {
    setSelectedId(site.id);
    setFocusPosition([site.lat, site.lng]);
  }

  function handleClearFilters() {
    setNameQuery("");
    setPrefecture("");
    setBudgetSelect("");
    setBudgetCustom("");
    setMinRating("");
    setMinReviewCount("");
  }

  useEffect(() => {
    const filters: SavedFilters = { nameQuery, prefecture, budgetSelect, budgetCustom, minRating, minReviewCount };
    window.localStorage.setItem(FILTERS_STORAGE_KEY, JSON.stringify(filters));
  }, [nameQuery, prefecture, budgetSelect, budgetCustom, minRating, minReviewCount]);

  useEffect(() => {
    fetch("/api/campsites").then((r) => r.json()).then(setCampSites);
    fetch("/api/settings").then((r) => r.json()).then(setSettings);
  }, []);

  const prefectureList = useMemo(() => {
    const set = new Set((campSites ?? []).map((s) => s.prefecture).filter((p): p is string => !!p));
    return [...set].sort((a, b) => a.localeCompare(b, "ja"));
  }, [campSites]);

  const estimates = useMemo(() => {
    if (!campSites || !settings) return new Map<string, { oneWayKm: number; totalYen: number }>();
    const origin = { lat: settings.homeLat, lng: settings.homeLng };
    const map = new Map<string, { oneWayKm: number; totalYen: number }>();
    for (const s of campSites) {
      map.set(
        s.id,
        estimateRoundTripYen(origin, { lat: s.lat, lng: s.lng }, settings.fuelEfficiency, settings.fuelPrice, s.pricePerNight ?? 0)
      );
    }
    return map;
  }, [campSites, settings]);

  const filteredSites = useMemo(() => {
    const q = nameQuery.trim().toLowerCase();
    return (campSites ?? []).filter((s) => {
      if (isClosedCampSite(s.name)) return false;
      if (q && !s.name.toLowerCase().includes(q)) return false;
      if (prefecture && s.prefecture !== prefecture) return false;
      if (budget) {
        const est = estimates.get(s.id);
        if (!est || est.totalYen > Number(budget)) return false;
      }
      if (minRating) {
        if (s.napCampRating == null || s.napCampRating < Number(minRating)) return false;
      }
      if (minReviewCount) {
        if (s.napCampReviewCount == null || s.napCampReviewCount < Number(minReviewCount)) return false;
      }
      return true;
    });
  }, [campSites, nameQuery, prefecture, budget, minRating, minReviewCount, estimates]);

  const markers: MapMarker[] = filteredSites.map((s) => ({
    id: s.id,
    lat: s.lat,
    lng: s.lng,
    label: s.napCampRating != null ? `${s.name} ${ratingLabel(s.napCampRating)}` : s.name,
  }));
  const homeMarkers: MapMarker[] = settings
    ? [{ id: "home", lat: settings.homeLat, lng: settings.homeLng, label: `🏠 ${settings.homeName}`, isHome: true }]
    : [];

  const selectedSite = (campSites ?? []).find((s) => s.id === selectedId) ?? null;
  const selectedEstimate = selectedSite ? estimates.get(selectedSite.id) : null;

  return (
    <div className="flex flex-col gap-4">
      <div>
        <h1 className="text-xl font-bold mb-1">キャンプ場検索・一覧</h1>
        <p className="text-sm text-black/60 dark:text-white/60">
          {settings ? `出発地: ${settings.homeName}（${settings.homeAddress || "住所未設定"}）` : "読み込み中..."}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-4 text-sm border border-black/10 dark:border-white/10 rounded-lg p-3">
        <label className="flex items-center gap-2">
          名前:
          <input
            type="text"
            className="input"
            placeholder="キャンプ場名で検索"
            value={nameQuery}
            onChange={(e) => setNameQuery(e.target.value)}
          />
          {nameQuery && (
            <button type="button" className="text-xs text-black/40 dark:text-white/40 hover:underline" onClick={() => setNameQuery("")}>
              クリア
            </button>
          )}
        </label>
        <label className="flex items-center gap-2">
          都道府県:
          <select className="input" value={prefecture} onChange={(e) => setPrefecture(e.target.value)}>
            <option value="">すべて</option>
            {prefectureList.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          往復概算費用の上限:
          <select
            className="input"
            value={budgetSelect}
            onChange={(e) => {
              setBudgetSelect(e.target.value);
              if (e.target.value !== "custom") setBudgetCustom("");
            }}
          >
            {BUDGET_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {budgetSelect === "custom" && (
            <input
              type="number"
              min={0}
              step={500}
              autoFocus
              className="input w-28"
              placeholder="円"
              value={budgetCustom}
              onChange={(e) => setBudgetCustom(e.target.value)}
            />
          )}
        </label>
        <label className="flex items-center gap-2">
          口コミ評価:
          <select className="input" value={minRating} onChange={(e) => setMinRating(e.target.value)}>
            {RATING_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          口コミ件数:
          <select className="input" value={minReviewCount} onChange={(e) => setMinReviewCount(e.target.value)}>
            {REVIEW_COUNT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <button
          className="text-xs border border-black/20 dark:border-white/20 rounded px-2 py-1"
          onClick={handleClearFilters}
        >
          条件クリア
        </button>
        <span className="text-xs text-black/40 dark:text-white/40 ml-auto">
          {campSites ? `${filteredSites.length}件表示中（全${campSites.length}件）` : "読み込み中..."}
        </span>
        <button
          className="text-xs border border-black/20 dark:border-white/20 rounded px-2 py-1"
          onClick={() => setShowAddForm((v) => !v)}
        >
          {showAddForm ? "閉じる" : "+ キャンプ場を追加"}
        </button>
      </div>

      {showAddForm && (
        <AddCampSiteForm
          onCreated={(site) => {
            setCampSites((prev) => (prev ? [...prev, site] : [site]));
            setShowAddForm(false);
          }}
        />
      )}

      {nameQuery && (
        <div className="border border-black/10 dark:border-white/10 rounded-lg p-2 max-h-48 overflow-y-auto flex flex-col">
          {filteredSites.length === 0 && (
            <p className="text-xs text-black/40 dark:text-white/40 p-2">該当するキャンプ場が見つかりません。</p>
          )}
          {filteredSites.slice(0, 100).map((s) => (
            <button
              key={s.id}
              onClick={() => selectAndFocus(s)}
              className={`text-left text-sm px-2 py-1.5 rounded hover:bg-black/[.03] dark:hover:bg-white/[.05] ${
                s.id === selectedId ? "bg-blue-500/10" : ""
              }`}
            >
              {s.name}
              {s.napCampRating != null && (
                <span className="text-xs text-amber-600 dark:text-amber-400 ml-1">{ratingLabel(s.napCampRating)}</span>
              )}{" "}
              <span className="text-xs text-black/40 dark:text-white/40">{s.prefecture}</span>
            </button>
          ))}
          {filteredSites.length > 100 && (
            <p className="text-xs text-black/40 dark:text-white/40 p-2">他{filteredSites.length - 100}件（絞り込みを追加してください）</p>
          )}
        </div>
      )}

      <MapView
        markers={homeMarkers}
        clusteredMarkers={markers}
        selectedId={selectedId ?? undefined}
        onMarkerClick={setSelectedId}
        focusPosition={focusPosition}
        focusZoom={14}
        zoom={9}
        heightClassName="h-[32rem]"
      />

      <div className="border border-black/10 dark:border-white/10 rounded-lg p-4">
        {!selectedSite && (
          <p className="text-sm text-black/50 dark:text-white/50">
            地図のピンをクリックすると、ここに簡易情報が表示されます（クラスタ表示の丸い数字はズームすると個別ピンに分かれます）。
          </p>
        )}
        {selectedSite && (
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="font-semibold text-base">
                {selectedSite.name}
                {selectedSite.napCampRating != null && (
                  <span className="text-sm text-amber-600 dark:text-amber-400 ml-2">
                    {ratingLabel(selectedSite.napCampRating)}
                    <span className="text-xs text-black/40 dark:text-white/40 ml-1">
                      ({selectedSite.napCampReviewCount ?? 0}件)
                    </span>
                  </span>
                )}
              </div>
              <div className="text-xs text-black/60 dark:text-white/60 mt-0.5">
                {selectedSite.prefecture} {selectedSite.address}
              </div>
              {selectedSite.tags && (
                <div className="flex flex-wrap gap-1 mt-2">
                  {selectedSite.tags.split(",").map((t) => (
                    <span key={t} className="text-xs bg-black/5 dark:bg-white/10 rounded-full px-2 py-0.5">
                      {t}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div className="flex flex-col items-end gap-1 text-sm">
              <div>利用料(1泊): {formatYen(selectedSite.pricePerNight)}</div>
              {selectedEstimate && (
                <div className="text-xs text-black/50 dark:text-white/50">
                  概算片道{formatKm(selectedEstimate.oneWayKm)} ／ 往復概算費用 {formatYen(selectedEstimate.totalYen)}
                </div>
              )}
              <Link
                href={`/campsites/${selectedSite.id}`}
                className="mt-1 text-sm border border-black/20 dark:border-white/20 rounded px-3 py-1.5 hover:bg-black/[.03] dark:hover:bg-white/[.05]"
              >
                詳細を見る（正確なルート・料金・天気）→
              </Link>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function AddCampSiteForm({ onCreated }: { onCreated: (site: CampSite) => void }) {
  const [name, setName] = useState("");
  const [prefecture, setPrefecture] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [pricePerNight, setPricePerNight] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!name || Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      setError("名前・緯度・経度は必須です");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/campsites", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          prefecture: prefecture || null,
          lat: latNum,
          lng: lngNum,
          pricePerNight: pricePerNight ? Number(pricePerNight) : null,
        }),
      });
      if (!res.ok) throw new Error("作成に失敗しました");
      const site: CampSite = await res.json();
      onCreated(site);
    } catch (err) {
      setError(err instanceof Error ? err.message : "作成に失敗しました");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="border border-black/10 dark:border-white/10 rounded-lg p-4 flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-3">
        <Field label="名前 *"><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></Field>
        <Field label="都道府県"><input className="input" value={prefecture} onChange={(e) => setPrefecture(e.target.value)} /></Field>
        <Field label="緯度 *"><input className="input" value={lat} onChange={(e) => setLat(e.target.value)} placeholder="35.6812" /></Field>
        <Field label="経度 *"><input className="input" value={lng} onChange={(e) => setLng(e.target.value)} placeholder="139.7671" /></Field>
        <Field label="利用料(1泊/円)"><input className="input" value={pricePerNight} onChange={(e) => setPricePerNight(e.target.value)} /></Field>
      </div>
      {error && <p className="text-xs text-red-500">{error}</p>}
      <button type="submit" disabled={submitting} className="self-start text-sm border border-black/20 dark:border-white/20 rounded px-3 py-1.5">
        {submitting ? "追加中..." : "追加する"}
      </button>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <span className="text-black/60 dark:text-white/60">{label}</span>
      {children}
    </label>
  );
}
