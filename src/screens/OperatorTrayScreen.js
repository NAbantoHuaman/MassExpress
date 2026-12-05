// src/screens/OperatorTrayScreen.js
// Bandeja Operativa de Sala para el Operario Multifuncional y Supervisor (HU-10 y HU-11):
// - Recepción en vivo de pedidos pagados de cualquier sede o de la sede asignada
// - Checklist táctil con barra de avance por SKU en góndola
// - Validación estricta de código PIN numérico de 4 dígitos para cerrar la entrega

import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
} from 'react-native';
import { useMass } from '../context/MassContext';
import {
  ORDER_STATUS,
  SERVICE_TYPES,
  PRIORITY_LEVELS,
  normalizePin4,
} from '../models/OrderModel';
import { COLORS, GRADIENTS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { StatusChip } from '../components/StatusChip';
import { PaymentBadge } from '../components/PaymentBadge';
import { GradientView, PrimaryButton } from '../components/ui';

export const OperatorTrayScreen = () => {
  const {
    state,
    toggleOrderChecklistItem,
    markOrderReadyForPickup,
    deliverOrderWithPin,
    refreshOperationalData,
  } = useMass();

  const allOrders = state.allOrders || state.orders || [];

  // Por defecto mostramos "Todas" con conteo por sede para que cualquier pedido recién creado sea visible de inmediato
  const [selectedSedeFilter, setSelectedSedeFilter] = useState('ALL');
  const [tabFilter, setTabFilter] = useState('active'); // 'active' | 'done'
  const [pinInputs, setPinInputs] = useState({});
  const [pinErrors, setPinErrors] = useState({});
  const [deliveredModalOrder, setDeliveredModalOrder] = useState(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const pinInputRefs = useRef({});

  useEffect(() => {
    refreshOperationalData().catch(() => {});
  }, [refreshOperationalData]);

  const activeByStoreMap = useMemo(() => {
    const map = { ALL: 0 };
    (state.stores || []).forEach(s => {
      map[s.id] = 0;
    });
    allOrders.forEach(o => {
      if (o.estado === ORDER_STATUS.PENDIENTE || o.estado === ORDER_STATUS.EN_ATENCION) {
        map.ALL += 1;
        if (o.sedeId) {
          map[o.sedeId] = (map[o.sedeId] || 0) + 1;
        }
      }
    });
    return map;
  }, [allOrders, state.stores]);

  const counts = useMemo(() => {
    const byStore =
      selectedSedeFilter === 'ALL'
        ? allOrders
        : allOrders.filter(o => o.sedeId === selectedSedeFilter);
    const pendingPick = byStore.filter(o => o.estado === ORDER_STATUS.PENDIENTE).length;
    const waitingPin = byStore.filter(o => o.estado === ORDER_STATUS.EN_ATENCION).length;
    const done = byStore.filter(o => o.estado === ORDER_STATUS.FINALIZADO).length;
    return {
      pendingPick,
      waitingPin,
      active: pendingPick + waitingPin,
      done,
    };
  }, [allOrders, selectedSedeFilter]);

  const scopedOrders = useMemo(() => {
    const byStore =
      selectedSedeFilter === 'ALL'
        ? allOrders
        : allOrders.filter(o => o.sedeId === selectedSedeFilter);

    const filtered = byStore.filter(o => {
      if (tabFilter === 'active') {
        return o.estado === ORDER_STATUS.PENDIENTE || o.estado === ORDER_STATUS.EN_ATENCION;
      }
      return o.estado === ORDER_STATUS.FINALIZADO;
    });

    return [...filtered].sort((a, b) => {
      if (tabFilter === 'active') {
        const rankEstado = st => (st === ORDER_STATUS.PENDIENTE ? 0 : 1);
        if (rankEstado(a.estado) !== rankEstado(b.estado)) {
          return rankEstado(a.estado) - rankEstado(b.estado);
        }
        if (a.prioridad === PRIORITY_LEVELS.ALTA && b.prioridad !== PRIORITY_LEVELS.ALTA) {
          return -1;
        }
        if (b.prioridad === PRIORITY_LEVELS.ALTA && a.prioridad !== PRIORITY_LEVELS.ALTA) {
          return 1;
        }
      }
      const numA = parseInt(String(a.id || '').replace(/\D/g, ''), 10) || 0;
      const numB = parseInt(String(b.id || '').replace(/\D/g, ''), 10) || 0;
      return numB - numA;
    });
  }, [allOrders, selectedSedeFilter, tabFilter]);

  const handleManualRefresh = async () => {
    setIsSyncing(true);
    await refreshOperationalData(selectedSedeFilter === 'ALL' ? undefined : selectedSedeFilter);
    setIsSyncing(false);
  };

  const handlePinChange = (orderId, val) => {
    const digitsOnly = String(val || '')
      .replace(/\D/g, '')
      .slice(0, 4);
    setPinInputs(prev => ({ ...prev, [orderId]: digitsOnly }));
    if (pinErrors[orderId]) {
      setPinErrors(prev => ({ ...prev, [orderId]: '' }));
    }
  };

  const handleConfirmDelivery = async order => {
    const typedPin = (pinInputs[order.id] || '').trim();
    const res = await deliverOrderWithPin(order.id, typedPin);
    if (!res.ok) {
      setPinErrors(prev => ({ ...prev, [order.id]: res.error }));
      return;
    }
    setPinErrors(prev => ({ ...prev, [order.id]: '' }));
    setPinInputs(prev => ({ ...prev, [order.id]: '' }));
    setDeliveredModalOrder({ ...order, validatedPin: typedPin });
  };

  return (
    <View style={styles.container}>
      {/* Cabecera Operativa Corporativa */}
      <GradientView colors={GRADIENTS.hero} style={styles.header}>
        <View style={styles.headerTop}>
          <View style={{ flex: 1 }}>
            <Text style={styles.roleTag}>ATENCIÓN EN TIENDA</Text>
            <Text style={styles.headerTitle}>Pedidos por atender</Text>
          </View>

          <TouchableOpacity
            style={styles.syncBtn}
            activeOpacity={0.8}
            onPress={handleManualRefresh}>
            <MassIcon
              name={isSyncing ? 'loader' : 'refresh'}
              size={13}
              color={COLORS.massYellow}
            />
            <Text style={styles.syncBtnText}>
              {isSyncing ? 'Actualizando' : 'Actualizar'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Filtro Rápido por Sede con Conteo Activo */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.storePillsRow}>
          <TouchableOpacity
            style={[
              styles.storeFilterPill,
              selectedSedeFilter === 'ALL' && styles.storeFilterPillActive,
            ]}
            onPress={() => setSelectedSedeFilter('ALL')}>
            <Text
              style={[
                styles.storeFilterText,
                selectedSedeFilter === 'ALL' && styles.storeFilterTextActive,
              ]}>
              Todas ({activeByStoreMap.ALL || 0})
            </Text>
          </TouchableOpacity>

          {(state.stores || []).map(st => {
            const isSel = selectedSedeFilter === st.id;
            const stCount = activeByStoreMap[st.id] || 0;
            const isAssigned = state.user?.sedeAsignadaId === st.id;
            return (
              <TouchableOpacity
                key={st.id}
                style={[styles.storeFilterPill, isSel && styles.storeFilterPillActive]}
                onPress={() => setSelectedSedeFilter(st.id)}>
                <Text
                  style={[styles.storeFilterText, isSel && styles.storeFilterTextActive]}
                  numberOfLines={1}>
                  {st.nombre.replace(/^Mass\s+/i, '')}
                  {isAssigned ? ' • Tu tienda' : ''} ({stCount})
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>
      </GradientView>

      {/* Franja de Contadores Operativos en Vivo */}
      <View style={styles.summaryStrip}>
        <View style={[styles.summaryBox, SHADOWS.card]}>
          <Text style={styles.summaryLabel}>POR ARMAR</Text>
          <Text style={[styles.summaryValue, { color: '#B45309' }]}>{counts.pendingPick}</Text>
        </View>
        <View style={[styles.summaryBox, SHADOWS.card]}>
          <Text style={styles.summaryLabel}>POR ENTREGAR</Text>
          <Text style={[styles.summaryValue, { color: COLORS.massBlue }]}>{counts.waitingPin}</Text>
        </View>
        <View style={[styles.summaryBox, SHADOWS.card]}>
          <Text style={styles.summaryLabel}>ENTREGADOS</Text>
          <Text style={[styles.summaryValue, { color: '#15803D' }]}>{counts.done}</Text>
        </View>
      </View>

      {/* Pestañas: En Cola vs Historial Cerrado */}
      <View style={styles.tabsWrapper}>
        <TouchableOpacity
          style={[styles.tabBtn, tabFilter === 'active' && [styles.tabBtnActive, SHADOWS.card]]}
          onPress={() => setTabFilter('active')}>
          <MassIcon
            name="clipboard"
            size={15}
            color={tabFilter === 'active' ? COLORS.massBlue : COLORS.textMuted}
          />
          <Text style={[styles.tabBtnText, tabFilter === 'active' && styles.tabBtnTextActive]}>
            Pendientes ({counts.active})
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.tabBtn, tabFilter === 'done' && [styles.tabBtnActive, SHADOWS.card]]}
          onPress={() => setTabFilter('done')}>
          <MassIcon
            name="check-circle"
            size={15}
            color={tabFilter === 'done' ? '#15803D' : COLORS.textMuted}
          />
          <Text style={[styles.tabBtnText, tabFilter === 'done' && styles.tabBtnTextActive]}>
            Entregados ({counts.done})
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {scopedOrders.length === 0 ? (
          <View style={[styles.emptyCard, SHADOWS.card]}>
            <View style={styles.emptyIconCircle}>
              <MassIcon name="package" size={30} color={COLORS.massBlue} />
            </View>
            <Text style={styles.emptyTitle}>
              {tabFilter === 'active'
                ? 'No hay pedidos pendientes aquí'
                : 'Todavía no hay pedidos entregados aquí'}
            </Text>
            <Text style={styles.emptySub}>
              Cuando un cliente haga una compra aparecerá en esta lista al instante.
            </Text>
          </View>
        ) : (
          scopedOrders.map(order => {
            const isPickup = order.tipoServicio === SERVICE_TYPES.PICKUP;
            const checkedList = Array.isArray(order.checkedItems) ? order.checkedItems : [];
            const totalItems = (order.items || []).length;
            const pickedCount = (order.items || []).filter(it =>
              checkedList.includes(it.id)
            ).length;
            const pickPct = totalItems > 0 ? Math.round((pickedCount / totalItems) * 100) : 0;
            const allPicked = totalItems > 0 && pickedCount >= totalItems;
            const currentPinVal = pinInputs[order.id] || '';
            const pinError = pinErrors[order.id] || '';
            const realOrderPin = normalizePin4(order.pickupPin, order.id);
            const assignedDriver =
              !isPickup && order.driverId
                ? (state.drivers || []).find(d => d.id === order.driverId) || null
                : null;

            return (
              <View key={order.id} style={[styles.orderCard, SHADOWS.card]}>
                {/* Encabezado de Orden */}
                <View style={styles.cardTopBar}>
                  <View style={styles.codeRow}>
                    <Text style={styles.orderCode}>#{order.id}</Text>
                    {!isPickup && order.prioridad === PRIORITY_LEVELS.ALTA && (
                      <View style={styles.turboBadge}>
                        <MassIcon name="bolt" size={11} color="#92400E" />
                        <Text style={styles.turboBadgeText}>RÁPIDO</Text>
                      </View>
                    )}
                    <Text style={styles.timeText}>{order.fechaRegistro}</Text>
                  </View>
                  <StatusChip status={order.estado} serviceType={order.tipoServicio} />
                </View>

                {/* Ficha Operativa del Pedido */}
                <View style={styles.metaBox}>
                  <View style={styles.metaLine}>
                    <View
                      style={[
                        styles.modalityPill,
                        { backgroundColor: isPickup ? COLORS.massBlueLight : '#FEF3C7' },
                      ]}>
                      <MassIcon
                        name={isPickup ? 'store' : 'motorcycle'}
                        size={12}
                        color={isPickup ? COLORS.massBlue : '#92400E'}
                      />
                      <Text
                        style={[
                          styles.modalityText,
                          { color: isPickup ? COLORS.massBlue : '#92400E' },
                        ]}>
                        {order.tipoServicio}
                      </Text>
                    </View>
                    <Text style={styles.metaStoreName} numberOfLines={1}>
                      {order.sedeNombre}
                    </Text>
                  </View>

                  <View style={styles.metaLine}>
                    <MassIcon name="user" size={14} color={COLORS.textSecondary} />
                    <Text style={styles.metaCustomer}>
                      {order.clienteNombre} • +51 {order.telefono}
                    </Text>
                  </View>

                  {order.descripcion ? (
                    <View style={styles.metaLine}>
                      <MassIcon name="map-pin" size={14} color={COLORS.textSecondary} />
                      <Text style={styles.metaText} numberOfLines={2}>
                        {order.descripcion}
                      </Text>
                    </View>
                  ) : null}

                  <View style={styles.paymentRow}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                      <PaymentBadge type={order.metodoPago} size={24} />
                      <Text style={styles.metaStrong}>
                        {order.metodoPago}
                        {order.payment?.codigoOperacion
                          ? ` • ${order.payment.codigoOperacion}`
                          : ''}
                      </Text>
                    </View>
                    <Text style={styles.totalAmount}>
                      S/ {Number(order.total || 0).toFixed(2)}
                    </Text>
                  </View>
                </View>

                {/* Paso 1: Checklist de retiro de productos en góndola (HU-10) */}
                <View style={styles.checklistSection}>
                  <View style={styles.checklistHeader}>
                    <Text style={styles.sectionSubtitle}>
                      Productos del pedido ({pickedCount}/{totalItems})
                    </Text>
                    <Text
                      style={[
                        styles.progressTag,
                        allPicked && { color: '#15803D', fontWeight: '800' },
                      ]}>
                      {order.estado === ORDER_STATUS.FINALIZADO
                        ? 'Completo'
                        : allPicked
                        ? 'Bolsa completa'
                        : `Faltan ${Math.max(0, totalItems - pickedCount)}`}
                    </Text>
                  </View>

                  <View style={styles.pickBarTrack}>
                    <View
                      style={[
                        styles.pickBarFill,
                        {
                          width: `${order.estado === ORDER_STATUS.FINALIZADO ? 100 : pickPct}%`,
                          backgroundColor: allPicked ? '#16A34A' : COLORS.massBlue,
                        },
                      ]}
                    />
                  </View>

                  {(order.items || []).map((item, idx) => {
                    const isChecked =
                      order.estado === ORDER_STATUS.FINALIZADO ||
                      checkedList.includes(item.id);
                    return (
                      <TouchableOpacity
                        key={`${order.id}-${item.id || idx}`}
                        disabled={order.estado === ORDER_STATUS.FINALIZADO}
                        activeOpacity={0.75}
                        onPress={() => toggleOrderChecklistItem(order.id, item.id)}
                        style={[styles.checkItemRow, isChecked && styles.checkItemRowDone]}>
                        <View style={[styles.checkbox, isChecked && styles.checkboxChecked]}>
                          {isChecked && (
                            <MassIcon name="check" size={12} color="#FFFFFF" strokeWidth={3} />
                          )}
                        </View>
                        <View style={styles.qtyChip}>
                          <Text
                            style={[styles.itemQtyBadge, isChecked && styles.itemQtyBadgeDone]}>
                            {item.qty}x
                          </Text>
                        </View>
                        <View style={{ flex: 1 }}>
                          <Text
                            style={[styles.itemName, isChecked && styles.itemNameDone]}
                            numberOfLines={1}>
                            {item.nombre}
                          </Text>
                          {item.sku ? (
                            <Text style={styles.itemSku}>
                              SKU {item.sku}
                              {item.unidad ? ` • ${item.unidad}` : ''}
                            </Text>
                          ) : null}
                        </View>
                      </TouchableOpacity>
                    );
                  })}

                  {order.estado === ORDER_STATUS.PENDIENTE && (
                    <TouchableOpacity
                      style={[
                        styles.readyBtn,
                        allPicked ? styles.readyBtnHighlighted : styles.readyBtnPrimary,
                      ]}
                      activeOpacity={0.85}
                      onPress={() => markOrderReadyForPickup(order.id)}>
                      <MassIcon
                        name={isPickup ? 'shopping-bag' : 'motorcycle'}
                        size={16}
                        color={allPicked ? COLORS.massBlueDark : '#FFFFFF'}
                      />
                      <Text
                        style={[
                          styles.readyBtnText,
                          { color: allPicked ? COLORS.massBlueDark : '#FFFFFF' },
                        ]}>
                        {isPickup
                          ? 'Dejar bolsa lista para recojo'
                          : 'Enviar bolsa con el motorizado'}
                      </Text>
                    </TouchableOpacity>
                  )}
                </View>

                {/* Paso 2: Cierre de entrega diferenciado entre Recojo en Tienda (PIN en ventanilla) vs Delivery (confirmación con repartidor en domicilio) */}
                {order.estado === ORDER_STATUS.FINALIZADO ? (
                  <View style={styles.deliveredStamp}>
                    <MassIcon name="check-circle" size={16} color="#15803D" />
                    <Text style={styles.deliveredStampText}>
                      {isPickup
                        ? `Entregado en tienda con clave ${realOrderPin}`
                        : `Entregado al cliente con clave ${realOrderPin}`}
                    </Text>
                  </View>
                ) : isPickup ? (
                  <View
                    style={[
                      styles.pinValidationBox,
                      order.estado === ORDER_STATUS.EN_ATENCION && styles.pinValidationBoxActive,
                    ]}>
                    <View style={styles.pinHeaderRow}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                        <MassIcon name="key" size={15} color={COLORS.massBlue} />
                        <Text style={styles.pinBoxTitle}>
                          Clave del cliente (4 números)
                        </Text>
                      </View>
                      <TouchableOpacity
                        onPress={() => handlePinChange(order.id, realOrderPin)}
                        hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}>
                        <Text style={styles.demoPinHint}>Clave: {realOrderPin}</Text>
                      </TouchableOpacity>
                    </View>

                    <View style={styles.pinRow}>
                      <TouchableOpacity
                        activeOpacity={0.85}
                        onPress={() => pinInputRefs.current[order.id]?.focus()}
                        style={styles.pinDigitsPreview}>
                        {[0, 1, 2, 3].map(slot => {
                          const digitChar = currentPinVal[slot] || '';
                          return (
                            <View
                              key={slot}
                              style={[
                                styles.pinDigitSlot,
                                digitChar ? styles.pinDigitSlotFilled : null,
                                pinError ? styles.pinDigitSlotError : null,
                              ]}>
                              <Text style={styles.pinDigitText}>{digitChar || '•'}</Text>
                            </View>
                          );
                        })}
                      </TouchableOpacity>

                      <TextInput
                        ref={el => {
                          pinInputRefs.current[order.id] = el;
                        }}
                        style={[
                          styles.pinInput,
                          { letterSpacing: currentPinVal.length > 0 ? 4 : 0 },
                        ]}
                        value={currentPinVal}
                        onChangeText={val => handlePinChange(order.id, val)}
                        keyboardType="number-pad"
                        maxLength={4}
                        placeholder="Ingresar PIN"
                        placeholderTextColor={COLORS.textMuted}
                      />
                    </View>

                    {pinError ? (
                      <View style={styles.pinErrorRow}>
                        <MassIcon name="alert-circle" size={13} color={COLORS.massRed} />
                        <Text style={styles.pinErrorText}>{pinError}</Text>
                      </View>
                    ) : null}

                    <PrimaryButton
                      label="Confirmar entrega"
                      icon="check-circle"
                      variant={
                        currentPinVal.length === 4
                          ? 'yellow'
                          : order.estado === ORDER_STATUS.EN_ATENCION
                          ? 'blue'
                          : 'outline'
                      }
                      onPress={() => handleConfirmDelivery(order)}
                      style={{ marginTop: 10, height: 46 }}
                    />
                  </View>
                ) : order.estado === ORDER_STATUS.EN_ATENCION ? (
                  <View style={styles.deliveryInRouteBox}>
                    <View style={styles.deliveryInRouteHeader}>
                      <MassIcon name="motorcycle" size={16} color={COLORS.massBlue} />
                      <Text style={styles.deliveryInRouteTitle}>En ruta con el motorizado</Text>
                    </View>
                    <Text style={styles.deliveryInRouteText}>
                      {assignedDriver
                        ? `${assignedDriver.nombre} (${assignedDriver.placa})`
                        : 'El repartidor asignado'}{' '}
                      lleva la bolsa al domicilio. El pedido se marcará entregado cuando el cliente
                      confirme su clave al recibir.
                    </Text>
                  </View>
                ) : null}
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Modal de Confirmación de Cierre por PIN */}
      <Modal
        visible={Boolean(deliveredModalOrder)}
        transparent
        animationType="fade"
        onRequestClose={() => setDeliveredModalOrder(null)}>
        <View style={styles.modalOverlay}>
          <View style={[styles.modalCard, SHADOWS.floating]}>
            <View style={styles.modalSuccessIcon}>
              <MassIcon name="check-circle" size={38} color="#15803D" strokeWidth={2.5} />
            </View>
            <Text style={styles.modalTitle}>¡Pedido entregado!</Text>
            <Text style={styles.modalDesc}>
              El pedido #{deliveredModalOrder?.id} de {deliveredModalOrder?.clienteNombre} quedó
              registrado como entregado con la clave {deliveredModalOrder?.validatedPin}.
            </Text>
            <PrimaryButton
              label="Seguir atendiendo"
              variant="yellow"
              onPress={() => setDeliveredModalOrder(null)}
              style={{ width: '100%', marginTop: 14 }}
            />
          </View>
        </View>
      </Modal>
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
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
    gap: 8,
  },
  roleTag: {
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
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  syncBtnText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF', paddingRight: 2 },
  storePillsRow: { gap: 8, paddingRight: 8 },
  storeFilterPill: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  storeFilterPillActive: {
    backgroundColor: COLORS.massYellow,
  },
  storeFilterText: { fontSize: 11, fontWeight: '600', color: '#E2E8F0' },
  storeFilterTextActive: { color: COLORS.massBlueDark, fontWeight: '800' },
  summaryStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 16,
    marginTop: 12,
  },
  summaryBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 12,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.4,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: '900',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  tabsWrapper: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 10,
    marginBottom: 4,
    backgroundColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    gap: 6,
  },
  tabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: 9,
  },
  tabBtnActive: { backgroundColor: '#FFFFFF' },
  tabBtnText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  tabBtnTextActive: { color: COLORS.massBlue, fontWeight: '800' },
  listContent: { padding: 16, paddingBottom: 32, gap: 14 },
  emptyCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 18,
    padding: 26,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 12,
  },
  emptyIconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: COLORS.massBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  emptyTitle: { fontSize: 15, fontWeight: '800', color: COLORS.textPrimary, textAlign: 'center' },
  emptySub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 6,
    lineHeight: 18,
  },
  orderCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 12,
  },
  cardTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  codeRow: { flexDirection: 'row', alignItems: 'center', gap: 7, flexShrink: 1 },
  orderCode: { fontSize: 16, fontWeight: '900', color: COLORS.massBlue },
  turboBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  turboBadgeText: { fontSize: 10, fontWeight: '800', color: '#92400E' },
  timeText: { fontSize: 10, color: COLORS.textMuted, fontWeight: '600' },
  metaBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 11,
    gap: 7,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metaLine: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  modalityPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 7,
  },
  modalityText: { fontSize: 11, fontWeight: '800' },
  metaStoreName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textPrimary,
    flex: 1,
  },
  metaCustomer: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  metaStrong: { fontSize: 11, fontWeight: '700', color: COLORS.textSecondary },
  metaText: { fontSize: 11, fontWeight: '500', color: COLORS.textSecondary, flex: 1 },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 5,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
  },
  totalAmount: {
    fontSize: 14,
    fontWeight: '900',
    color: COLORS.massBlueDark,
    fontVariant: ['tabular-nums'],
  },
  checklistSection: { gap: 7 },
  checklistHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionSubtitle: { fontSize: 12, fontWeight: '800', color: COLORS.textPrimary },
  progressTag: { fontSize: 11, fontWeight: '600', color: COLORS.textMuted },
  pickBarTrack: {
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 2,
  },
  pickBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  checkItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  checkItemRowDone: {
    backgroundColor: '#F0FDF4',
    borderColor: '#BBF7D0',
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.6,
    borderColor: '#94A3B8',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxChecked: {
    backgroundColor: '#16A34A',
    borderColor: '#16A34A',
  },
  qtyChip: {
    minWidth: 26,
    paddingHorizontal: 5,
    paddingVertical: 2,
    borderRadius: 6,
    backgroundColor: COLORS.massBlueLight,
    alignItems: 'center',
  },
  itemQtyBadge: {
    fontSize: 11,
    fontWeight: '900',
    color: COLORS.massBlue,
  },
  itemQtyBadgeDone: { color: '#15803D' },
  itemName: { fontSize: 12, fontWeight: '600', color: COLORS.textPrimary },
  itemNameDone: { color: '#166534', textDecorationLine: 'line-through' },
  itemSku: { fontSize: 10, color: COLORS.textMuted, marginTop: 1 },
  readyBtn: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  readyBtnPrimary: {
    backgroundColor: COLORS.massBlue,
    borderColor: COLORS.massBlue,
  },
  readyBtnHighlighted: {
    backgroundColor: COLORS.massYellow,
    borderColor: COLORS.massYellowDark,
  },
  readyBtnText: { fontSize: 12, fontWeight: '800', color: '#FFFFFF' },
  pinValidationBox: {
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  pinValidationBoxActive: {
    backgroundColor: '#F0F7FF',
    borderColor: '#93C5FD',
  },
  pinHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  pinBoxTitle: { fontSize: 12, fontWeight: '800', color: COLORS.textPrimary },
  demoPinHint: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.massBlue,
    textDecorationLine: 'underline',
  },
  pinRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pinDigitsPreview: {
    flexDirection: 'row',
    gap: 6,
  },
  pinDigitSlot: {
    width: 35,
    height: 42,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinDigitSlotFilled: {
    borderColor: COLORS.massBlue,
    backgroundColor: COLORS.massBlueLight,
  },
  pinDigitSlotError: {
    borderColor: COLORS.massRed,
    backgroundColor: '#FFF5F5',
  },
  pinDigitText: { fontSize: 16, fontWeight: '900', color: COLORS.massBlue },
  pinInput: {
    flex: 1,
    height: 42,
    backgroundColor: '#FFFFFF',
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: 10,
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    letterSpacing: 2,
  },
  pinErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 7,
  },
  pinErrorText: { fontSize: 11, fontWeight: '600', color: COLORS.massRed, flex: 1 },
  deliveryInRouteBox: {
    backgroundColor: '#EFF6FF',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    gap: 5,
  },
  deliveryInRouteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  deliveryInRouteTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  deliveryInRouteText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  deliveredStamp: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
    backgroundColor: '#DCFCE7',
  },
  deliveredStampText: { fontSize: 12, fontWeight: '800', color: '#15803D' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 24,
    alignItems: 'center',
  },
  modalSuccessIcon: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#DCFCE7',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '900', color: '#15803D', textAlign: 'center' },
  modalDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 19,
  },
});
