import type { TollCalcResult } from "@/lib/types";

export function formatYen(n: number | null | undefined): string {
  if (n == null) return "-";
  return `${Math.round(n).toLocaleString("ja-JP")}円`;
}

export function formatMinutes(min: number): string {
  const total = Math.round(min);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m}分`;
  return `${h}時間${m}分`;
}

export function formatKm(km: number): string {
  return `${km.toFixed(1)}km`;
}

// ICの乗り降り区間を文章として説明するテキストを生成する
export function describeRoute(toll: TollCalcResult): string {
  if (!toll.useHighway) {
    return "高速道路を利用しない設定です。一般道のみで向かいます。";
  }
  if (toll.source === "no-ic-found") {
    return "出発地・目的地の近くに登録済みの高速ICが見つかりませんでした。一般道メインのルートと考えられます。";
  }
  if (!toll.fromIc || !toll.toIc) {
    return "IC情報を取得できませんでした。";
  }
  if (toll.fromIc.id === toll.toIc.id) {
    return `${toll.fromIc.name}（${toll.fromIc.routeName}）付近が最寄りの高速ICですが、乗り降りが同一ICのため高速はほぼ使わないルートです。`;
  }
  return (
    `${toll.fromIc.name}（${toll.fromIc.routeName}）で高速に乗り、` +
    `${toll.toIc.name}（${toll.toIc.routeName}）で降ります。` +
    `（${toll.fromIc.name}まで出発地から約${toll.fromIc.distanceFromPointKm}km、` +
    `${toll.toIc.name}からキャンプ場まで約${toll.toIc.distanceFromPointKm}kmは一般道走行）`
  );
}
