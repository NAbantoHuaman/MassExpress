// src/screens/AdminDashboardScreen.js
// Panel Ejecutivo de Supervisión para Administrador de Sede y Jefe de Zona (HU-12):
// - Control directo de pausa/reanudación por sede en horas críticas (descarga CEDI)
// - Consolidado en tiempo real de ventas digitales, ticket promedio, modalidades y medios de pago
// - Monitor en vivo de las últimas órdenes ingresadas y alertas de reposición hacia Inventario

import React, { useState, useMemo, useEffect } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { useMass } from '../context/MassContext';
import { ORDER_STATUS, SERVICE_TYPES, normalizePin4 } from '../models/OrderModel';
import { COLORS, GRADIENTS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { StatusChip } from '../components/StatusChip';
import { GradientView, PrimaryButton } from '../components/ui';

const PAUSE_REASONS = [
  'Descargando mercadería',
  'Mucha fila en caja',
  'Contando inventario',
];

export const AdminDashboardScreen = ({ onOpenOperatorTray, onOpenInventory }) => {
  const { state, toggleStorePause, refreshOperationalData } = useMass();
  const allOrders = state.allOrders || state.orders || [];

  const [scopeSedeId, setScopeSedeId] = useState('ALL'); // 'ALL' o id de tienda
  const [selectedReason, setSelectedReason] = useState(PAUSE_REASONS[0]);
  const [showAllStores, setShowAllStores] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    refreshOperationalData().catch(() => {});
  }, [refreshOperationalData]);

  const currentStore = useMemo(
    () => (state.stores || []).find(s => s.id === scopeSedeId) || null,
    [state.stores, scopeSedeId]
  );

  const queueByStore = useMemo(() => {
    const map = {};
    allOrders.forEach(o => {
      if (o.estado === ORDER_STATUS.PENDIENTE || o.estado === ORDER_STATUS.EN_ATENCION) {
        map[o.sedeId] = (map[o.sedeId] || 0) + 1;
      }
    });
    return map;
  }, [allOrders]);

  const metrics = useMemo(() => {
    const scoped =
      scopeSedeId === 'ALL'
        ? allOrders
        : allOrders.filter(o => o.sedeId === scopeSedeId);

    const valid = scoped.filter(o => o.estado !== ORDER_STATUS.CANCELADO);
    const totalSales = valid.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const closedCount = scoped.filter(o => o.estado === ORDER_STATUS.FINALIZADO).length;
    const activeCount = scoped.filter(
      o => o.estado === ORDER_STATUS.PENDIENTE || o.estado === ORDER_STATUS.EN_ATENCION
    ).length;
    const canceledCount = scoped.filter(o => o.estado === ORDER_STATUS.CANCELADO).length;
    const avgTicket = valid.length > 0 ? totalSales / valid.length : 0;

    let pickupCount = 0;
    let deliveryCount = 0;
    let yapeCount = 0;
    let plinCount = 0;
    let cardCount = 0;

    valid.forEach(o => {
      if (o.tipoServicio === SERVICE_TYPES.PICKUP) pickupCount += 1;
      else deliveryCount += 1;

      if (o.metodoPago === 'Plin') plinCount += 1;
      else if (String(o.metodoPago).includes('Tarjeta')) cardCount += 1;
      else yapeCount += 1;
    });

    const recentOrders = [...scoped]
      .sort((a, b) => {
        const na = parseInt(String(a.id || '').replace(/\D/g, ''), 10) || 0;
        const nb = parseInt(String(b.id || '').replace(/\D/g, ''), 10) || 0;
        return nb - na;
      })
      .slice(0, 5);

    const lowStockProducts = [...(state.products || [])]
      .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0))
      .slice(0, 4);

    const pickupPct = valid.length > 0 ? Math.round((pickupCount / valid.length) * 100) : 50;

    return {
      totalOrders: valid.length,
      totalSales,
      closedCount,
      activeCount,
      canceledCount,
      avgTicket,
      pickupCount,
      deliveryCount,
      pickupPct,
      yapeCount,
      plinCount,
      cardCount,
      recentOrders,
      lowStockProducts,
    };
  }, [allOrders, scopeSedeId, state.products]);

  const handleManualSync = async () => {
    setIsSyncing(true);
    await refreshOperationalData(scopeSedeId === 'ALL' ? undefined : scopeSedeId);
    setIsSyncing(false);
  };

  return (
    <View style={styles.container}>
      {/* Cabecera Ejecutiva Zonal */}
      <GradientView colors={GRADIENTS.dark} style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.roleCaption}>GESTIÓN DE TIENDAS</Text>
            <Text style={styles.headerTitle}>Resumen y atención</Text>
          </View>
          <TouchableOpacity
            style={styles.apiPill}
            activeOpacity={0.8}
            onPress={handleManualSync}>
            <View
              style={[
                styles.apiDot,
                { backgroundColor: state.apiConnected ? '#22C55E' : '#FACC15' },
              ]}
            />
            <Text style={styles.apiPillText}>
              {isSyncing
                ? 'Actualizando'
                : state.apiConnected
                ? 'En línea'
                : 'Guardado local'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Selector Zonal / Por Sede */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.scopeRow}>
          <TouchableOpacity
            style={[styles.scopePill, scopeSedeId === 'ALL' && styles.scopePillActive]}
            onPress={() => setScopeSedeId('ALL')}>
            <Text
              style={[styles.scopePillText, scopeSedeId === 'ALL' && styles.scopePillTextActive]}>
              Todas ({state.stores?.length || 0} tiendas)
            </Text>
          </TouchableOpacity>

          {(state.stores || []).map(st => {
            const active = scopeSedeId === st.id;
            return (
              <TouchableOpacity
                key={st.id}
                style={[styles.scopePill, active && styles.scopePillActive]}
                onPress={() => setScopeSedeId(st.id)}>
                <Text style={[styles.scopePillText, active && styles.scopePillTextActive]}>
                  {st.nombre.replace(/^Mass\s+/i, '')}
                  {st.pausada ? ' • Pausada' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </GradientView>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* TARJETA 1: KPIs Ejecutivos del Turno */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiCard, SHADOWS.card]}>
            <View style={styles.kpiIconRow}>
              <Text style={styles.kpiLabel}>VENTAS DEL DÍA</Text>
              <MassIcon name="bar-chart" size={14} color={COLORS.massBlue} />
            </View>
            <Text style={styles.kpiValue}>S/ {metrics.totalSales.toFixed(2)}</Text>
            <Text style={styles.kpiSub}>{metrics.totalOrders} pedidos pagados</Text>
          </View>

          <View style={[styles.kpiCard, SHADOWS.card]}>
            <View style={styles.kpiIconRow}>
              <Text style={styles.kpiLabel}>COMPRA PROMEDIO</Text>
              <MassIcon name="tag" size={14} color={COLORS.massBlue} />
            </View>
            <Text style={styles.kpiValue}>S/ {metrics.avgTicket.toFixed(2)}</Text>
            <Text style={styles.kpiSub}>Por cada pedido</Text>
          </View>

          <View style={[styles.kpiCard, SHADOWS.card]}>
            <View style={styles.kpiIconRow}>
              <Text style={styles.kpiLabel}>ENTREGADOS</Text>
              <MassIcon name="check-circle" size={14} color="#15803D" />
            </View>
            <Text style={[styles.kpiValue, { color: '#15803D' }]}>{metrics.closedCount}</Text>
            <Text style={styles.kpiSub}>Con clave de 4 dígitos</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={onOpenOperatorTray}
            style={[styles.kpiCard, SHADOWS.card]}>
            <View style={styles.kpiIconRow}>
              <Text style={styles.kpiLabel}>POR ATENDER</Text>
              <MassIcon name="clipboard" size={14} color="#D97706" />
            </View>
            <Text style={[styles.kpiValue, { color: '#D97706' }]}>{metrics.activeCount}</Text>
            <Text style={[styles.kpiSub, { color: COLORS.massBlue, fontWeight: '800' }]}>
              Ver pedidos →
            </Text>
          </TouchableOpacity>
        </View>

        {/* TARJETA 2: Control Operativo de Recepción por Sede (HU-12) */}
        <View style={[styles.panelCard, SHADOWS.card]}>
          <View style={styles.panelHeaderRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.panelTitle}>Atención de pedidos por tienda</Text>
              <Text style={styles.panelSub}>
                Pausa una tienda si están descargando mercadería o hay mucha fila en caja
              </Text>
            </View>
          </View>

          {/* Selector de motivo estándar antes de pausar */}
          <View style={styles.reasonsList}>
            {PAUSE_REASONS.map(reason => {
              const isPicked = selectedReason === reason;
              return (
                <TouchableOpacity
                  key={reason}
                  style={[styles.reasonChip, isPicked && styles.reasonChipActive]}
                  onPress={() => setSelectedReason(reason)}>
                  <Text
                    style={[
                      styles.reasonChipText,
                      isPicked && styles.reasonChipTextActive,
                    ]}>
                    {reason}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Lista de Sedes (prioriza pausadas y con cola activa; expandible a las 15 sedes) */}
          {(() => {
            const allList =
              scopeSedeId === 'ALL'
                ? [...(state.stores || [])].sort((a, b) => {
                    if (a.pausada !== b.pausada) return a.pausada ? -1 : 1;
                    return (queueByStore[b.id] || 0) - (queueByStore[a.id] || 0);
                  })
                : currentStore
                ? [currentStore]
                : [];
            const visibleStores =
              scopeSedeId === 'ALL' && !showAllStores ? allList.slice(0, 4) : allList;

            return (
              <>
                {visibleStores.map(st => {
                  const qCount = queueByStore[st.id] || 0;
                  return (
                    <View
                      key={st.id}
                      style={[styles.storeCtrlRow, st.pausada && styles.storeCtrlRowPaused]}>
                      <View
                        style={[
                          styles.storeStatusIcon,
                          { backgroundColor: st.pausada ? '#FEF3C7' : '#DCFCE7' },
                        ]}>
                        <MassIcon
                          name={st.pausada ? 'pause-circle' : 'play-circle'}
                          size={19}
                          color={st.pausada ? '#B45309' : '#15803D'}
                        />
                      </View>

                      <View style={{ flex: 1 }}>
                        <Text style={styles.storeCtrlName}>{st.nombre}</Text>
                        <Text
                          style={[
                            styles.storeCtrlMeta,
                            st.pausada && { color: '#B45309', fontWeight: '700' },
                          ]}
                          numberOfLines={2}>
                          {st.pausada
                            ? `Pausada: ${st.motivoPausa}`
                            : `Atendiendo normal • ${qCount} pendientes`}
                        </Text>
                      </View>

                      <TouchableOpacity
                        style={[
                          styles.toggleActionBtn,
                          st.pausada ? styles.toggleBtnResume : styles.toggleBtnPause,
                        ]}
                        onPress={() => toggleStorePause(st.id, !st.pausada, selectedReason)}>
                        <Text
                          style={[
                            styles.toggleActionText,
                            st.pausada ? styles.toggleTextResume : styles.toggleTextPause,
                          ]}>
                          {st.pausada ? 'Reanudar' : 'Pausar'}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  );
                })}

                {scopeSedeId === 'ALL' && allList.length > 4 && (
                  <TouchableOpacity
                    style={styles.expandStoresBtn}
                    activeOpacity={0.8}
                    onPress={() => setShowAllStores(prev => !prev)}>
                    <Text style={styles.expandStoresBtnText}>
                      {showAllStores
                        ? 'Mostrar menos tiendas'
                        : `Ver las ${allList.length} tiendas`}
                    </Text>
                    <MassIcon
                      name={showAllStores ? 'arrow-up' : 'chevron-down'}
                      size={14}
                      color={COLORS.massBlue}
                    />
                  </TouchableOpacity>
                )}
              </>
            );
          })()}
        </View>

        {/* TARJETA 3: Monitor en Tiempo Real de Últimos Pedidos */}
        <View style={[styles.panelCard, SHADOWS.card]}>
          <View style={styles.panelHeaderRow}>
            <Text style={styles.panelTitle}>Últimos pedidos</Text>
            <TouchableOpacity onPress={onOpenOperatorTray}>
              <Text style={styles.linkText}>Ver todos →</Text>
            </TouchableOpacity>
          </View>

          {metrics.recentOrders.map(ord => {
            const pin4 = normalizePin4(ord.pickupPin, ord.id);
            return (
              <View key={ord.id} style={styles.liveOrderRow}>
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={styles.liveOrderCode}>#{ord.id}</Text>
                    <Text style={styles.liveOrderPin}>Clave {pin4}</Text>
                    <Text style={styles.liveOrderTotal}>
                      S/ {Number(ord.total || 0).toFixed(2)}
                    </Text>
                  </View>
                  <Text style={styles.liveOrderSub} numberOfLines={1}>
                    {ord.clienteNombre} • {ord.tipoServicio} ({ord.sedeNombre.replace(/^Mass\s+/i, '')})
                  </Text>
                </View>
                <StatusChip status={ord.estado} serviceType={ord.tipoServicio} />
              </View>
            );
          })}
        </View>

        {/* TARJETA 4: Distribución por Modalidad y Medio de Pago */}
        <View style={[styles.panelCard, SHADOWS.card]}>
          <Text style={styles.panelTitle}>Cómo compran hoy</Text>

          <View style={styles.splitRow}>
            <View style={styles.splitBox}>
              <MassIcon name="store" size={16} color={COLORS.massBlue} />
              <Text style={styles.splitCount}>{metrics.pickupCount}</Text>
              <Text style={styles.splitLabel}>Recojo en tienda ({metrics.pickupPct}%)</Text>
            </View>
            <View style={styles.splitBox}>
              <MassIcon name="motorcycle" size={16} color={COLORS.massBlue} />
              <Text style={styles.splitCount}>{metrics.deliveryCount}</Text>
              <Text style={styles.splitLabel}>
                Delivery ({100 - metrics.pickupPct}%)
              </Text>
            </View>
          </View>

          <View style={styles.payBreakdownRow}>
            <View style={styles.payStatPill}>
              <Text style={styles.payStatTitle}>Yape</Text>
              <Text style={styles.payStatNum}>{metrics.yapeCount}</Text>
            </View>
            <View style={styles.payStatPill}>
              <Text style={styles.payStatTitle}>Plin</Text>
              <Text style={styles.payStatNum}>{metrics.plinCount}</Text>
            </View>
            <View style={styles.payStatPill}>
              <Text style={styles.payStatTitle}>Tarjeta</Text>
              <Text style={styles.payStatNum}>{metrics.cardCount}</Text>
            </View>
          </View>
        </View>

        {/* TARJETA 5: Alertas de Reposición en Góndola conectadas a Inventario */}
        <View style={[styles.panelCard, SHADOWS.card]}>
          <View style={styles.panelHeaderRow}>
            <Text style={styles.panelTitle}>Productos con poco stock</Text>
            {onOpenInventory && (
              <TouchableOpacity onPress={onOpenInventory}>
                <Text style={styles.linkText}>Ir a Stock →</Text>
              </TouchableOpacity>
            )}
          </View>

          {metrics.lowStockProducts.map(prod => {
            const isCritical = Number(prod.stock || 0) <= 20;
            return (
              <View key={prod.id} style={styles.stockRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.stockProdName} numberOfLines={1}>
                    {prod.nombre}
                  </Text>
                  <Text style={styles.stockProdSku}>
                    {prod.marca} • {prod.sku}
                  </Text>
                </View>
                <View
                  style={[
                    styles.stockCountBadge,
                    isCritical && { backgroundColor: '#FEF2F2', borderColor: '#FECACA' },
                  ]}>
                  <Text
                    style={[
                      styles.stockCountText,
                      isCritical && { color: COLORS.massRed },
                    ]}>
                    {prod.stock} und.
                  </Text>
                </View>
              </View>
            );
          })}

          {onOpenInventory && (
            <PrimaryButton
              label="Reponer productos en tienda"
              icon="package"
              variant="outline"
              onPress={onOpenInventory}
              style={{ marginTop: 4, height: 44 }}
            />
          )}
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  roleCaption: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massYellow,
    letterSpacing: 0.7,
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  apiPill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  apiDot: { width: 7, height: 7, borderRadius: 4 },
  apiPillText: { fontSize: 10, fontWeight: '700', color: '#FFFFFF', paddingRight: 2 },
  scopeRow: { gap: 8, paddingRight: 8 },
  scopePill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  scopePillActive: { backgroundColor: COLORS.massYellow },
  scopePillText: { fontSize: 11, fontWeight: '600', color: '#E2E8F0' },
  scopePillTextActive: { color: COLORS.massBlueDark, fontWeight: '800' },
  scrollContent: { padding: 16, paddingBottom: 32, gap: 14 },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiCard: {
    width: '48.3%',
    backgroundColor: COLORS.surface,
    borderRadius: 15,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  kpiLabel: { fontSize: 9, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.4 },
  kpiValue: {
    fontSize: 20,
    fontWeight: '900',
    color: COLORS.massBlue,
    marginTop: 5,
    fontVariant: ['tabular-nums'],
  },
  kpiSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 3 },
  panelCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 11,
  },
  panelHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  panelTitle: { fontSize: 14, fontWeight: '800', color: COLORS.textPrimary },
  panelSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  linkText: { fontSize: 11, fontWeight: '800', color: COLORS.massBlue },
  reasonsList: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  reasonChip: {
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  reasonChipActive: {
    backgroundColor: COLORS.massBlueLight,
    borderColor: COLORS.massBlue,
  },
  reasonChipText: { fontSize: 10, fontWeight: '600', color: COLORS.textSecondary },
  reasonChipTextActive: { color: COLORS.massBlue, fontWeight: '800' },
  storeCtrlRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  storeCtrlRowPaused: {
    backgroundColor: '#FFFBEB',
    borderColor: '#FCD34D',
  },
  storeStatusIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeCtrlName: { fontSize: 13, fontWeight: '800', color: COLORS.textPrimary },
  storeCtrlMeta: { fontSize: 11, color: COLORS.textSecondary, marginTop: 1 },
  toggleActionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  toggleBtnPause: {
    backgroundColor: '#FFF5F5',
    borderColor: '#FECACA',
  },
  toggleBtnResume: {
    backgroundColor: COLORS.massYellow,
    borderColor: COLORS.massYellowDark,
  },
  toggleActionText: { fontSize: 11, fontWeight: '800' },
  toggleTextPause: { color: COLORS.massRed },
  toggleTextResume: { color: COLORS.massBlueDark },
  expandStoresBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: COLORS.massBlueLight,
  },
  expandStoresBtnText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  liveOrderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  liveOrderCode: { fontSize: 13, fontWeight: '900', color: COLORS.massBlue },
  liveOrderPin: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massBlueDark,
    backgroundColor: COLORS.massYellowLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
  },
  liveOrderTotal: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  liveOrderSub: { fontSize: 11, color: COLORS.textSecondary, marginTop: 2 },
  splitRow: { flexDirection: 'row', gap: 10 },
  splitBox: {
    flex: 1,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 3,
  },
  splitCount: { fontSize: 18, fontWeight: '900', color: COLORS.textPrimary },
  splitLabel: { fontSize: 11, fontWeight: '600', color: COLORS.textSecondary },
  payBreakdownRow: { flexDirection: 'row', gap: 8 },
  payStatPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: COLORS.massBlueLight,
  },
  payStatTitle: { fontSize: 11, fontWeight: '700', color: COLORS.massBlue },
  payStatNum: { fontSize: 13, fontWeight: '900', color: COLORS.massBlueDark },
  stockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  stockProdName: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  stockProdSku: { fontSize: 10, color: COLORS.textMuted, marginTop: 1 },
  stockCountBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  stockCountText: { fontSize: 11, fontWeight: '800', color: COLORS.textSecondary },
});
