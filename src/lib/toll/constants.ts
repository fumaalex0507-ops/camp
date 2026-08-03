// NEXCO普通車の全国平均的な対距離料金水準に基づくフォールバック単価。
// マスタに区間が存在しない場合（都市高速接続部など）のみ使用する概算値。
// 実際の料金とはズレる可能性があるため、検証モードで必ず「概算」である旨を明示すること。
export const FALLBACK_YEN_PER_KM = 24.6;
export const FALLBACK_BASE_FARE_YEN = 150;

// ICが自宅/目的地からこの距離(km)より遠い場合は「近隣IC」とみなさない
export const MAX_IC_SEARCH_RADIUS_KM = 40;

// OSRMの実ルート形状からこの距離(km)以内にあるICを「ルート沿いの候補IC」とみなす。
// この候補群の中から、出発地に最も近いICを入口、目的地に最も近いICを出口として選ぶ
// （selectIcs参照）。OSRMの計算ルートはGoogleマップ等と実際に乗り降りするICが
// ずれることがあるため、単純にルート上で最初/最後に現れるICではなく、出発地・目的地への
// 近さを優先することで、実際の利用実態に近いICを選びやすくしている。
// 閾値を広げすぎると、実際には使わない別路線の近隣ICを誤って候補に含めるリスクがあるため、
// 変更時はテストルートで候補一覧を確認すること。
export const ROUTE_IC_MATCH_THRESHOLD_KM = 3.0;

// 休日割引率（NEXCO ETC休日割引 普通車 30%）
export const HOLIDAY_DISCOUNT_RATE = 0.3;
