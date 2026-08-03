"use client";

import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, useMapEvents } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import L from "leaflet";
import { useEffect, useMemo } from "react";

// Leafletのデフォルトマーカー画像がバンドラー環境で解決できない問題への対処
const defaultIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

// マイホームは他のキャンプ場ピンと明確に区別できるよう、家アイコン付きの専用マーカーにする
const homeIcon = L.divIcon({
  html: `
    <div style="display:flex;flex-direction:column;align-items:center;filter:drop-shadow(0 2px 3px rgba(0,0,0,.45));">
      <div style="background:#dc2626;color:#fff;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font-size:18px;border:3px solid #fff;">🏠</div>
      <div style="width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:10px solid #dc2626;margin-top:-3px;"></div>
    </div>
  `,
  className: "",
  iconSize: [34, 44],
  iconAnchor: [17, 44],
  popupAnchor: [0, -44],
});

const selectedIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [30, 49],
  iconAnchor: [15, 49],
  popupAnchor: [1, -34],
  shadowSize: [49, 49],
  className: "hue-rotate-180",
});

export type MapMarker = {
  id: string;
  lat: number;
  lng: number;
  label: string;
  isHome?: boolean;
};

function ClickHandler({ onClick }: { onClick: (lat: number, lng: number) => void }) {
  useMapEvents({
    click(e) {
      onClick(e.latlng.lat, e.latlng.lng);
    },
  });
  return null;
}

// focusPositionが変わるたびに、その地点へ地図を移動させる
function FlyToHandler({ position, zoom }: { position: [number, number]; zoom?: number }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo(position, zoom ?? Math.max(map.getZoom(), 13));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [position[0], position[1]]);
  return null;
}

export default function MapView({
  markers,
  clusteredMarkers,
  selectedId,
  onMarkerClick,
  routeGeometry,
  highwaySegment,
  center,
  zoom = 8,
  heightClassName = "h-96",
  onMapClick,
  focusPosition,
  focusZoom,
}: {
  /** クラスタリングしない少数マーカー（自宅・詳細ページの目的地など） */
  markers?: MapMarker[];
  /** 大量件数向け。近接するピンは自動でクラスタ化される */
  clusteredMarkers?: MapMarker[];
  selectedId?: string;
  onMarkerClick?: (id: string) => void;
  routeGeometry?: [number, number][];
  /** routeGeometry中の高速道路区間([開始index, 終了index])。指定するとその区間だけ緑色で描画する */
  highwaySegment?: [number, number];
  center?: [number, number];
  zoom?: number;
  heightClassName?: string;
  onMapClick?: (lat: number, lng: number) => void;
  /** 値が変わるたびに地図をこの地点へ移動させる（例: 一覧からピンを選択したとき） */
  focusPosition?: [number, number];
  focusZoom?: number;
}) {
  const allMarkers = [...(markers ?? []), ...(clusteredMarkers ?? [])];

  const resolvedCenter = useMemo<[number, number]>(() => {
    if (center) return center;
    if (allMarkers.length > 0) return [allMarkers[0].lat, allMarkers[0].lng];
    return [35.6812, 139.7671];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center, markers, clusteredMarkers]);

  return (
    <div className={`${heightClassName} w-full rounded-lg overflow-hidden border border-black/10 dark:border-white/10`}>
      <MapContainer
        center={resolvedCenter}
        zoom={zoom}
        scrollWheelZoom
        style={{ height: "100%", width: "100%" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        {(markers ?? []).map((m) => (
          <Marker
            key={m.id}
            position={[m.lat, m.lng]}
            icon={m.isHome ? homeIcon : m.id === selectedId ? selectedIcon : defaultIcon}
            zIndexOffset={m.isHome ? 1000 : 0}
            eventHandlers={onMarkerClick ? { click: () => onMarkerClick(m.id) } : undefined}
          >
            <Popup>{m.label}</Popup>
          </Marker>
        ))}

        {clusteredMarkers && clusteredMarkers.length > 0 && (
          <MarkerClusterGroup chunkedLoading maxClusterRadius={50}>
            {clusteredMarkers.map((m) => (
              <Marker
                key={m.id}
                position={[m.lat, m.lng]}
                icon={m.id === selectedId ? selectedIcon : defaultIcon}
                eventHandlers={onMarkerClick ? { click: () => onMarkerClick(m.id) } : undefined}
              >
                <Popup>{m.label}</Popup>
              </Marker>
            ))}
          </MarkerClusterGroup>
        )}

        {routeGeometry && routeGeometry.length > 1 && (
          <Polyline positions={routeGeometry} pathOptions={{ color: "#2563eb", weight: 4 }} />
        )}
        {routeGeometry &&
          highwaySegment &&
          highwaySegment[1] > highwaySegment[0] && (
            <Polyline
              positions={routeGeometry.slice(highwaySegment[0], highwaySegment[1] + 1)}
              pathOptions={{ color: "#16a34a", weight: 5 }}
            />
          )}
        {onMapClick && <ClickHandler onClick={onMapClick} />}
        {focusPosition && <FlyToHandler position={focusPosition} zoom={focusZoom} />}
      </MapContainer>
    </div>
  );
}
