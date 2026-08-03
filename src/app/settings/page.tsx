"use client";

import { useEffect, useState } from "react";
import MapView from "@/components/MapViewLoader";
import type { Settings } from "@/lib/types";

export default function SettingsPage() {
  const [form, setForm] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(setForm);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setSaved(false);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      setForm(await res.json());
      setSaved(true);
    } finally {
      setSaving(false);
    }
  }

  if (!form) return <p className="text-sm text-black/50">読み込み中...</p>;

  return (
    <div className="flex flex-col gap-6 max-w-xl">
      <div>
        <h1 className="text-xl font-bold mb-1">設定</h1>
        <p className="text-sm text-black/60 dark:text-white/60">
          マイホーム（デフォルト出発地）、燃費、ガソリン単価を設定します。
        </p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <Field label="マイホーム名">
          <input className="input" value={form.homeName} onChange={(e) => setForm({ ...form, homeName: e.target.value })} />
        </Field>
        <Field label="住所（メモ用・任意）">
          <input className="input" value={form.homeAddress} onChange={(e) => setForm({ ...form, homeAddress: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="緯度">
            <input
              className="input"
              value={form.homeLat}
              onChange={(e) => setForm({ ...form, homeLat: Number(e.target.value) })}
            />
          </Field>
          <Field label="経度">
            <input
              className="input"
              value={form.homeLng}
              onChange={(e) => setForm({ ...form, homeLng: Number(e.target.value) })}
            />
          </Field>
        </div>

        <div>
          <div className="text-xs text-black/60 dark:text-white/60 mb-1">
            地図をクリックしてマイホームの位置を設定できます
          </div>
          <MapView
            markers={[{ id: "home", lat: form.homeLat, lng: form.homeLng, label: form.homeName, isHome: true }]}
            center={[form.homeLat, form.homeLng]}
            zoom={12}
            heightClassName="h-72"
            onMapClick={(lat, lng) => setForm({ ...form, homeLat: lat, homeLng: lng })}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <Field label="燃費 (km/L)">
            <input
              className="input"
              value={form.fuelEfficiency}
              onChange={(e) => setForm({ ...form, fuelEfficiency: Number(e.target.value) })}
            />
          </Field>
          <Field label="ガソリン単価 (円/L)">
            <input
              className="input"
              value={form.fuelPrice}
              onChange={(e) => setForm({ ...form, fuelPrice: Number(e.target.value) })}
            />
          </Field>
        </div>

        <div className="flex items-center gap-3">
          <button type="submit" disabled={saving} className="border border-black/20 dark:border-white/20 rounded px-4 py-1.5 text-sm">
            {saving ? "保存中..." : "保存する"}
          </button>
          {saved && <span className="text-xs text-green-600">保存しました</span>}
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-black/60 dark:text-white/60 text-xs">{label}</span>
      {children}
    </label>
  );
}
