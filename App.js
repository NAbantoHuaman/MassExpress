// App.js
import React, { useState, useEffect, useCallback } from 'react';
import {
  StatusBar,
  View,
  Text,
  TouchableOpacity,
  ActivityIndicator,
  BackHandler,
  StyleSheet,
} from 'react-native';
import {
  SafeAreaProvider,
  useSafeAreaInsets,
} from 'react-native-safe-area-context';
import { MassProvider, useMass } from './src/context/MassContext';
import { COLORS } from './src/utils/theme';
import { MassIcon } from './src/components/MassIcon';
import { MassLogo } from './src/components/MassLogo';
import { LoginScreen } from './src/screens/LoginScreen';
import { HomeCatalogScreen } from './src/screens/HomeCatalogScreen';
import { CheckoutCreateScreen } from './src/screens/CheckoutCreateScreen';
import { OrdersListScreen } from './src/screens/OrdersListScreen';
import { OrderDetailEditScreen } from './src/screens/OrderDetailEditScreen';
import { ProfileScreen } from './src/screens/ProfileScreen';
import { OperatorTrayScreen } from './src/screens/OperatorTrayScreen';
import { AdminDashboardScreen } from './src/screens/AdminDashboardScreen';
import { StoreInventoryScreen } from './src/screens/StoreInventoryScreen';
import { StaffProfileScreen } from './src/screens/StaffProfileScreen';
import { ORDER_STATUS } from './src/models/OrderModel';

const getDefaultRouteForRole = rol => {
  const r = String(rol || '').toLowerCase();
  if (r.includes('admin') || r.includes('jefe')) return 'admin';
  if (r.includes('operario')) return 'operator';
  return 'home';
};

const CUSTOMER_ROUTES = new Set(['home', 'checkout', 'orders', 'detail', 'profile']);
const STAFF_ROUTES = new Set(['admin', 'operator', 'inventory', 'staff-profile']);

const MainNavigator = () => {
  const insets = useSafeAreaInsets();
  const { state, cartSummary } = useMass();
  const [currentRoute, setCurrentRoute] = useState(() =>
    state.isAuthenticated ? getDefaultRouteForRole(state.user?.rol) : 'login'
  );
  const [selectedOrderId, setSelectedOrderId] = useState('MASS-106');
  const [hasHydratedRoute, setHasHydratedRoute] = useState(false);

  const userRole = String(state.user?.rol || 'Cliente');
  const isAdmin =
    userRole.toLowerCase().includes('admin') || userRole.toLowerCase().includes('jefe');
  const isOperario = userRole.toLowerCase().includes('operario');
  const isStaff = isAdmin || isOperario;

  const activeStoreQueueCount = (state.allOrders || state.orders || []).filter(
    o => o.estado === ORDER_STATUS.PENDIENTE || o.estado === ORDER_STATUS.EN_ATENCION
  ).length;

  const lowStockCount = (state.products || []).filter(
    p => Number(p.stock ?? 0) <= 20
  ).length;

  const openOrderDetail = useCallback(orderId => {
    setSelectedOrderId(orderId);
    setCurrentRoute('detail');
  }, []);

  // Restaurar ruta inicial según el rol una vez que SQLite termina de cargar la sesión
  useEffect(() => {
    if (!state.isLoadingInitial && !hasHydratedRoute) {
      setHasHydratedRoute(true);
      if (state.isAuthenticated) {
        setCurrentRoute(prev =>
          prev === 'login' ? getDefaultRouteForRole(state.user?.rol) : prev
        );
      } else {
        setCurrentRoute('login');
      }
    }
  }, [state.isLoadingInitial, state.isAuthenticated, state.user?.rol, hasHydratedRoute]);

  // Proteger separación estricta de rutas entre Cliente vs Personal Operativo (Operario / Admin)
  useEffect(() => {
    if (state.isLoadingInitial) return;

    if (!state.isAuthenticated) {
      if (currentRoute !== 'login') {
        setCurrentRoute('login');
      }
      return;
    }

    if (currentRoute === 'login') {
      setCurrentRoute(getDefaultRouteForRole(state.user?.rol));
      return;
    }

    if (isStaff && CUSTOMER_ROUTES.has(currentRoute)) {
      setCurrentRoute(getDefaultRouteForRole(state.user?.rol));
    } else if (!isStaff && STAFF_ROUTES.has(currentRoute)) {
      setCurrentRoute('home');
    } else if (isOperario && !isAdmin && currentRoute === 'admin') {
      setCurrentRoute('operator');
    }
  }, [state.isLoadingInitial, state.isAuthenticated, state.user?.rol, isStaff, isAdmin, isOperario, currentRoute]);

  // Manejo nativo de botón atrás en Android
  useEffect(() => {
    const defaultRoleRoute = getDefaultRouteForRole(state.user?.rol);
    const handleHardwareBack = () => {
      if (currentRoute === 'detail') {
        setCurrentRoute('orders');
        return true;
      }
      if (currentRoute === 'checkout') {
        setCurrentRoute('home');
        return true;
      }
      if (currentRoute !== defaultRoleRoute && currentRoute !== 'login') {
        setCurrentRoute(defaultRoleRoute);
        return true;
      }
      return false;
    };

    const backSubscription = BackHandler.addEventListener(
      'hardwareBackPress',
      handleHardwareBack
    );
    return () => backSubscription.remove();
  }, [currentRoute, state.user?.rol]);

  if (state.isLoadingInitial) {
    return (
      <View style={[styles.splashWrapper, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <MassLogo size="lg" />
        <ActivityIndicator size="small" color={COLORS.massYellow} style={{ marginTop: 18 }} />
      </View>
    );
  }

  if (currentRoute === 'login') {
    return (
      <View style={[styles.loginWrapper, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
        <LoginScreen onLoginSuccess={() => {}} />
      </View>
    );
  }

  const tabsForCurrentRole = isAdmin
    ? [
        { id: 'admin', label: 'Resumen', icon: 'bar-chart' },
        {
          id: 'operator',
          label: 'Pedidos',
          icon: 'clipboard',
          badge: activeStoreQueueCount,
        },
        {
          id: 'inventory',
          label: 'Stock',
          icon: 'package',
          badge: lowStockCount,
        },
        { id: 'staff-profile', label: 'Perfil', icon: 'id-card' },
      ]
    : isOperario
    ? [
        {
          id: 'operator',
          label: 'Pedidos',
          icon: 'clipboard',
          badge: activeStoreQueueCount,
        },
        {
          id: 'inventory',
          label: 'Stock',
          icon: 'package',
          badge: lowStockCount,
        },
        { id: 'staff-profile', label: 'Perfil', icon: 'id-card' },
      ]
    : [
        { id: 'home', label: 'Tienda', icon: 'store' },
        {
          id: 'checkout',
          label: 'Mi bolsa',
          icon: 'shopping-bag',
          badge: cartSummary.totalCount,
        },
        {
          id: 'orders',
          label: 'Pedidos',
          icon: 'motorcycle',
          badge: state.orders.length,
        },
        { id: 'profile', label: 'Cuenta', icon: 'user' },
      ];

  const topStatusBg =
    isAdmin && (currentRoute === 'admin' || currentRoute === 'staff-profile')
      ? '#0F172A'
      : COLORS.massBlue;

  return (
    <View style={[styles.appWrapper, { paddingTop: insets.top, backgroundColor: topStatusBg }]}>
      <StatusBar backgroundColor={topStatusBg} barStyle="light-content" />
      <View style={styles.screenArea}>
        {/* Vistas Operativas exclusivas para Administrador y Operario */}
        {currentRoute === 'admin' && isAdmin && (
          <AdminDashboardScreen
            onOpenOperatorTray={() => setCurrentRoute('operator')}
            onOpenInventory={() => setCurrentRoute('inventory')}
          />
        )}
        {currentRoute === 'operator' && isStaff && <OperatorTrayScreen />}
        {currentRoute === 'inventory' && isStaff && <StoreInventoryScreen />}
        {currentRoute === 'staff-profile' && isStaff && (
          <StaffProfileScreen
            onLogout={() => setCurrentRoute('login')}
            onNavigateRoute={route => setCurrentRoute(route)}
          />
        )}

        {/* Vistas de Compra exclusivas para Cliente */}
        {currentRoute === 'home' && !isStaff && (
          <HomeCatalogScreen
            onNavigateCheckout={() => setCurrentRoute('checkout')}
          />
        )}
        {currentRoute === 'checkout' && !isStaff && (
          <CheckoutCreateScreen
            onBackCatalog={() => setCurrentRoute('home')}
            onOrderCreated={newId => openOrderDetail(newId)}
          />
        )}
        {currentRoute === 'orders' && !isStaff && (
          <OrdersListScreen
            onSelectOrder={id => openOrderDetail(id)}
            onNavigateCreate={() => setCurrentRoute('checkout')}
          />
        )}
        {currentRoute === 'detail' && !isStaff && (
          <OrderDetailEditScreen
            orderId={selectedOrderId}
            onBackList={() => setCurrentRoute('orders')}
            onReorder={() => setCurrentRoute('checkout')}
          />
        )}
        {currentRoute === 'profile' && !isStaff && (
          <ProfileScreen onLogout={() => setCurrentRoute('login')} />
        )}
      </View>

      {/* Barra de Navegación Inferior Corporativa con Insets de SafeArea */}
      <View
        style={[
          styles.bottomTabBar,
          {
            paddingBottom: Math.max(insets.bottom, 8),
            height: 60 + Math.max(insets.bottom, 8),
          },
        ]}>
        {tabsForCurrentRole.map(tab => {
          const isActive =
            currentRoute === tab.id ||
            (currentRoute === 'detail' && tab.id === 'orders');
          return (
            <TouchableOpacity
              key={tab.id}
              style={styles.tabItem}
              onPress={() => setCurrentRoute(tab.id)}>
              {isActive && <View style={styles.activeTabIndicator} />}
              <View style={styles.iconContainer}>
                <MassIcon
                  name={tab.icon}
                  size={20}
                  filled={isActive}
                  color={isActive ? COLORS.massBlue : COLORS.textMuted}
                  strokeWidth={isActive ? 2.2 : 1.9}
                />
                {tab.badge > 0 && (
                  <View style={styles.badge}>
                    <Text style={styles.badgeText}>{tab.badge}</Text>
                  </View>
                )}
              </View>
              <Text style={[styles.tabLabel, isActive && styles.tabLabelActive]}>
                {tab.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>
    </View>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <MassProvider>
        <StatusBar backgroundColor={COLORS.massBlue} barStyle="light-content" />
        <MainNavigator />
      </MassProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  splashWrapper: {
    flex: 1,
    backgroundColor: COLORS.massBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loginWrapper: {
    flex: 1,
    backgroundColor: COLORS.massBlue,
  },
  appWrapper: {
    flex: 1,
    backgroundColor: COLORS.massBlue,
  },
  screenArea: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  bottomTabBar: {
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
  },
  tabItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    position: 'relative',
  },
  activeTabIndicator: {
    position: 'absolute',
    top: 4,
    width: 24,
    height: 3,
    borderRadius: 2,
    backgroundColor: COLORS.massBlue,
  },
  iconContainer: {
    position: 'relative',
  },
  badge: {
    position: 'absolute',
    top: -6,
    right: -10,
    backgroundColor: COLORS.massRed,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '700',
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
  },
  tabLabelActive: {
    color: COLORS.massBlue,
    fontWeight: '700',
  },
});
