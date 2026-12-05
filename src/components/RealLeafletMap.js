// src/components/RealLeafletMap.js
import React, { useMemo, useRef, useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { ORDER_STATUS } from '../models/OrderModel';
import { COLORS } from '../utils/theme';

export const RealLeafletMap = ({
  mode = 'tracking', // 'tracking' | 'picker'
  isPickup = false,
  flat = false,
  storeCoords = { lat: -7.1592, lng: -78.5146 },
  homeCoords = { lat: -7.1538, lng: -78.5082 },
  orderStatus = ORDER_STATUS.EN_ATENCION,
  onPickLocation,
  onArrived,
  height = 280,
}) => {
  const webviewRef = useRef(null);
  const initialStatusRef = useRef(orderStatus);
  initialStatusRef.current = orderStatus;

  // Sincroniza el cambio de estado sin recargar el WebView (tanto Delivery como Recojo)
  useEffect(() => {
    if (webviewRef.current && mode === 'tracking') {
      webviewRef.current.injectJavaScript(
        `if (window.setOrderStatus) { window.setOrderStatus("${orderStatus}"); } true;`
      );
    }
  }, [orderStatus, mode]);

  const htmlContent = useMemo(() => {
    const initialStatus = initialStatusRef.current;
    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
        <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css" />
        <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
        <style>
          * { margin: 0; padding: 0; box-sizing: border-box; }
          html, body, #map { width: 100%; height: 100%; background: #E2E8F0; font-family: sans-serif; }
          .pin-wrapper {
            display: flex;
            flex-direction: column;
            align-items: center;
          }
          .pin-label {
            background: rgba(15, 23, 42, 0.92);
            color: #FFFFFF;
            font-size: 9px;
            font-weight: 900;
            padding: 2px 6px;
            border-radius: 5px;
            white-space: nowrap;
            margin-bottom: 3px;
            border: 1px solid rgba(255, 255, 255, 0.35);
            box-shadow: 0 2px 4px rgba(0,0,0,0.25);
          }
          .pin-label-store {
            background: #0033A0;
            color: #FFD100;
            border-color: #FFD100;
          }
          .svg-pin {
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 50%;
            box-shadow: 0 4px 12px rgba(0, 31, 102, 0.38);
          }
          .store-pin {
            width: 38px; height: 38px;
            background: #FFD100;
            border: 2.5px solid #0033A0;
            color: #0033A0;
            font-weight: 900;
            font-size: 10px;
            letter-spacing: -0.4px;
          }
          .home-pin {
            width: 38px; height: 38px;
            background: #FFD100;
            border: 2.5px solid #0033A0;
          }
          .moto-pin {
            width: 42px; height: 42px;
            background: #0033A0;
            border: 2.5px solid #FFD100;
            animation: radarPulse 1.6s infinite;
          }
          @keyframes radarPulse {
            0% { box-shadow: 0 0 0 0 rgba(0, 51, 160, 0.65); }
            70% { box-shadow: 0 0 0 14px rgba(0, 51, 160, 0); }
            100% { box-shadow: 0 0 0 0 rgba(0, 51, 160, 0); }
          }
          .telemetry-bar {
            position: absolute;
            bottom: ${flat ? 28 : 10}px; left: 10px; right: 10px;
            z-index: 999;
            background: rgba(15, 23, 42, 0.9);
            color: #FFFFFF;
            padding: 8px 12px;
            border-radius: 10px;
            font-size: 11px;
            font-weight: 700;
            display: flex;
            justify-content: space-between;
            align-items: center;
            border: 1px solid rgba(255, 209, 0, 0.35);
          }
          .telemetry-badge {
            background: #FFD100;
            color: #0033A0;
            padding: 2px 7px;
            border-radius: 5px;
            font-weight: 900;
            font-size: 10px;
          }
        </style>
      </head>
      <body>
        <div id="map"></div>
        <div class="telemetry-bar">
          <span id="status-label">Cargando mapa...</span>
          <span class="telemetry-badge" id="dist-label" style="display:none;"></span>
        </div>

        <script>
          const isPickup = ${isPickup ? 'true' : 'false'};
          const store = { lat: ${storeCoords.lat}, lng: ${storeCoords.lng} };
          let home = { lat: ${homeCoords.lat}, lng: ${homeCoords.lng} };
          const mode = "${mode}";
          let currentStatus = "${initialStatus}";
          let currentPathPoints = [];

          const map = L.map('map', { zoomControl: false }).setView([store.lat, store.lng], 15);
          L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '© OpenStreetMap contributors'
          }).addTo(map);

          const houseSvg = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0033A0" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>';
          const motoSvg = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#FFD100" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="18.5" cy="17.5" r="3.5"/><path d="M15 6h3l3 7h-5l-2-5H9l-3 6h6"/><path d="M12 6V4H9"/></svg>';

          const storeIcon = L.divIcon({
            className: '',
            html: '<div class="pin-wrapper"><span class="pin-label pin-label-store">Tienda Mass</span><div class="svg-pin store-pin">Mass</div></div>',
            iconSize: [68, 56],
            iconAnchor: [34, 37]
          });
          const homeIcon = L.divIcon({
            className: '',
            html: '<div class="pin-wrapper"><span class="pin-label">Entrega</span><div class="svg-pin home-pin">' + houseSvg + '</div></div>',
            iconSize: [56, 56],
            iconAnchor: [28, 37]
          });
          const motoIcon = L.divIcon({
            className: '',
            html: '<div class="svg-pin moto-pin">' + motoSvg + '</div>',
            iconSize: [42, 42],
            iconAnchor: [21, 21]
          });
          const motoArrivedIcon = L.divIcon({
            className: '',
            html: '<div class="svg-pin moto-pin" style="border-color:#10B981;">' + motoSvg + '</div>',
            iconSize: [42, 42],
            iconAnchor: [21, 21]
          });

          const storeMarker = L.marker([store.lat, store.lng], { icon: storeIcon }).addTo(map);
          let homeMarker = null;
          if (!isPickup) {
            homeMarker = L.marker([home.lat, home.lng], { icon: homeIcon }).addTo(map);
          }

          let routePolyline = null;
          let motoMarker = null;
          let animInterval = null;

          function interpolateRoute(coords, steps) {
            if (coords.length < 2) return coords;
            const out = [];
            for (let i = 0; i < coords.length - 1; i++) {
              const a = coords[i];
              const b = coords[i + 1];
              const sub = Math.max(4, Math.floor(steps / (coords.length - 1)));
              for (let s = 0; s < sub; s++) {
                const t = s / sub;
                out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
              }
            }
            out.push(coords[coords.length - 1]);
            return out;
          }

          function getPickupStatusText(st) {
            if (st === 'CANCELADO') return 'Pedido cancelado';
            if (st === 'FINALIZADO') return 'Entregado en tienda';
            if (st === 'EN_ATENCION') return '¡Listo para recoger en tienda!';
            return 'Armando tu pedido en tienda';
          }

          function applyStatusBehavior(statusToApply) {
            currentStatus = statusToApply;
            const statusEl = document.getElementById('status-label');

            if (isPickup) {
              if (statusEl) statusEl.innerText = getPickupStatusText(currentStatus);
              return;
            }
            if (mode === 'picker' || currentPathPoints.length === 0 || !motoMarker) return;

            if (animInterval) {
              clearInterval(animInterval);
              animInterval = null;
            }

            const startPoint = currentPathPoints[0];
            const endPoint = currentPathPoints[currentPathPoints.length - 1];

            if (currentStatus === 'CANCELADO') {
              motoMarker.setIcon(motoIcon);
              motoMarker.setLatLng(startPoint);
              if (statusEl) statusEl.innerText = 'Pedido cancelado';
              return;
            }

            if (currentStatus === 'FINALIZADO') {
              motoMarker.setIcon(motoArrivedIcon);
              motoMarker.setLatLng(endPoint);
              if (statusEl) statusEl.innerText = 'Pedido entregado';
              return;
            }

            if (currentStatus === 'PENDIENTE') {
              motoMarker.setIcon(motoIcon);
              motoMarker.setLatLng(startPoint);
              if (statusEl) statusEl.innerText = 'Armando tu pedido en tienda';
              return;
            }

            // EN_ATENCION: Inicia recorrido animado de la moto hacia la dirección
            motoMarker.setIcon(motoIcon);
            let idx = 0;
            animInterval = setInterval(() => {
              if (idx < currentPathPoints.length) {
                motoMarker.setLatLng(currentPathPoints[idx]);
                const pct = Math.round((idx / (currentPathPoints.length - 1)) * 100);
                if (statusEl) statusEl.innerText = 'En camino (' + pct + '%)';
                idx++;
              } else {
                clearInterval(animInterval);
                animInterval = null;
                motoMarker.setIcon(motoArrivedIcon);
                motoMarker.setLatLng(endPoint);
                if (statusEl) statusEl.innerText = 'Motorizado afuera • Da tu clave';
                if (window.ReactNativeWebView) {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'ARRIVED' }));
                }
              }
            }, 180);
          }

          window.setOrderStatus = function(newStatus) {
            if (newStatus === 'FINALIZADO') {
              applyStatusBehavior('FINALIZADO');
              return;
            }
            if (currentStatus === 'FINALIZADO') return;
            applyStatusBehavior(newStatus);
          };

          async function drawRealOSRMRoute() {
            if (isPickup) {
              map.setView([store.lat, store.lng], 16);
              const statusEl = document.getElementById('status-label');
              const distEl = document.getElementById('dist-label');
              if (statusEl) statusEl.innerText = getPickupStatusText(currentStatus);
              if (distEl) {
                distEl.innerText = 'Recojo en tienda';
                distEl.style.display = 'inline-block';
              }
              return;
            }

            if (routePolyline) map.removeLayer(routePolyline);
            if (motoMarker) map.removeLayer(motoMarker);
            if (animInterval) clearInterval(animInterval);

            let pathPoints = [];
            try {
              const res = await fetch('https://router.project-osrm.org/route/v1/driving/' + store.lng + ',' + store.lat + ';' + home.lng + ',' + home.lat + '?overview=full&geometries=geojson');
              const data = await res.json();
              if (data.routes && data.routes.length > 0) {
                const rawCoords = data.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
                pathPoints = interpolateRoute(rawCoords, 70);
                const meters = Math.round(data.routes[0].distance);
                const distEl = document.getElementById('dist-label');
                if (distEl) {
                  distEl.innerText = meters + ' m';
                  distEl.style.display = 'inline-block';
                }
              } else {
                throw new Error('Fallback');
              }
            } catch (err) {
              pathPoints = interpolateRoute([[store.lat, store.lng], [home.lat, home.lng]], 45);
              const distEl = document.getElementById('dist-label');
              if (distEl) {
                distEl.innerText = 'En ruta';
                distEl.style.display = 'inline-block';
              }
            }

            pathPoints[0] = [store.lat, store.lng];
            pathPoints[pathPoints.length - 1] = [home.lat, home.lng];
            currentPathPoints = pathPoints;

            routePolyline = L.polyline(pathPoints, { color: '#0033A0', weight: 5, opacity: 0.88 }).addTo(map);
            map.fitBounds(routePolyline.getBounds(), { padding: [44, 44] });

            if (mode === 'picker') {
              const statusEl = document.getElementById('status-label');
              if (statusEl) statusEl.innerText = 'Toca el mapa para marcar tu dirección';
              return;
            }

            const initialPoint = currentStatus === 'FINALIZADO' ? pathPoints[pathPoints.length - 1] : pathPoints[0];
            motoMarker = L.marker(initialPoint, {
              icon: currentStatus === 'FINALIZADO' ? motoArrivedIcon : motoIcon,
              zIndexOffset: 1000
            }).addTo(map);
            applyStatusBehavior(currentStatus);
          }

          if (mode === 'picker') {
            map.on('click', function(e) {
              home = { lat: e.latlng.lat, lng: e.latlng.lng };
              if (homeMarker) homeMarker.setLatLng([home.lat, home.lng]);
              drawRealOSRMRoute();
              if (window.ReactNativeWebView) {
                window.ReactNativeWebView.postMessage(JSON.stringify(home));
              }
            });
          }

          drawRealOSRMRoute();
        </script>
      </body>
      </html>
    `;
  }, [mode, isPickup, flat, storeCoords.lat, storeCoords.lng, homeCoords.lat, homeCoords.lng]);

  return (
    <View style={[styles.container, flat && styles.containerFlat, { height }]}>
      <WebView
        ref={webviewRef}
        originWhitelist={['*']}
        source={{ html: htmlContent }}
        style={styles.webview}
        javaScriptEnabled={true}
        domStorageEnabled={true}
        onMessage={event => {
          try {
            const data = JSON.parse(event.nativeEvent.data);
            if (data.type === 'ARRIVED') {
              if (onArrived) onArrived();
            } else if (onPickLocation) {
              onPickLocation(data);
            }
          } catch (e) {}
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    width: '100%',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: '#E2E8F0',
  },
  containerFlat: {
    borderRadius: 0,
    borderWidth: 0,
  },
  webview: {
    flex: 1,
  },
});
