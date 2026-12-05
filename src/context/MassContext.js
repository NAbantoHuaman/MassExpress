// src/context/MassContext.js
import React, {
  createContext,
  useContext,
  useReducer,
  useEffect,
  useMemo,
  useRef,
  useCallback,
} from 'react';
import { massReducer, initialState, ACTIONS } from './massReducer';
import {
  ORDER_STATUS,
  SERVICE_TYPES,
  normalizePin4,
  obtenerFechaActualFormateada,
} from '../models/OrderModel';
import { calculateHaversineKm } from '../utils/validators';
import {
  initAndLoadAppState,
  getFallbackAppState,
  dbRegisterUser,
  dbSetActiveSession,
  dbUpdateUserProfile,
  dbUpdateUserLocation,
  dbAddUserAddress,
  dbSetSelectedStore,
  dbSetCustomApiUrl,
  dbSetStorePause,
  dbUpdateProductStock,
  dbUpdateUserAssignedStore,
  dbSyncSnapshotFromServer,
  dbSetCartQty,
  dbReplaceCart,
  dbClearCart,
  dbCreateOrder,
  dbUpdateOrder,
  dbCancelOrder,
} from '../database/massDb';
import {
  apiCheckHealth,
  isApiDiscovered,
  ensureApiConnection,
  apiSyncState,
  apiLogin,
  apiRegister,
  apiGetStoreInventory,
  apiUpdateStoreStock,
  apiProcessOrder,
  apiUpdatePicking,
  apiDeliverOrderWithPin,
  apiUpdateOrderDetails,
  apiToggleStoreStatus,
  setAuthToken,
  getApiBaseUrl,
  getDiscoveredHostLabel,
  setApiBaseUrl,
  resetApiBaseUrlAuto,
} from '../services/massApi';

const MassContext = createContext(null);

export const MassProvider = ({ children }) => {
  const [state, dispatch] = useReducer(massReducer, initialState);
  const cartRef = useRef(state.cart);
  const userRef = useRef(state.user);
  const ordersRef = useRef(state.orders);
  const productsRef = useRef(state.products);
  const selectedStoreRef = useRef(state.selectedStore);
  const syncingRef = useRef(false);
  const consecutiveSyncFailuresRef = useRef(0);
  const apiConnectedRef = useRef(state.apiConnected);
  const lastSyncRevRef = useRef(null);
  const lastSyncSedeRef = useRef('');
  const lastRemoteOrderIdsRef = useRef(new Set());
  const inFlightOrderIdsRef = useRef(new Set());
  const pendingDeliveryPinsRef = useRef(new Map());

  cartRef.current = state.cart;
  userRef.current = state.user;
  ordersRef.current = state.orders;
  productsRef.current = state.products;
  selectedStoreRef.current = state.selectedStore;
  apiConnectedRef.current = state.apiConnected;

  /**
   * Sincronización bidireccional en vivo en 1 solo viaje de red:
   * 1) Descarga el estado consolidado del Backend REST (pedidos, sedes pausadas e inventario).
   * 2) Sube de forma idempotente cualquier orden creada localmente que aún no exista en el Backend.
   * 3) Refleja los cambios en React Context y los espeja en SQLite local (expo-sqlite WAL).
   */
  const refreshOperationalData = useCallback(async targetSedeId => {
    if (syncingRef.current) return { ok: false, busy: true };
    syncingRef.current = true;
    try {
      const activeSede =
        targetSedeId ||
        selectedStoreRef.current?.id ||
        userRef.current?.sedeAsignadaId ||
        'store-caj-1';

      if (!isApiDiscovered()) {
        const isUp = await apiCheckHealth();
        if (!isUp) {
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: false });
          return { ok: false, offline: true };
        }
      }

      const revToSend =
        !targetSedeId && lastSyncSedeRef.current === activeSede ? lastSyncRevRef.current : null;

      let snap;
      try {
        snap = await apiSyncState(activeSede, revToSend);
      } catch (_) {
        const recovered = await apiCheckHealth();
        if (!recovered) {
          throw new Error('offline');
        }
        snap = await apiSyncState(activeSede, null);
      }

      if (!snap?.ok) {
        consecutiveSyncFailuresRef.current += 1;
        if (consecutiveSyncFailuresRef.current >= 2 || !apiConnectedRef.current) {
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: false });
        }
        return { ok: false };
      }

      consecutiveSyncFailuresRef.current = 0;

      const knownRemoteIds = snap.unchanged
        ? lastRemoteOrderIdsRef.current
        : new Set((snap.orders || []).map(o => o.id));

      const unsyncedLocal = (ordersRef.current || []).filter(
        loc =>
          loc?.id &&
          !knownRemoteIds.has(loc.id) &&
          !inFlightOrderIdsRef.current.has(loc.id)
      );

      let replayedDelivery = false;
      if (pendingDeliveryPinsRef.current.size > 0) {
        for (const [pendingId, pendingPin] of [...pendingDeliveryPinsRef.current.entries()]) {
          try {
            const deliveredRes = await apiDeliverOrderWithPin(pendingId, pendingPin);
            if (deliveredRes?.ok) {
              pendingDeliveryPinsRef.current.delete(pendingId);
              replayedDelivery = true;
            }
          } catch (_) {}
        }
      }

      if (
        snap.unchanged &&
        unsyncedLocal.length === 0 &&
        pendingDeliveryPinsRef.current.size === 0 &&
        !replayedDelivery
      ) {
        if (!apiConnectedRef.current) {
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
        }
        return { ok: true, unchanged: true, endpoint: getApiBaseUrl() };
      }

      for (const localOrd of unsyncedLocal) {
        inFlightOrderIdsRef.current.add(localOrd.id);
        try {
          const uploaded = await apiProcessOrder(localOrd);
          if (uploaded?.ok && uploaded.pedido?.id) {
            knownRemoteIds.add(uploaded.pedido.id);
          }
        } catch (_) {
        } finally {
          inFlightOrderIdsRef.current.delete(localOrd.id);
        }
      }

      const finalSnap =
        unsyncedLocal.length > 0 || replayedDelivery ? await apiSyncState(activeSede, null) : snap;
      if (finalSnap?.ok) {
        if (finalSnap.unchanged) {
          if (!apiConnectedRef.current) {
            dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
          }
          return { ok: true, unchanged: true, endpoint: getApiBaseUrl() };
        }
        lastSyncRevRef.current = finalSnap.rev ?? null;
        lastSyncSedeRef.current = activeSede;
        lastRemoteOrderIdsRef.current = new Set((finalSnap.orders || []).map(o => o.id));
        dispatch({
          type: ACTIONS.MERGE_SYNC_SNAPSHOT,
          payload: {
            stores: finalSnap.stores,
            products: finalSnap.products,
            orders: finalSnap.orders,
          },
        });
        dbSyncSnapshotFromServer({
          stores: finalSnap.stores,
          products: finalSnap.products,
          orders: finalSnap.orders,
        }).catch(() => {});
        return { ok: true, endpoint: getApiBaseUrl() };
      }

      return { ok: false };
    } catch (_) {
      consecutiveSyncFailuresRef.current += 1;
      if (consecutiveSyncFailuresRef.current >= 2 || !apiConnectedRef.current) {
        dispatch({ type: ACTIONS.SET_API_STATUS, payload: false });
      }
      return { ok: false };
    } finally {
      syncingRef.current = false;
    }
  }, []);

  // Carga inicial desde SQLite (esquema de 12 tablas + migración + semilla idempotente) + Sync API
  useEffect(() => {
    let mounted = true;

    const bootstrapDatabase = async () => {
      try {
        const dbData = await initAndLoadAppState();
        if (!mounted) return;

        const stores = dbData.stores || [];
        const categories = dbData.categories || [];
        const products = dbData.products || [];
        const drivers = dbData.drivers || [];

        const activeUser = dbData.activeUserUid
          ? dbData.users.find(u => u.uid === dbData.activeUserUid) || null
          : null;
        const selectedStore =
          stores.find(s => s.id === dbData.selectedStoreId) || stores[0] || null;

        userRef.current = activeUser;
        cartRef.current = activeUser ? dbData.cart : {};
        ordersRef.current = dbData.orders || [];
        productsRef.current = products;
        selectedStoreRef.current = selectedStore;

        dispatch({
          type: ACTIONS.HYDRATE_FROM_DB,
          payload: {
            stores,
            categories,
            products,
            drivers,
            users: dbData.users,
            user: activeUser,
            selectedStore,
            cart: activeUser ? dbData.cart : {},
            orders: dbData.orders,
          },
        });

        if (dbData.customApiUrl) {
          setApiBaseUrl(dbData.customApiUrl);
        }
        await refreshOperationalData(selectedStore?.id);
      } catch (err) {
        if (!mounted) return;
        const fallback = getFallbackAppState();
        dispatch({
          type: ACTIONS.HYDRATE_FROM_DB,
          payload: {
            stores: fallback.stores,
            categories: fallback.categories,
            products: fallback.products,
            drivers: fallback.drivers,
            users: fallback.users,
            user: null,
            selectedStore: fallback.selectedStore,
            cart: {},
            orders: fallback.orders,
          },
        });
      }
    };

    bootstrapDatabase();

    return () => {
      mounted = false;
    };
  }, [refreshOperationalData]);

  // Polling ligero incremental cada 1.2s para sincronizar cambios casi al instante
  useEffect(() => {
    if (state.isLoadingInitial) return undefined;
    const timer = setInterval(() => {
      refreshOperationalData().catch(() => {});
    }, 1200);
    return () => clearInterval(timer);
  }, [state.isLoadingInitial, refreshOperationalData]);

  // Calcula dinámicamente las tiendas Mass ordenadas por cercanía GPS (Haversine)
  const storesByDistance = useMemo(() => {
    const coords = state.user?.coords || { lat: -7.1558, lng: -78.5108 };
    return (state.stores || [])
      .map(store => ({
        ...store,
        distanceKm: calculateHaversineKm(coords.lat, coords.lng, store.lat, store.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [state.stores, state.user?.coords]);

  // Calcula el detalle, subtotales y ahorro del carrito actual
  const cartSummary = useMemo(() => {
    let totalCount = 0;
    let subtotal = 0;
    let regularSubtotal = 0;
    const detailedItems = [];

    Object.entries(state.cart).forEach(([productId, qty]) => {
      const product = (state.products || []).find(p => p.id === productId);
      if (product && qty > 0) {
        totalCount += qty;
        subtotal += product.precio * qty;
        regularSubtotal += product.precioRegular * qty;
        detailedItems.push({
          id: product.id,
          sku: product.sku,
          nombre: product.nombre,
          marca: product.marca,
          precio: product.precio,
          precioRegular: product.precioRegular,
          unidad: product.unidad,
          qty,
        });
      }
    });

    const totalSavings = Math.max(0, regularSubtotal - subtotal);

    return { totalCount, subtotal, regularSubtotal, totalSavings, detailedItems };
  }, [state.cart, state.products]);

  // Filtra Mis Pedidos para el cliente activo, manteniendo allOrders completo para Operario y Admin
  const scopedState = useMemo(() => {
    const activeUid = state.user?.uid;
    const activePhone = state.user?.telefono;
    const userOrders = state.orders.filter(order => {
      if (activeUid && order.uid) {
        return order.uid === activeUid;
      }
      return activePhone && order.telefono === activePhone;
    });
    return {
      ...state,
      orders: userOrders,
      allOrders: state.orders,
    };
  }, [state]);

  // Acciones expuestas a las pantallas (actualizan React state al instante y persisten en SQLite + API)
  const loginUser = (payload, passwordForApi = '123456') => {
    const cleanPhone = (payload.telefono || '').trim();
    const matchedUser = state.users.find(u => u.telefono === cleanPhone);
    const activeUid = matchedUser?.uid || payload.uid || `u-${cleanPhone || Date.now()}`;
    cartRef.current = {};
    if (matchedUser) {
      userRef.current = { ...matchedUser, ...payload };
    }
    dispatch({
      type: ACTIONS.SET_USER_SESSION,
      payload: { ...payload, telefono: cleanPhone },
    });
    dbSetActiveSession(activeUid).catch(() => {});

    // Si es personal operativo, sincronizar también la sede asignada como sede activa de consulta
    const staffRole = String(matchedUser?.rol || payload.rol || '').toLowerCase();
    const isStaff =
      staffRole.includes('operario') ||
      staffRole.includes('admin') ||
      staffRole.includes('jefe');
    const targetSedeId = isStaff
      ? matchedUser?.sedeAsignadaId || selectedStoreRef.current?.id
      : selectedStoreRef.current?.id;

    apiLogin({ telefono: cleanPhone, password: passwordForApi })
      .then(res => {
        if (res?.token) {
          setAuthToken(res.token);
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
        }
        return refreshOperationalData(targetSedeId);
      })
      .catch(() => {
        refreshOperationalData(targetSedeId).catch(() => {});
      });
  };

  const registerUser = payload => {
    const now = Date.now();
    const uid = payload.uid || `u-${now}`;
    const defaultCoords = payload.coords || { lat: -7.1558, lng: -78.5108 };
    const initialAddress = {
      id: `dir-${now}`,
      etiqueta: 'Principal',
      direccion: payload.direccion,
      coords: defaultCoords,
      esPrincipal: true,
    };
    const newUserPayload = {
      ...payload,
      uid,
      rol: payload.rol || 'Cliente',
      direccionActual: payload.direccion,
      coords: defaultCoords,
      metodoPagoPreferido: payload.metodoPagoPreferido || 'Yape',
      direcciones: [initialAddress],
    };

    cartRef.current = {};
    userRef.current = newUserPayload;
    dispatch({ type: ACTIONS.REGISTER_USER, payload: newUserPayload });
    dbRegisterUser(newUserPayload).catch(() => {});

    apiRegister(newUserPayload)
      .then(res => {
        if (res?.token) {
          setAuthToken(res.token);
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
        }
      })
      .catch(() => {});
  };

  const logoutUser = () => {
    cartRef.current = {};
    userRef.current = null;
    setAuthToken(null);
    dispatch({ type: ACTIONS.LOGOUT_USER });
    dbSetActiveSession(null).catch(() => {});
  };

  const updateUserLocation = payload => {
    const uid = userRef.current?.uid;
    dispatch({ type: ACTIONS.SET_USER_LOCATION, payload });
    if (uid) {
      dbUpdateUserLocation(uid, payload).catch(() => {});
    }
  };

  const selectStore = store => {
    dispatch({ type: ACTIONS.SELECT_STORE, payload: store });
    if (store?.id) {
      dbSetSelectedStore(store.id).catch(() => {});
      apiGetStoreInventory(store.id)
        .then(res => {
          if (res?.ok && Array.isArray(res.productos)) {
            dispatch({ type: ACTIONS.SYNC_STORE_PRODUCTS, payload: res.productos });
            dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
            dbSyncSnapshotFromServer({ products: res.productos }).catch(() => {});
          }
        })
        .catch(() => {});
    }
  };

  const setStaffAssignedStore = storeId => {
    if (!storeId) return;
    const uid = userRef.current?.uid;
    const targetStore = (state.stores || []).find(s => s.id === storeId);
    dispatch({
      type: ACTIONS.UPDATE_USER_PROFILE,
      payload: { sedeAsignadaId: storeId },
    });
    if (uid) {
      dbUpdateUserAssignedStore(uid, storeId).catch(() => {});
    }
    if (targetStore) {
      selectStore(targetStore);
    }
  };

  const updateCartQty = (productId, delta) => {
    const prod = (productsRef.current || []).find(p => p.id === productId);
    const maxStock = prod && prod.stock !== undefined ? Math.max(0, Number(prod.stock)) : 999;
    const currentQty = cartRef.current[productId] || 0;
    const nextQty = Math.min(maxStock, Math.max(0, currentQty + delta));
    const nextCart = { ...cartRef.current };
    if (nextQty <= 0) {
      delete nextCart[productId];
    } else {
      nextCart[productId] = nextQty;
    }
    cartRef.current = nextCart;
    dispatch({ type: ACTIONS.UPDATE_CART_QTY, payload: { productId, delta } });
    dbSetCartQty(productId, nextQty).catch(() => {});
  };

  const reorderItems = items => {
    const newCart = {};
    (items || []).forEach(item => {
      const prod = (productsRef.current || []).find(p => p.id === item.id);
      const avail = prod ? Math.max(0, Number(prod.stock ?? 0)) : item.qty;
      const validQty = Math.min(avail, Number(item.qty || 0));
      if (item.id && validQty > 0) {
        newCart[item.id] = validQty;
      }
    });
    cartRef.current = newCart;
    dispatch({ type: ACTIONS.SET_CART_ITEMS, payload: newCart });
    dbReplaceCart(newCart).catch(() => {});
  };

  const clearCart = () => {
    cartRef.current = {};
    dispatch({ type: ACTIONS.CLEAR_CART });
    dbClearCart().catch(() => {});
  };

  const createOrder = newOrder => {
    const orderWithOwner = {
      ...newOrder,
      uid: newOrder.uid || userRef.current?.uid || null,
      pickupPin: normalizePin4(newOrder.pickupPin, newOrder.id),
      checkedItems: Array.isArray(newOrder.checkedItems) ? newOrder.checkedItems : [],
    };
    cartRef.current = {};
    dispatch({ type: ACTIONS.CREATE_ORDER, payload: orderWithOwner });
    dbCreateOrder(orderWithOwner).catch(() => {});

    if (orderWithOwner.id) {
      inFlightOrderIdsRef.current.add(orderWithOwner.id);
    }

    ensureApiConnection()
      .then(isUp => {
        if (!isUp) return null;
        return apiProcessOrder(orderWithOwner);
      })
      .then(res => {
        if (res?.ok && res.pedido) {
          if (res.pedido.id && res.pedido.id !== orderWithOwner.id) {
            dbCreateOrder(res.pedido).catch(() => {});
          }
          if (res.pedido.id) {
            lastRemoteOrderIdsRef.current.add(res.pedido.id);
          }
          lastSyncRevRef.current = null;
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
          refreshOperationalData(res.pedido.sedeId || orderWithOwner.sedeId).catch(() => {});
        }
      })
      .catch(() => {})
      .finally(() => {
        if (orderWithOwner.id) {
          inFlightOrderIdsRef.current.delete(orderWithOwner.id);
        }
      });
  };

  const updateOrder = updatedFields => {
    const payloadWithTime =
      updatedFields?.estado !== undefined
        ? {
            ...updatedFields,
            statusTimestamp:
              updatedFields.statusTimestamp || obtenerFechaActualFormateada(),
          }
        : updatedFields;

    dispatch({ type: ACTIONS.UPDATE_ORDER, payload: payloadWithTime });
    if (payloadWithTime?.id) {
      dbUpdateOrder(payloadWithTime.id, payloadWithTime).catch(() => {});
      apiUpdateOrderDetails(payloadWithTime.id, payloadWithTime).catch(() => {});
    }
  };

  const cancelOrder = orderId => {
    const timestamp = obtenerFechaActualFormateada();
    const target = (ordersRef.current || []).find(o => o.id === orderId);
    dispatch({ type: ACTIONS.CANCEL_ORDER, payload: { orderId, timestamp } });
    if (orderId) {
      dbCancelOrder(orderId, timestamp).catch(() => {});
      if (target && target.estado !== ORDER_STATUS.CANCELADO) {
        (target.items || []).forEach(it => {
          const prod = (productsRef.current || []).find(p => p.id === it.id);
          if (prod) {
            dbUpdateProductStock(it.id, Number(prod.stock || 0) + Number(it.qty || 1)).catch(
              () => {}
            );
          }
        });
      }
      apiUpdateOrderDetails(orderId, { estado: ORDER_STATUS.CANCELADO }).catch(() => {});
    }
  };

  const deleteOrder = orderId => cancelOrder(orderId);

  const updateUserProfile = payload => {
    const uid = userRef.current?.uid;
    dispatch({ type: ACTIONS.UPDATE_USER_PROFILE, payload });
    if (uid) {
      dbUpdateUserProfile(uid, payload).catch(() => {});
    }
  };

  const addUserAddress = address => {
    const uid = userRef.current?.uid;
    const fullAddress = {
      id: address.id || `dir-${Date.now()}`,
      etiqueta: address.etiqueta || 'Entrega',
      direccion: address.direccion,
      coords: address.coords || userRef.current?.coords || { lat: -7.1558, lng: -78.5108 },
      esPrincipal: Boolean(address.esPrincipal),
    };
    dispatch({ type: ACTIONS.ADD_USER_ADDRESS, payload: fullAddress });
    if (uid) {
      dbAddUserAddress(uid, fullAddress).catch(() => {});
    }
  };

  // =========================================================================
  // Acciones Operativas: Operario Multifuncional y Administrador de Sede
  // =========================================================================
  const toggleOrderChecklistItem = (orderId, productId) => {
    const target = (ordersRef.current || []).find(o => o.id === orderId);
    if (!target || !productId) return;
    const current = Array.isArray(target.checkedItems) ? target.checkedItems : [];
    const nextChecked = current.includes(productId)
      ? current.filter(id => id !== productId)
      : [...current, productId];

    dispatch({
      type: ACTIONS.UPDATE_ORDER,
      payload: { id: orderId, checkedItems: nextChecked },
    });
    dbUpdateOrder(orderId, { checkedItems: nextChecked }).catch(() => {});
    ensureApiConnection()
      .then(up => (up ? apiUpdatePicking(orderId, { checkedItems: nextChecked, marcarListo: false }) : null))
      .then(res => {
        if (res?.ok) {
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
        }
      })
      .catch(() => {});
  };

  const markOrderReadyForPickup = orderId => {
    const target = (ordersRef.current || []).find(o => o.id === orderId);
    if (!target) return;
    const allIds = (target.items || []).map(it => it.id);
    const isPickup = target.tipoServicio === SERVICE_TYPES.PICKUP;
    const statusNote = isPickup
      ? 'Pedido listo para recoger en tienda'
      : 'En camino con el motorizado';
    const statusTimestamp = obtenerFechaActualFormateada();

    dispatch({
      type: ACTIONS.UPDATE_ORDER,
      payload: {
        id: orderId,
        estado: ORDER_STATUS.EN_ATENCION,
        checkedItems: allIds,
        statusNote,
        statusTimestamp,
      },
    });
    dbUpdateOrder(orderId, {
      estado: ORDER_STATUS.EN_ATENCION,
      checkedItems: allIds,
      statusNote,
      statusTimestamp,
    }).catch(() => {});
    ensureApiConnection()
      .then(up => (up ? apiUpdatePicking(orderId, { checkedItems: allIds, marcarListo: true }) : null))
      .then(res => {
        if (res?.ok) {
          lastSyncRevRef.current = null;
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
          refreshOperationalData(target.sedeId).catch(() => {});
        }
      })
      .catch(() => {});
  };

  const deliverOrderWithPin = async (orderId, pinInput) => {
    const target = (ordersRef.current || []).find(o => o.id === orderId);
    if (!target) {
      return { ok: false, error: 'No se encontró la orden seleccionada.' };
    }
    const cleanInput = String(pinInput || '').trim();
    const expectedPin = normalizePin4(target.pickupPin, target.id);

    if (!/^\d{4}$/.test(cleanInput) || cleanInput !== expectedPin) {
      return {
        ok: false,
        error: 'La clave no coincide. Pídele al cliente los 4 números de su pedido.',
      };
    }

    const allIds = (target.items || []).map(it => it.id);
    const statusTimestamp = obtenerFechaActualFormateada();
    const isPickup = target.tipoServicio === SERVICE_TYPES.PICKUP;
    const statusNote = isPickup
      ? `Entregado en tienda con clave ${cleanInput}`
      : `Entregado al cliente con clave ${cleanInput}`;

    pendingDeliveryPinsRef.current.set(orderId, cleanInput);

    dispatch({
      type: ACTIONS.UPDATE_ORDER,
      payload: {
        id: orderId,
        estado: ORDER_STATUS.FINALIZADO,
        checkedItems: allIds,
        statusNote,
        statusTimestamp,
      },
    });
    dbUpdateOrder(orderId, {
      estado: ORDER_STATUS.FINALIZADO,
      checkedItems: allIds,
      statusNote,
      statusTimestamp,
    }).catch(() => {});

    const sendDeliverToServer = async () => {
      const up = await ensureApiConnection();
      if (!up) return null;
      try {
        return await apiDeliverOrderWithPin(orderId, cleanInput);
      } catch (_) {
        const recovered = await apiCheckHealth();
        if (!recovered) return null;
        return await apiDeliverOrderWithPin(orderId, cleanInput);
      }
    };

    try {
      const res = await sendDeliverToServer();
      if (res?.ok) {
        pendingDeliveryPinsRef.current.delete(orderId);
        lastSyncRevRef.current = null;
        dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
        refreshOperationalData(target.sedeId).catch(() => {});
      }
    } catch (_) {}

    return { ok: true, order: target };
  };

  const toggleStorePause = (storeId, pausada, motivoPausa = '') => {
    const cleanReason = pausada
      ? (motivoPausa || '').trim() || 'Descarga de camión CEDI en sala'
      : '';
    dispatch({
      type: ACTIONS.TOGGLE_STORE_PAUSE,
      payload: { storeId, pausada: Boolean(pausada), motivoPausa: cleanReason },
    });
    dbSetStorePause(storeId, Boolean(pausada), cleanReason).catch(() => {});
    ensureApiConnection()
      .then(up =>
        up
          ? apiToggleStoreStatus(storeId, { pausada: Boolean(pausada), motivoPausa: cleanReason })
          : null
      )
      .then(res => {
        if (res?.ok) {
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
          refreshOperationalData(storeId).catch(() => {});
        }
      })
      .catch(() => {});
  };

  const adjustProductStock = (productId, { delta, exactStock, sedeId } = {}) => {
    const targetProd = (productsRef.current || []).find(p => p.id === productId);
    if (!targetProd) return;
    const prev = Number(targetProd.stock ?? 0);
    const nextStock =
      exactStock !== undefined && exactStock !== null
        ? Math.max(0, Math.round(Number(exactStock)))
        : Math.max(0, Math.round(prev + Number(delta || 0)));

    const effectiveSede =
      sedeId ||
      userRef.current?.sedeAsignadaId ||
      selectedStoreRef.current?.id ||
      'store-caj-1';

    dispatch({
      type: ACTIONS.UPDATE_PRODUCT_STOCK,
      payload: { productId, stock: nextStock },
    });
    dbUpdateProductStock(productId, nextStock).catch(() => {});
    ensureApiConnection()
      .then(up => (up ? apiUpdateStoreStock(effectiveSede, productId, { stock: nextStock }) : null))
      .then(res => {
        if (res?.ok) {
          dispatch({ type: ACTIONS.SET_API_STATUS, payload: true });
          refreshOperationalData(effectiveSede).catch(() => {});
        }
      })
      .catch(() => {});
  };

  const configureApiEndpoint = async customUrl => {
    const clean = String(customUrl || '').trim();
    if (!clean) {
      resetApiBaseUrlAuto();
      dbSetCustomApiUrl('').catch(() => {});
    } else {
      setApiBaseUrl(clean);
      dbSetCustomApiUrl(clean).catch(() => {});
    }
    return refreshOperationalData();
  };

  return (
    <MassContext.Provider
      value={{
        state: scopedState,
        storesByDistance,
        cartSummary,
        loginUser,
        registerUser,
        logoutUser,
        updateUserLocation,
        selectStore,
        setStaffAssignedStore,
        updateCartQty,
        reorderItems,
        clearCart,
        createOrder,
        updateOrder,
        cancelOrder,
        deleteOrder,
        updateUserProfile,
        addUserAddress,
        toggleOrderChecklistItem,
        markOrderReadyForPickup,
        deliverOrderWithPin,
        toggleStorePause,
        adjustProductStock,
        refreshOperationalData,
        configureApiEndpoint,
        getApiBaseUrl,
        getDiscoveredHostLabel,
      }}>
      {children}
    </MassContext.Provider>
  );
};

export const useMass = () => {
  const context = useContext(MassContext);
  if (!context) {
    throw new Error('useMass debe utilizarse dentro de un MassProvider');
  }
  return context;
};
