// src/context/massReducer.js
import { ORDER_STATUS, obtenerFechaActualFormateada } from '../models/OrderModel';

export const ACTIONS = {
  LOAD_INITIAL_DATA: 'LOAD_INITIAL_DATA',
  HYDRATE_FROM_DB: 'HYDRATE_FROM_DB',
  SET_USER_SESSION: 'SET_USER_SESSION',
  REGISTER_USER: 'REGISTER_USER',
  LOGOUT_USER: 'LOGOUT_USER',
  SET_USER_LOCATION: 'SET_USER_LOCATION',
  SELECT_STORE: 'SELECT_STORE',
  UPDATE_CART_QTY: 'UPDATE_CART_QTY',
  SET_CART_ITEMS: 'SET_CART_ITEMS',
  CLEAR_CART: 'CLEAR_CART',
  CREATE_ORDER: 'CREATE_ORDER',
  UPDATE_ORDER: 'UPDATE_ORDER',
  CANCEL_ORDER: 'CANCEL_ORDER',
  DELETE_ORDER: 'DELETE_ORDER',
  UPDATE_USER_PROFILE: 'UPDATE_USER_PROFILE',
  ADD_USER_ADDRESS: 'ADD_USER_ADDRESS',
  TOGGLE_STORE_PAUSE: 'TOGGLE_STORE_PAUSE',
  SYNC_STORE_PRODUCTS: 'SYNC_STORE_PRODUCTS',
  UPDATE_PRODUCT_STOCK: 'UPDATE_PRODUCT_STOCK',
  MERGE_SYNC_SNAPSHOT: 'MERGE_SYNC_SNAPSHOT',
  SET_API_STATUS: 'SET_API_STATUS',
};

export const initialState = {
  isAuthenticated: false,
  isLoadingInitial: true,
  apiConnected: false,
  stores: [],
  categories: [],
  products: [],
  drivers: [],
  users: [],
  user: null,
  selectedStore: null,
  cart: {},
  orders: [],
};

const defaultStatusNote = estado => {
  switch (estado) {
    case ORDER_STATUS.PENDIENTE:
      return 'Pedido recibido en tienda';
    case ORDER_STATUS.EN_ATENCION:
      return 'Pedido en atención / ruta';
    case ORDER_STATUS.FINALIZADO:
      return 'Pedido entregado al cliente';
    case ORDER_STATUS.CANCELADO:
      return 'Pedido cancelado por el cliente';
    default:
      return 'Actualización de pedido';
  }
};

export const massReducer = (state, action) => {
  switch (action.type) {
    case ACTIONS.LOAD_INITIAL_DATA:
      return {
        ...state,
        orders: action.payload,
        isLoadingInitial: false,
      };

    case ACTIONS.HYDRATE_FROM_DB: {
      const { stores, categories, products, drivers, users, user, selectedStore, cart, orders } =
        action.payload || {};
      return {
        ...state,
        stores: stores || [],
        categories: categories || [],
        products: products || [],
        drivers: drivers || [],
        users: users || [],
        user: user || null,
        selectedStore: selectedStore || stores?.[0] || null,
        cart: cart || {},
        orders: Array.isArray(orders) ? orders : [],
        isAuthenticated: Boolean(user),
        isLoadingInitial: false,
      };
    }

    case ACTIONS.SET_USER_SESSION: {
      const cleanPhone = (action.payload.telefono || '').trim();
      const foundUser = state.users.find(u => u.telefono === cleanPhone);
      const activeUser = foundUser
        ? { ...foundUser, ...action.payload }
        : {
            uid: `u-${cleanPhone || Date.now()}`,
            nombre: action.payload.nombre || `Cliente ${cleanPhone}`,
            telefono: cleanPhone,
            dni: action.payload.dni || '',
            password: action.payload.password || '',
            rol: 'Cliente MassExpress',
            direccionActual: action.payload.direccionActual || 'Cajamarca',
            coords: { lat: -7.1558, lng: -78.5108 },
          };

      return {
        ...state,
        isAuthenticated: true,
        user: activeUser,
        cart: {},
      };
    }

    case ACTIONS.REGISTER_USER: {
      const defaultCoords = action.payload.coords || { lat: -7.1558, lng: -78.5108 };
      const initialAddress = action.payload.direcciones?.[0] || {
        id: action.payload.addressId || `dir-${Date.now()}`,
        etiqueta: 'Principal',
        direccion: action.payload.direccion || action.payload.direccionActual || '',
        coords: defaultCoords,
        esPrincipal: true,
      };
      const newUser = {
        uid: action.payload.uid || `u-${Date.now()}`,
        nombre: action.payload.nombre,
        telefono: action.payload.telefono,
        dni: action.payload.dni || '',
        password: action.payload.password || '',
        rol: action.payload.rol || 'Cliente MassExpress',
        direccionActual: action.payload.direccionActual || action.payload.direccion || '',
        coords: defaultCoords,
        metodoPagoPreferido: action.payload.metodoPagoPreferido || 'Yape',
        direcciones: action.payload.direcciones || [initialAddress],
      };

      return {
        ...state,
        users: [newUser, ...state.users],
        user: newUser,
        cart: {},
        isAuthenticated: true,
      };
    }

    case ACTIONS.LOGOUT_USER:
      return {
        ...state,
        isAuthenticated: false,
        user: null,
        cart: {},
      };

    case ACTIONS.SET_USER_LOCATION: {
      if (!state.user) {
        return state;
      }
      const updatedUser = {
        ...state.user,
        direccionActual: action.payload.direccionActual ?? state.user.direccionActual,
        coords: action.payload.coords ?? state.user.coords,
      };
      return {
        ...state,
        user: updatedUser,
        users: state.users.map(u =>
          (state.user.uid && u.uid === state.user.uid) || u.telefono === state.user.telefono
            ? updatedUser
            : u
        ),
      };
    }

    case ACTIONS.SELECT_STORE:
      return {
        ...state,
        selectedStore: action.payload,
      };

    case ACTIONS.UPDATE_CART_QTY: {
      const { productId, delta } = action.payload;
      const currentQty = state.cart[productId] || 0;
      const nextQty = currentQty + delta;
      const updatedCart = { ...state.cart };
      const prod = (state.products || []).find(p => p.id === productId);
      const maxStock = prod && prod.stock !== undefined ? Math.max(0, Number(prod.stock)) : 999;
      const clampedQty = Math.min(nextQty, maxStock);

      if (clampedQty <= 0) {
        delete updatedCart[productId];
      } else {
        updatedCart[productId] = clampedQty;
      }

      return {
        ...state,
        cart: updatedCart,
      };
    }

    case ACTIONS.CLEAR_CART:
      return {
        ...state,
        cart: {},
      };

    case ACTIONS.SET_CART_ITEMS:
      return {
        ...state,
        cart: action.payload || {},
      };

    case ACTIONS.CREATE_ORDER: {
      const orderWithOwner = {
        ...action.payload,
        uid: action.payload.uid || state.user?.uid,
      };
      const qtyByProductId = {};
      (orderWithOwner.items || []).forEach(it => {
        if (it.id) {
          qtyByProductId[it.id] = (qtyByProductId[it.id] || 0) + Number(it.qty || 1);
        }
      });
      const updatedProducts = state.products.map(p =>
        qtyByProductId[p.id]
          ? { ...p, stock: Math.max(0, Number(p.stock || 0) - qtyByProductId[p.id]) }
          : p
      );
      return {
        ...state,
        orders: [orderWithOwner, ...state.orders],
        products: updatedProducts,
        cart: {},
      };
    }

    case ACTIONS.UPDATE_ORDER:
      return {
        ...state,
        orders: state.orders.map(order => {
          if (order.id !== action.payload.id) {
            return order;
          }
          const nextEstado = action.payload.estado;
          const statusChanged = nextEstado && nextEstado !== order.estado;
          const currentHistory = order.statusHistory || [];
          const nextHistory = statusChanged
            ? [
                ...currentHistory,
                {
                  estado: nextEstado,
                  nota: action.payload.statusNote || defaultStatusNote(nextEstado),
                  createdAt:
                    action.payload.statusTimestamp || obtenerFechaActualFormateada(),
                },
              ]
            : currentHistory;

          return {
            ...order,
            ...action.payload,
            statusHistory: nextHistory,
          };
        }),
      };

    case ACTIONS.CANCEL_ORDER:
    case ACTIONS.DELETE_ORDER: {
      const targetId =
        typeof action.payload === 'object' ? action.payload.orderId : action.payload;
      const cancelTime =
        (typeof action.payload === 'object' && action.payload.timestamp) ||
        obtenerFechaActualFormateada();

      const targetOrder = (state.orders || []).find(o => o.id === targetId);
      const shouldRestoreStock =
        targetOrder && targetOrder.estado !== ORDER_STATUS.CANCELADO;
      const restoreMap = {};
      if (shouldRestoreStock) {
        (targetOrder.items || []).forEach(it => {
          if (it.id) {
            restoreMap[it.id] = (restoreMap[it.id] || 0) + Number(it.qty || 1);
          }
        });
      }

      return {
        ...state,
        products: shouldRestoreStock
          ? (state.products || []).map(p =>
              restoreMap[p.id]
                ? { ...p, stock: Number(p.stock || 0) + restoreMap[p.id] }
                : p
            )
          : state.products,
        orders: state.orders.map(order => {
          if (order.id !== targetId) {
            return order;
          }
          const alreadyCanceled = order.estado === ORDER_STATUS.CANCELADO;
          const currentHistory = order.statusHistory || [];
          return {
            ...order,
            estado: ORDER_STATUS.CANCELADO,
            payment: order.payment
              ? { ...order.payment, estado: 'REEMBOLSADO' }
              : order.payment,
            statusHistory: alreadyCanceled
              ? currentHistory
              : [
                  ...currentHistory,
                  {
                    estado: ORDER_STATUS.CANCELADO,
                    nota: 'Pedido cancelado por el cliente (stock reintegrado)',
                    createdAt: cancelTime,
                  },
                ],
          };
        }),
      };
    }

    case ACTIONS.ADD_USER_ADDRESS: {
      if (!state.user) {
        return state;
      }
      const currentDirs = state.user.direcciones || [];
      const newAddress = {
        id: action.payload.id || `dir-${Date.now()}`,
        etiqueta: action.payload.etiqueta || 'Entrega',
        direccion: action.payload.direccion,
        coords: action.payload.coords || state.user.coords || { lat: -7.1558, lng: -78.5108 },
        esPrincipal: Boolean(action.payload.esPrincipal),
      };
      const updatedUser = {
        ...state.user,
        direcciones: [...currentDirs, newAddress],
      };
      return {
        ...state,
        user: updatedUser,
        users: state.users.map(u =>
          (state.user.uid && u.uid === state.user.uid) || u.telefono === state.user.telefono
            ? updatedUser
            : u
        ),
      };
    }

    case ACTIONS.UPDATE_USER_PROFILE: {
      if (!state.user) {
        return state;
      }
      const updatedUser = {
        ...state.user,
        ...action.payload,
      };
      return {
        ...state,
        user: updatedUser,
        users: state.users.map(u =>
          (state.user.uid && u.uid === state.user.uid) || u.telefono === state.user.telefono
            ? updatedUser
            : u
        ),
      };
    }

    case ACTIONS.TOGGLE_STORE_PAUSE: {
      const { storeId, pausada, motivoPausa } = action.payload || {};
      const nextStores = (state.stores || []).map(st =>
        st.id === storeId
          ? {
              ...st,
              pausada: Boolean(pausada),
              motivoPausa: pausada
                ? motivoPausa || 'Pausa temporal por descarga de mercadería'
                : '',
            }
          : st
      );
      const nextSelected =
        state.selectedStore?.id === storeId
          ? nextStores.find(s => s.id === storeId) || state.selectedStore
          : state.selectedStore;
      return {
        ...state,
        stores: nextStores,
        selectedStore: nextSelected,
      };
    }

    case ACTIONS.SYNC_STORE_PRODUCTS: {
      const incoming = action.payload;
      if (!Array.isArray(incoming) || incoming.length === 0) {
        return state;
      }
      const stockMap = {};
      incoming.forEach(p => {
        if (p.id !== undefined && p.stock !== undefined) {
          stockMap[p.id] = Number(p.stock);
        }
      });
      return {
        ...state,
        products: (state.products || []).map(prod =>
          stockMap[prod.id] !== undefined ? { ...prod, stock: stockMap[prod.id] } : prod
        ),
      };
    }

    case ACTIONS.UPDATE_PRODUCT_STOCK: {
      const { productId, stock } = action.payload || {};
      if (!productId || stock === undefined) return state;
      const cleanStock = Math.max(0, Math.round(Number(stock)));
      return {
        ...state,
        products: (state.products || []).map(p =>
          p.id === productId ? { ...p, stock: cleanStock } : p
        ),
      };
    }

    case ACTIONS.MERGE_SYNC_SNAPSHOT: {
      const { stores: incomingStores, products: incomingProducts, orders: incomingOrders } =
        action.payload || {};

      let nextStores = state.stores;
      if (Array.isArray(incomingStores) && incomingStores.length > 0) {
        const remoteStoreMap = {};
        incomingStores.forEach(s => {
          remoteStoreMap[s.id] = s;
        });
        nextStores = (state.stores || []).map(localSt =>
          remoteStoreMap[localSt.id]
            ? {
                ...localSt,
                pausada: Boolean(remoteStoreMap[localSt.id].pausada),
                motivoPausa: remoteStoreMap[localSt.id].motivoPausa || '',
              }
            : localSt
        );
      }

      const nextSelectedStore = state.selectedStore
        ? nextStores.find(s => s.id === state.selectedStore.id) || state.selectedStore
        : nextStores[0] || null;

      let nextProducts = state.products;
      if (Array.isArray(incomingProducts) && incomingProducts.length > 0) {
        const stockMap = {};
        incomingProducts.forEach(p => {
          if (p.id !== undefined && p.stock !== undefined) {
            stockMap[p.id] = Math.max(0, Math.round(Number(p.stock)));
          }
        });
        nextProducts = (state.products || []).map(prod =>
          stockMap[prod.id] !== undefined ? { ...prod, stock: stockMap[prod.id] } : prod
        );
      }

      let nextOrders = state.orders;
      if (Array.isArray(incomingOrders) && incomingOrders.length > 0) {
        const localById = {};
        (state.orders || []).forEach(o => {
          localById[o.id] = o;
        });

        const remoteIds = new Set();
        const mergedRemote = incomingOrders.map(rem => {
          remoteIds.add(rem.id);
          const loc = localById[rem.id];
          return {
            ...(loc || {}),
            ...rem,
            uid: rem.uid || loc?.uid || null,
            driverId: rem.driverId || loc?.driverId || null,
            checkedItems: Array.isArray(rem.checkedItems)
              ? rem.checkedItems
              : loc?.checkedItems || [],
            items: Array.isArray(rem.items) && rem.items.length > 0 ? rem.items : loc?.items || [],
            payment: rem.payment || loc?.payment || null,
            statusHistory:
              Array.isArray(rem.statusHistory) && rem.statusHistory.length > 0
                ? rem.statusHistory
                : loc?.statusHistory || [],
          };
        });

        // Preservar cualquier pedido creado localmente mientras se termina de subir
        const localOnly = (state.orders || []).filter(o => !remoteIds.has(o.id));
        nextOrders = [...localOnly, ...mergedRemote].sort((a, b) => {
          const na = parseInt(String(a.id || '').replace(/\D/g, ''), 10) || 0;
          const nb = parseInt(String(b.id || '').replace(/\D/g, ''), 10) || 0;
          return nb - na;
        });
      }

      return {
        ...state,
        stores: nextStores,
        selectedStore: nextSelectedStore,
        products: nextProducts,
        orders: nextOrders,
        apiConnected: true,
      };
    }

    case ACTIONS.SET_API_STATUS:
      return {
        ...state,
        apiConnected: Boolean(action.payload),
      };

    default:
      return state;
  }
};
