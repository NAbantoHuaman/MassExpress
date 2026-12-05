// src/screens/OrderDetailEditScreen.js
import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  ActivityIndicator,
  StyleSheet,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useMass } from '../context/MassContext';
import {
  ORDER_STATUS,
  SERVICE_TYPES,
  PRIORITY_LEVELS,
  normalizePin4,
} from '../models/OrderModel';
import { COLORS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { StatusChip } from '../components/StatusChip';
import { RealLeafletMap } from '../components/RealLeafletMap';
import { ConfirmDeleteModal } from '../components/ConfirmDeleteModal';
import { PrimaryButton } from '../components/ui';

export const OrderDetailEditScreen = ({ orderId, onBackList, onReorder }) => {
  const {
    state,
    updateOrder,
    cancelOrder,
    reorderItems,
    deliverOrderWithPin,
  } = useMass();
  const pool = state.allOrders || state.orders || [];
  const order = pool.find(o => o.id === orderId) || state.orders[0] || pool[0];

  const [estado, setEstado] = useState(order?.estado || ORDER_STATUS.PENDIENTE);
  const [driverAtDoor, setDriverAtDoor] = useState(false);
  const [arrivalModalVisible, setArrivalModalVisible] = useState(false);
  const [confirmingDelivery, setConfirmingDelivery] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  // Modal de Edición de Orden (CRUD Update)
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editTelefono, setEditTelefono] = useState(order?.telefono || '');
  const [editDescripcion, setEditDescripcion] = useState(order?.descripcion || '');
  const [editPrioridad, setEditPrioridad] = useState(order?.prioridad || PRIORITY_LEVELS.ALTA);
  const [editError, setEditError] = useState('');

  useEffect(() => {
    if (order) {
      setEstado(order.estado);
    }
  }, [order?.estado]);

  useEffect(() => {
    setDriverAtDoor(false);
  }, [order?.id]);

  if (!order) {
    return null;
  }

  const storeOrigin =
    (state.stores || []).find(s => s.id === order.sedeId) ||
    state.stores?.[0] ||
    state.selectedStore;
  const isPickup = order.tipoServicio === SERVICE_TYPES.PICKUP;
  const pickupPin = normalizePin4(order.pickupPin, order.id);
  const checkedList = Array.isArray(order.checkedItems) ? order.checkedItems : [];
  const totalItemsCount = (order.items || []).length;
  const pickedItemsCount = (order.items || []).filter(it =>
    checkedList.includes(it.id)
  ).length;

  const assignedDriver =
    !isPickup && order.driverId
      ? (state.drivers || []).find(d => d.id === order.driverId) || null
      : null;

  // Callback cuando la moto llega en el mapa: avisa al cliente que dicte su PIN de 4 dígitos (no cierra sin PIN)
  const handleMotorizadoArrived = () => {
    if (!isPickup && estado === ORDER_STATUS.EN_ATENCION && !driverAtDoor) {
      setDriverAtDoor(true);
      setArrivalModalVisible(true);
    }
  };

  // Cierre de entrega Delivery desde el cliente al dictar su clave de 4 dígitos al motorizado
  const handleClientConfirmDelivery = async () => {
    if (confirmingDelivery || isPickup || estado !== ORDER_STATUS.EN_ATENCION) return;
    setConfirmingDelivery(true);
    try {
      const res = await deliverOrderWithPin(order.id, pickupPin);
      if (res?.ok) {
        setEstado(ORDER_STATUS.FINALIZADO);
        setArrivalModalVisible(false);
      }
    } finally {
      setConfirmingDelivery(false);
    }
  };

  const handleOpenEditModal = () => {
    setEditTelefono(order.telefono || '');
    setEditDescripcion(order.descripcion || '');
    setEditPrioridad(order.prioridad || PRIORITY_LEVELS.ALTA);
    setEditError('');
    setEditModalVisible(true);
  };

  const handleSaveOrderChanges = () => {
    if (!/^\d{9}$/.test(editTelefono.trim())) {
      setEditError('Ingresa un celular válido de 9 dígitos.');
      return;
    }
    if (!isPickup && editDescripcion.trim().length < 8) {
      setEditError('Escribe tu dirección y una referencia (mínimo 8 caracteres).');
      return;
    }
    const nextDesc = isPickup
      ? editDescripcion.trim() || `Recojo en ${storeOrigin?.nombre || order.sedeNombre}`
      : editDescripcion.trim();

    updateOrder({
      id: order.id,
      telefono: editTelefono.trim(),
      descripcion: nextDesc,
      ...(isPickup ? {} : { prioridad: editPrioridad }),
    });
    setEditModalVisible(false);
  };

  const handleReorderNow = () => {
    if (order.items && order.items.length > 0) {
      reorderItems(order.items);
      if (onReorder) {
        onReorder();
      }
    }
  };

  const handleConfirmCancel = () => {
    setDeleteModalVisible(false);
    setEstado(ORDER_STATUS.CANCELADO);
    cancelOrder(order.id);
  };

  // Stepper progresivo adaptado a Delivery Express o Recojo en Tienda
  const steps = [
    { id: ORDER_STATUS.PENDIENTE, label: 'En preparación', icon: 'package' },
    {
      id: ORDER_STATUS.EN_ATENCION,
      label: isPickup ? 'Listo en tienda' : 'En camino',
      icon: isPickup ? 'store' : 'motorcycle',
    },
    { id: ORDER_STATUS.FINALIZADO, label: 'Entregado', icon: 'check-circle' },
  ];

  const getStepIndex = st => {
    if (st === ORDER_STATUS.PENDIENTE) return 0;
    if (st === ORDER_STATUS.EN_ATENCION) return 1;
    if (st === ORDER_STATUS.FINALIZADO) return 2;
    return -1;
  };

  const currentStepIdx = getStepIndex(estado);

  return (
    <View style={styles.container}>
      {/* Cabecera Superior */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.iconBtn} onPress={onBackList}>
          <MassIcon name="arrow-left" size={18} color={COLORS.massBlue} />
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerCode}>Pedido #{order.id}</Text>
          <Text style={styles.headerService}>
            {order.tipoServicio} • {order.sedeNombre}
          </Text>
        </View>
        <StatusChip status={estado} serviceType={order.tipoServicio} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Mapa OpenStreetMap ancho completo */}
        <RealLeafletMap
          mode="tracking"
          flat={true}
          isPickup={isPickup}
          height={270}
          storeCoords={{ lat: storeOrigin.lat, lng: storeOrigin.lng }}
          homeCoords={order.homeCoords}
          orderStatus={estado}
          onArrived={handleMotorizadoArrived}
        />

        {/* Panel redondeado sobre el borde inferior del mapa */}
        <View style={styles.detailSheet}>
          {/* Banner en Vivo Conectado con la Bandeja del Operario */}
          {estado === ORDER_STATUS.PENDIENTE && (
            <View style={[styles.prepCard, SHADOWS.card]}>
              <View style={styles.prepIconCircle}>
                <ActivityIndicator size="small" color={COLORS.massBlue} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.prepTitle}>Estamos armando tu pedido</Text>
                <Text style={styles.prepSubtitle}>
                  {pickedItemsCount > 0
                    ? `Ya separamos ${pickedItemsCount} de ${totalItemsCount} productos en tienda`
                    : 'Ya llegó a tienda, en breve separamos tus productos'}
                </Text>
              </View>
              <View style={styles.countdownBadge}>
                <Text style={styles.countdownBadgeText}>
                  {pickedItemsCount}/{totalItemsCount}
                </Text>
              </View>
            </View>
          )}

          {estado === ORDER_STATUS.EN_ATENCION && (
            <View
              style={[
                styles.prepCardCol,
                SHADOWS.card,
                { backgroundColor: '#ECFDF5', borderColor: '#6EE7B7' },
              ]}>
              <View style={styles.prepCardTopRow}>
                <View style={[styles.prepIconCircle, { backgroundColor: '#D1FAE5' }]}>
                  <MassIcon
                    name={isPickup ? 'shopping-bag' : 'key'}
                    size={18}
                    color="#059669"
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.prepTitle, { color: '#065F46' }]}>
                    {isPickup
                      ? '¡Tu pedido ya está listo!'
                      : driverAtDoor
                      ? '¡El motorizado está afuera!'
                      : 'Tu pedido va en camino'}
                  </Text>
                  <Text style={[styles.prepSubtitle, { color: '#047857' }]}>
                    {isPickup
                      ? `Pasa por ${storeOrigin.nombre} y da tu clave al recoger.`
                      : 'Dicta esta clave de 4 números cuando te entreguen tu bolsa.'}
                  </Text>
                </View>
                <View style={[styles.countdownBadge, { backgroundColor: '#059669' }]}>
                  <Text style={[styles.countdownBadgeText, { color: '#FFFFFF' }]}>
                    {pickupPin}
                  </Text>
                </View>
              </View>

              {!isPickup && (
                <TouchableOpacity
                  style={driverAtDoor ? styles.confirmDeliveryBtn : styles.confirmDeliveryBtnSoft}
                  activeOpacity={0.85}
                  disabled={confirmingDelivery}
                  onPress={handleClientConfirmDelivery}>
                  <MassIcon
                    name="check-circle"
                    size={15}
                    color={driverAtDoor ? '#FFFFFF' : '#065F46'}
                  />
                  <Text
                    style={
                      driverAtDoor
                        ? styles.confirmDeliveryBtnText
                        : styles.confirmDeliveryBtnSoftText
                    }>
                    {confirmingDelivery
                      ? 'Confirmando entrega...'
                      : driverAtDoor
                      ? `Ya entregué mi clave ${pickupPin} • Recibí mi pedido`
                      : `¿Ya llegó el repartidor? Confirmar entrega (${pickupPin})`}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {estado === ORDER_STATUS.FINALIZADO && (
            <View
              style={[
                styles.prepCard,
                SHADOWS.card,
                { backgroundColor: '#DCFCE7', borderColor: '#86EFAC' },
              ]}>
              <View style={[styles.prepIconCircle, { backgroundColor: '#BBF7D0' }]}>
                <MassIcon name="check-circle" size={18} color="#15803D" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[styles.prepTitle, { color: '#14532D' }]}>
                  ¡Pedido entregado!
                </Text>
                <Text style={[styles.prepSubtitle, { color: '#166534' }]}>
                  {isPickup
                    ? `Recogiste tu compra en tienda con clave ${pickupPin}.`
                    : `Recibiste tu compra y el repartidor validó tu clave ${pickupPin}.`}
                </Text>
              </View>
            </View>
          )}

          {/* Barra de Progreso del Pedido (Stepper) */}
        <View style={[styles.card, SHADOWS.card]}>
          <View style={styles.stepperHeaderRow}>
            <Text style={styles.sectionTitle}>
              {estado === ORDER_STATUS.CANCELADO ? 'Pedido cancelado' : 'Estado del pedido'}
            </Text>
          </View>

          {estado === ORDER_STATUS.CANCELADO ? (
            <View style={{ paddingVertical: 8, alignItems: 'center' }}>
              <Text style={{ fontSize: 13, fontWeight: '700', color: COLORS.massRed, textAlign: 'center' }}>
                Este pedido fue cancelado. No se generarán cobros adicionales.
              </Text>
            </View>
          ) : (
            <View style={styles.stepperContainer}>
              {steps.map((st, i) => {
                const isDone = i <= currentStepIdx;
                const isCurrent = i === currentStepIdx;
                return (
                  <React.Fragment key={st.id}>
                    <View style={styles.stepItem}>
                      <View
                        style={[
                          styles.stepCircle,
                          isDone && styles.stepCircleActive,
                          isCurrent && styles.stepCircleCurrent,
                        ]}>
                        <MassIcon
                          name={st.icon}
                          size={15}
                          color={isCurrent ? COLORS.massBlueDark : isDone ? '#FFFFFF' : COLORS.textMuted}
                        />
                      </View>
                      <Text
                        style={[
                          styles.stepLabel,
                          isDone && styles.stepLabelActive,
                          isCurrent && styles.stepLabelCurrent,
                        ]}>
                        {st.label}
                      </Text>
                    </View>
                    {i < steps.length - 1 && (
                      <View
                        style={[
                          styles.stepLine,
                          i < currentStepIdx && styles.stepLineActive,
                        ]}
                      />
                    )}
                  </React.Fragment>
                );
              })}
            </View>
          )}

          {order.statusHistory && order.statusHistory.length > 0 && (
            <View style={styles.historyList}>
              {order.statusHistory.map((hist, idx) => (
                <View key={hist.id || `${hist.estado}-${idx}`} style={styles.historyRow}>
                  <View style={styles.historyDot} />
                  <Text style={styles.historyNota} numberOfLines={1}>
                    {hist.nota}
                  </Text>
                  <Text style={styles.historyTime}>{hist.createdAt}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {/* Información del Despacho / Ventanilla de Recojo */}
        <View style={[styles.card, SHADOWS.card]}>
          <View style={styles.driverRow}>
            <View style={styles.driverAvatar}>
              <MassIcon
                name={isPickup ? 'store' : 'motorcycle'}
                size={22}
                color={COLORS.massYellow}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.driverTitle}>
                {isPickup
                  ? 'Recojo en tienda'
                  : estado === ORDER_STATUS.PENDIENTE
                  ? 'Asignando repartidor'
                  : assignedDriver?.nombre || 'Repartidor asignado'}
              </Text>
              <Text style={styles.driverSub}>
                Tienda: {storeOrigin.nombre}
              </Text>
              <Text style={styles.driverMeta}>
                {isPickup
                  ? 'Da esta clave en tienda para recoger tu bolsa sin hacer fila'
                  : estado === ORDER_STATUS.PENDIENTE
                  ? assignedDriver
                    ? `Repartidor: ${assignedDriver.nombre}`
                    : 'Buscando repartidor cercano'
                  : assignedDriver
                  ? `${assignedDriver.vehiculo} • Placa ${assignedDriver.placa}`
                  : 'En camino • Ten tu clave a la mano'}
              </Text>
            </View>
            <View style={styles.pickupPinBadge}>
              <Text style={styles.pickupPinLabel}>TU CLAVE</Text>
              <Text style={styles.pickupPinValue}>{pickupPin}</Text>
            </View>
          </View>
        </View>

        {/* Datos Registrados por el Cliente + Botón Editar */}
        <View style={[styles.card, SHADOWS.card]}>
          <View style={styles.stepperHeaderRow}>
            <Text style={styles.sectionTitle}>Datos de entrega</Text>
            {estado !== ORDER_STATUS.FINALIZADO && estado !== ORDER_STATUS.CANCELADO && (
              <TouchableOpacity style={styles.editOrderBtn} onPress={handleOpenEditModal}>
                <MassIcon name="edit" size={12} color={COLORS.massBlue} />
                <Text style={styles.editOrderBtnText}>Cambiar</Text>
              </TouchableOpacity>
            )}
          </View>

          <View style={styles.infoRow}>
            <MassIcon name="user" size={15} color={COLORS.massBlue} />
            <Text style={styles.infoKey}>{isPickup ? 'Recoge:' : 'Recibe:'}</Text>
            <Text style={styles.infoVal}>{order.clienteNombre}</Text>
          </View>

          <View style={styles.infoRow}>
            <MassIcon name="phone" size={15} color={COLORS.massBlue} />
            <Text style={styles.infoKey}>Celular:</Text>
            <Text style={styles.infoVal}>+51 {order.telefono}</Text>
          </View>

          <View style={styles.infoRow}>
            <MassIcon name={isPickup ? 'store' : 'map-pin'} size={15} color={COLORS.massBlue} />
            <Text style={styles.infoKey}>{isPickup ? 'Recoger en:' : 'Entrega en:'}</Text>
            <Text style={[styles.infoVal, { flex: 1 }]} numberOfLines={2}>
              {isPickup
                ? `${storeOrigin?.nombre || order.sedeNombre} (${storeOrigin?.direccion || ''})`
                : order.descripcion}
            </Text>
          </View>

          <View style={styles.infoRow}>
            <MassIcon name="credit-card" size={15} color={COLORS.massBlue} />
            <Text style={styles.infoKey}>Pago:</Text>
            <Text style={styles.infoVal}>{order.metodoPago}</Text>
          </View>

          {!isPickup && (
            <View style={styles.infoRow}>
              <MassIcon name="bolt" size={15} color={COLORS.massBlue} />
              <Text style={styles.infoKey}>Tipo de envío:</Text>
              <Text style={styles.infoVal}>
                {order.prioridad === PRIORITY_LEVELS.ALTA ? 'Envío rápido' : 'Envío estándar'}
              </Text>
            </View>
          )}
        </View>

        {/* Resumen de Productos Comprados */}
        <View style={[styles.card, SHADOWS.card]}>
          <Text style={styles.sectionTitle}>Productos del pedido</Text>
          {order.items?.map((item, idx) => (
            <View key={idx} style={styles.productLine}>
              <Text style={styles.productQtyName} numberOfLines={1}>
                {item.qty}x {item.nombre}
              </Text>
              <Text style={styles.productPrice}>
                S/ {(item.qty * item.precio).toFixed(2)}
              </Text>
            </View>
          ))}

          <View style={styles.divider} />
          <View style={styles.summaryLine}>
            <Text style={styles.summaryLabel}>Subtotal</Text>
            <Text style={styles.summaryVal}>S/ {Number(order.subtotal || 0).toFixed(2)}</Text>
          </View>
          <View style={styles.summaryLine}>
            <Text style={styles.summaryLabel}>
              {isPickup ? 'Recojo en tienda' : 'Costo de envío'}
            </Text>
            <Text style={styles.summaryVal}>
              {isPickup || Number(order.costoEnvio || 0) === 0
                ? 'Gratis'
                : `S/ ${Number(order.costoEnvio || 0).toFixed(2)}`}
            </Text>
          </View>
          <View style={styles.totalLine}>
            <Text style={styles.totalLabel}>Total pagado ({order.metodoPago})</Text>
            <Text style={styles.totalVal}>S/ {Number(order.total).toFixed(2)}</Text>
          </View>

          {order.payment && (
            <View style={styles.paymentReceiptRow}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MassIcon name="shield" size={13} color={COLORS.massBlue} />
                <Text style={styles.paymentOpCode}>
                  Op. {order.payment.codigoOperacion}
                </Text>
              </View>
              <View
                style={[
                  styles.paymentStatusBadge,
                  order.payment.estado === 'REEMBOLSADO'
                    ? styles.paymentBadgeRefunded
                    : styles.paymentBadgeApproved,
                ]}>
                <Text
                  style={[
                    styles.paymentStatusText,
                    {
                      color:
                        order.payment.estado === 'REEMBOLSADO'
                          ? COLORS.massRed
                          : COLORS.emerald,
                    },
                  ]}>
                  {order.payment.estado === 'REEMBOLSADO' ? 'Reembolsado' : 'Pago aprobado'}
                </Text>
              </View>
            </View>
          )}
        </View>

        {/* Botón Volver a Pedir solo si el pedido ya finalizó o fue cancelado */}
        {onReorder &&
          (estado === ORDER_STATUS.FINALIZADO || estado === ORDER_STATUS.CANCELADO) && (
            <PrimaryButton
              label="Volver a pedir"
              icon="refresh"
              variant="blue"
              onPress={handleReorderNow}
            />
          )}

        {/* Botón de Cancelación Natural si aún no ha finalizado ni cancelado */}
        {estado !== ORDER_STATUS.FINALIZADO && estado !== ORDER_STATUS.CANCELADO && (
          <TouchableOpacity
            style={styles.cancelLink}
            onPress={() => setDeleteModalVisible(true)}>
            <MassIcon name="x-circle" size={14} color={COLORS.massRed} />
            <Text style={styles.cancelLinkText}>¿Deseas cancelar este pedido?</Text>
          </TouchableOpacity>
        )}
        </View>
      </ScrollView>

      {/* Modal para Editar Entrega */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback onPress={e => e.stopPropagation()}>
              <View style={[styles.arrivalDialog, SHADOWS.floating, { alignItems: 'stretch' }]}>
                <View style={styles.stepperHeaderRow}>
                  <Text style={styles.editModalTitle}>
                    {isPickup ? `Editar recojo #${order.id}` : `Editar entrega #${order.id}`}
                  </Text>
                  <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                    <MassIcon name="x" size={20} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.editFieldLabel}>Celular de contacto (9 dígitos)</Text>
                <TextInput
                  style={styles.editInput}
                  value={editTelefono}
                  onChangeText={setEditTelefono}
                  keyboardType="phone-pad"
                  maxLength={9}
                  placeholder="987654321"
                />

                {!isPickup && (
                  <>
                    <Text style={styles.editFieldLabel}>Velocidad de envío</Text>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      {[
                        { id: PRIORITY_LEVELS.ALTA, label: 'Envío rápido' },
                        { id: PRIORITY_LEVELS.NORMAL, label: 'Envío estándar' },
                      ].map(p => {
                        const active = editPrioridad === p.id;
                        return (
                          <TouchableOpacity
                            key={p.id}
                            style={[styles.priorityEditBtn, active && styles.priorityEditBtnActive]}
                            onPress={() => setEditPrioridad(p.id)}>
                            <Text
                              style={[
                                styles.priorityEditBtnText,
                                active && styles.priorityEditBtnTextActive,
                              ]}>
                              {p.label}
                            </Text>
                          </TouchableOpacity>
                        );
                      })}
                    </View>
                  </>
                )}

                <Text style={styles.editFieldLabel}>
                  {isPickup ? 'Nota para la tienda (opcional)' : 'Dirección y referencia de entrega'}
                </Text>
                <TextInput
                  style={[styles.editInput, { minHeight: 64, textAlignVertical: 'top' }]}
                  value={editDescripcion}
                  onChangeText={setEditDescripcion}
                  multiline
                  placeholder={
                    isPickup
                      ? 'Ej. Paso en 15 minutos, bolsa doble...'
                      : 'Dirección exacta y referencia'
                  }
                />

                {editError ? <Text style={styles.editErrorText}>{editError}</Text> : null}

                <TouchableOpacity style={styles.arrivalBtn} onPress={handleSaveOrderChanges}>
                  <Text style={styles.arrivalBtnText}>Guardar cambios</Text>
                </TouchableOpacity>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal de Llegada de la Moto (Requiere validación de PIN de 4 dígitos) */}
      <Modal
        visible={arrivalModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setArrivalModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.arrivalDialog, SHADOWS.floating]}>
            <View style={styles.arrivalIconCircle}>
              <MassIcon name="key" size={36} color="#FFFFFF" strokeWidth={2.4} />
            </View>
            <Text style={styles.arrivalTitle}>¡El motorizado está afuera!</Text>
            <Text style={styles.arrivalDesc}>
              Muéstrale o díctale tu clave{' '}
              <Text style={{ fontWeight: '900', color: COLORS.massBlue }}>{pickupPin}</Text>{' '}
              al repartidor para recibir tu compra en:{'\n'}
              <Text style={{ fontWeight: '800', color: COLORS.massBlue }}>{order.descripcion}</Text>
            </Text>
            <TouchableOpacity
              style={styles.arrivalBtn}
              disabled={confirmingDelivery}
              onPress={handleClientConfirmDelivery}>
              <Text style={styles.arrivalBtnText}>
                {confirmingDelivery
                  ? 'Confirmando entrega...'
                  : `Entregué mi clave (${pickupPin}) y recibí mi pedido`}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.arrivalLaterBtn}
              onPress={() => setArrivalModalVisible(false)}>
              <Text style={styles.arrivalLaterBtnText}>Aún estoy saliendo</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal para Cancelar Pedido */}
      <ConfirmDeleteModal
        visible={deleteModalVisible}
        orderId={order.id}
        onCancel={() => setDeleteModalVisible(false)}
        onConfirm={handleConfirmCancel}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.surface,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCenter: { flex: 1, marginHorizontal: 12 },
  headerCode: { fontSize: 15, fontWeight: '700', color: COLORS.massBlue },
  headerService: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  scrollContent: { paddingBottom: 40 },
  detailSheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -18,
    paddingHorizontal: 16,
    paddingTop: 18,
    gap: 14,
  },
  prepCard: {
    backgroundColor: COLORS.massYellowLight,
    borderRadius: 16,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.massYellow,
  },
  prepCardCol: {
    backgroundColor: COLORS.massYellowLight,
    borderRadius: 16,
    padding: 12,
    gap: 10,
    borderWidth: 1,
    borderColor: COLORS.massYellow,
  },
  prepCardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  confirmDeliveryBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingVertical: 11,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  confirmDeliveryBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: '#FFFFFF',
  },
  confirmDeliveryBtnSoft: {
    backgroundColor: '#D1FAE5',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    borderWidth: 1,
    borderColor: '#6EE7B7',
  },
  confirmDeliveryBtnSoftText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#065F46',
  },
  prepIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  prepTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.massBlue,
  },
  prepSubtitle: {
    fontSize: 12,
    color: '#854D0E',
    fontWeight: '500',
    marginTop: 2,
  },
  countdownBadge: {
    backgroundColor: COLORS.massBlue,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 12,
  },
  countdownBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.massYellow,
  },
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  stepperHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.massBlue,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    paddingHorizontal: 10,
  },
  stepItem: {
    alignItems: 'center',
    gap: 6,
    width: 84,
  },
  stepCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleActive: {
    backgroundColor: COLORS.massBlue,
  },
  stepCircleCurrent: {
    backgroundColor: COLORS.massYellow,
    borderWidth: 2,
    borderColor: COLORS.massBlue,
  },
  stepLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
    textAlign: 'center',
  },
  stepLabelActive: {
    color: COLORS.massBlue,
    fontWeight: '600',
  },
  stepLabelCurrent: {
    color: COLORS.massBlue,
    fontWeight: '700',
  },
  stepLine: {
    flex: 1,
    height: 3,
    backgroundColor: '#E2E8F0',
    marginHorizontal: -10,
    marginTop: -18,
    borderRadius: 2,
  },
  stepLineActive: {
    backgroundColor: COLORS.massBlue,
  },
  driverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  driverAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: COLORS.massBlue,
    alignItems: 'center',
    justifyContent: 'center',
  },
  driverTitle: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  driverSub: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  driverMeta: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  pickupPinBadge: {
    backgroundColor: COLORS.massYellow,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.massBlue,
  },
  pickupPinLabel: {
    fontSize: 9,
    fontWeight: '700',
    color: COLORS.massBlue,
  },
  pickupPinValue: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.massBlue,
  },
  editOrderBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.massBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  editOrderBtnText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.massBlue,
  },
  editModalTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  editFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginTop: 4,
  },
  editInput: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  priorityEditBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
  },
  priorityEditBtnActive: {
    borderColor: COLORS.massBlue,
    backgroundColor: COLORS.massBlueLight,
  },
  priorityEditBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  priorityEditBtnTextActive: {
    color: COLORS.massBlue,
    fontWeight: '700',
  },
  editErrorText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.massRed,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 2,
  },
  infoKey: { fontSize: 12, fontWeight: '500', color: COLORS.textMuted, width: 105 },
  infoVal: { fontSize: 13, fontWeight: '600', color: COLORS.textPrimary },
  productLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  productQtyName: { fontSize: 13, fontWeight: '500', color: COLORS.textPrimary, flex: 1 },
  productPrice: { fontSize: 13, fontWeight: '700', color: COLORS.massBlue, fontVariant: ['tabular-nums'] },
  divider: { height: 1, backgroundColor: COLORS.border, marginVertical: 6 },
  summaryLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
  },
  summaryLabel: { fontSize: 13, color: COLORS.textSecondary, fontWeight: '500' },
  summaryVal: { fontSize: 13, color: COLORS.textPrimary, fontWeight: '600', fontVariant: ['tabular-nums'] },
  totalLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  totalLabel: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  totalVal: { fontSize: 16, fontWeight: '700', color: COLORS.massBlue, fontVariant: ['tabular-nums'] },
  historyList: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    gap: 6,
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  historyDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: COLORS.massBlue,
  },
  historyNota: {
    flex: 1,
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  historyTime: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textMuted,
    fontVariant: ['tabular-nums'],
  },
  paymentReceiptRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginTop: 4,
    borderWidth: 1,
    borderColor: COLORS.borderSubtle,
  },
  paymentOpCode: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  paymentStatusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  paymentBadgeApproved: {
    backgroundColor: COLORS.emeraldLight,
  },
  paymentBadgeRefunded: {
    backgroundColor: COLORS.massRedLight,
  },
  paymentStatusText: {
    fontSize: 10,
    fontWeight: '700',
  },
  cancelLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    marginTop: 4,
  },
  cancelLinkText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.massRed,
    textDecorationLine: 'underline',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.75)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  arrivalDialog: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  arrivalIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: '#059669',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  arrivalTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: COLORS.massBlue,
    textAlign: 'center',
  },
  arrivalDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  arrivalBtn: {
    backgroundColor: COLORS.massYellow,
    width: '100%',
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 8,
  },
  arrivalBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.massBlueDark,
  },
  arrivalLaterBtn: {
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  arrivalLaterBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
});
