"use client";

import dynamic from "next/dynamic";

// Leafletはwindow/documentに依存するためSSRを無効化して読み込む
const MapView = dynamic(() => import("./MapView"), {
  ssr: false,
  loading: () => (
    <div className="h-96 w-full rounded-lg border border-black/10 dark:border-white/10 flex items-center justify-center text-sm text-black/50 dark:text-white/50">
      地図を読み込み中...
    </div>
  ),
});

export default MapView;
export type { MapMarker } from "./MapView";
