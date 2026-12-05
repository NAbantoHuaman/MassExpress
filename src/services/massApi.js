// src/services/massApi.js
// Cliente HTTP con descubrimiento paralelo de IP LAN (Expo Go / Emulador Android / Localhost),
// sincronización en vivo hacia el Backend API REST (Node.js)
// y respaldo hacia SQLite local (expo-sqlite) cuando opera sin servidor.

import { Platform, NativeModules } from 'react-native';
import { PUBLIC_API_URL } from './publicApiUrl';

const normalizeApiUrl = rawUrl => {
  const clean = String(rawUrl || '').trim().replace(/\/+$/, '');
  if (!clean) return '';
  return clean.endsWith('/api') ? clean : `${clean}/api`;
};

const extractHostFromUri = rawUri => {
  if (!rawUri || typeof rawUri !== 'string') return null;
  const match = rawUri.match(/^(?:https?|exps?|wss?):\/\/([^/:?#]+)/i);
  if (match && match[1]) {
    return match[1];
  }
  const bareMatch = rawUri.match(/^(\d{1,3}(?:\.\d{1,3}){3})(?::\d+)?/);
  return bareMatch ? bareMatch[1] : null;
};

const detectCandidateUrls = () => {
  const urls = [];
  const publicUrl = normalizeApiUrl(PUBLIC_API_URL);
  if (publicUrl && /^https?:\/\//i.test(publicUrl)) {
    urls.push(publicUrl);
  }

  const hosts = [];
  const pushHost = h => {
    if (h && typeof h === 'string' && h !== 'localhost' && h !== '127.0.0.1') {
      hosts.push(h.trim());
    }
  };

  try {
    pushHost(extractHostFromUri(NativeModules?.SourceCode?.scriptURL));
  } catch (_) {}

  try {
    const expConst =
      globalThis?.expo?.modules?.ExponentConstants || NativeModules?.ExponentConstants;
    if (expConst) {
      pushHost(extractHostFromUri(expConst.experienceUrl));
      pushHost(extractHostFromUri(expConst.linkingUri));
      pushHost(extractHostFromUri(expConst.debuggerHost));
      pushHost(extractHostFromUri(expConst.manifest?.debuggerHost));
      pushHost(extractHostFromUri(expConst.manifest2?.extra?.expoGo?.debuggerHost));
    }
  } catch (_) {}

  // Respaldo de red local LAN donde corre Node.js cuando Metro Bridgeless oculta scriptURL
  pushHost('192.168.1.46');

  if (Platform.OS === 'android') {
    hosts.push('10.0.2.2');
  }
  hosts.push('localhost');
  hosts.push('127.0.0.1');

  for (const h of hosts) {
    urls.push(`http://${h}:3000/api`);
  }
  return [...new Set(urls)];
};

const CANDIDATE_URLS = detectCandidateUrls();
let apiBaseUrl = CANDIDATE_URLS[0] || 'http://192.168.1.46:3000/api';
let manualOverride = false;
let hasDiscoveredHealthy = false;
let authToken = null;

export const setApiBaseUrl = url => {
  if (url && typeof url === 'string') {
    const clean = url.trim().replace(/\/+$/, '');
    if (clean) {
      apiBaseUrl = clean.endsWith('/api') ? clean : `${clean}/api`;
      manualOverride = true;
      hasDiscoveredHealthy = false;
    }
  }
};

export const resetApiBaseUrlAuto = () => {
  manualOverride = false;
  hasDiscoveredHealthy = false;
  apiBaseUrl = CANDIDATE_URLS[0] || 'http://192.168.1.46:3000/api';
};

export const getApiBaseUrl = () => apiBaseUrl;

export const getDiscoveredHostLabel = () =>
  String(apiBaseUrl || '')
    .replace(/^https?:\/\//i, '')
    .replace(/\/api\/?$/i, '');

export const setAuthToken = token => {
  authToken = token || null;
};

const fetchFromBase = async (baseUrl, path, options = {}, timeoutMs = 6000) => {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const headers = {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-cache',
      Pragma: 'no-cache',
      'ngrok-skip-browser-warning': 'true',
      'bypass-tunnel-reminder': 'true',
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
      ...(options.headers || {}),
    };

    const res = await fetch(`${baseUrl}${path}`, {
      ...options,
      cache: 'no-store',
      headers,
      ...(controller ? { signal: controller.signal } : {}),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data?.error || `HTTP ${res.status}`);
      err.status = res.status;
      err.isHttpError = true;
      throw err;
    }
    return data;
  } finally {
    if (timer) clearTimeout(timer);
  }
};

const fetchWithTimeout = async (path, options = {}, timeoutMs = 6000) =>
  fetchFromBase(apiBaseUrl, path, options, timeoutMs);

export const apiCheckHealth = async () => {
  // Si ya hay conexión validada o URL manual configurada, comprobar primero esa base activa
  if (hasDiscoveredHealthy || manualOverride) {
    try {
      const current = await fetchFromBase(apiBaseUrl, '/health', { method: 'GET' }, 3000);
      if (current?.ok) {
        hasDiscoveredHealthy = true;
        return true;
      }
    } catch (_) {}

    if (manualOverride) {
      hasDiscoveredHealthy = false;
      return false;
    }
  }

  // Sondear todos los candidatos en paralelo; el más rápido (LAN/emulador o Cloudflare) gana
  const candidates = detectCandidateUrls();
  if (candidates.length === 0) {
    hasDiscoveredHealthy = false;
    return false;
  }

  try {
    const winner = await Promise.any(
      candidates.map(async candidate => {
        const probe = await fetchFromBase(candidate, '/health', { method: 'GET' }, 3500);
        if (probe?.ok) return candidate;
        throw new Error('unhealthy');
      })
    );
    if (winner) {
      apiBaseUrl = winner;
      hasDiscoveredHealthy = true;
      return true;
    }
  } catch (_) {}

  hasDiscoveredHealthy = false;
  return false;
};

export const isApiDiscovered = () => hasDiscoveredHealthy;

export const ensureApiConnection = async () => {
  if (hasDiscoveredHealthy) return true;
  return apiCheckHealth();
};

export const apiSyncState = async (sedeId, sinceRev = null) => {
  const params = [];
  if (sedeId) params.push(`sedeId=${encodeURIComponent(sedeId)}`);
  if (sinceRev !== null && sinceRev !== undefined) {
    params.push(`sinceRev=${encodeURIComponent(String(sinceRev))}`);
  }
  params.push(`_t=${Date.now()}`);
  const qs = `?${params.join('&')}`;
  return fetchWithTimeout(`/sync${qs}`, { method: 'GET' }, 8000);
};

export const apiLogin = async ({ telefono, password }) =>
  fetchWithTimeout('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ telefono, password }),
  });

export const apiRegister = async payload =>
  fetchWithTimeout('/auth/register', {
    method: 'POST',
    body: JSON.stringify(payload),
  });

export const apiGetNearbyStores = async (lat, lng) =>
  fetchWithTimeout(`/sedes/cercanas?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`, {
    method: 'GET',
  });

export const apiToggleStoreStatus = async (idSede, { pausada, motivoPausa }) =>
  fetchWithTimeout(`/sedes/${encodeURIComponent(idSede)}/estado`, {
    method: 'PUT',
    body: JSON.stringify({ pausada, motivoPausa }),
  });

export const apiGetStoreInventory = async idSede =>
  fetchWithTimeout(`/inventario/${encodeURIComponent(idSede)}`, {
    method: 'GET',
  });

export const apiUpdateStoreStock = async (idSede, idProducto, payload) =>
  fetchWithTimeout(
    `/inventario/${encodeURIComponent(idSede)}/${encodeURIComponent(idProducto)}`,
    {
      method: 'PUT',
      body: JSON.stringify(payload),
    }
  );

export const apiProcessOrder = async orderPayload =>
  fetchWithTimeout('/pedidos/procesar', {
    method: 'POST',
    body: JSON.stringify(orderPayload),
  });

export const apiUpdatePicking = async (orderId, { checkedItems, marcarListo }) =>
  fetchWithTimeout(`/pedidos/${encodeURIComponent(orderId)}/alistamiento`, {
    method: 'PUT',
    body: JSON.stringify({ checkedItems, marcarListo }),
  });

export const apiDeliverOrderWithPin = async (orderId, codigoPin) =>
  fetchWithTimeout(`/pedidos/${encodeURIComponent(orderId)}/entregar`, {
    method: 'PUT',
    body: JSON.stringify({ codigoPin }),
  });

export const apiUpdateOrderDetails = async (orderId, payload) =>
  fetchWithTimeout(`/pedidos/${encodeURIComponent(orderId)}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });

export const apiGetDailySummary = async sedeId => {
  const qs = sedeId ? `?sedeId=${encodeURIComponent(sedeId)}` : '';
  return fetchWithTimeout(`/reportes/resumen-dia${qs}`, { method: 'GET' });
};
