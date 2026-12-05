// src/screens/CheckoutCreateScreen.js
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
  Dimensions,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMass } from '../context/MassContext';
import {
  ORDER_STATUS,
  SERVICE_TYPES,
  PRIORITY_LEVELS,
  PAYMENT_METHODS,
  createOrderEntity,
  generatePickupPin,
  generateOperationCode,
  obtenerFechaActualFormateada,
} from '../models/OrderModel';
import { validateOrderForm } from '../utils/validators';
import { COLORS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { PaymentBadge } from '../components/PaymentBadge';
import { RealLeafletMap } from '../components/RealLeafletMap';
import { PrimaryButton } from '../components/ui';

const { height: SCREEN_HEIGHT } = Dimensions.get('window');

export const CheckoutCreateScreen = ({ onOrderCreated, onBackCatalog }) => {
  const insets = useSafeAreaInsets();
  const {
    state,
    storesByDistance,
    selectStore,
    cartSummary,
    updateUserLocation,
    updateCartQty,
    clearCart,
    createOrder,
  } = useMass();

  const [clienteNombre, setClienteNombre] = useState(
    state.user?.nombre || ''
  );
  const [telefono, setTelefono] = useState(state.user?.telefono || '');
  const [editingContact, setEditingContact] = useState(
    !state.user?.nombre || !state.user?.telefono
  );
  const [tipoServicio, setTipoServicio] = useState(SERVICE_TYPES.DELIVERY);
  const [prioridad, setPrioridad] = useState(PRIORITY_LEVELS.ALTA);
  const [metodoPago, setMetodoPago] = useState(
    state.user?.metodoPagoPreferido || PAYMENT_METHODS.YAPE
  );

  useEffect(() => {
    if (state.user?.metodoPagoPreferido) {
      setMetodoPago(state.user.metodoPagoPreferido);
    }
  }, [state.user?.metodoPagoPreferido]);
  const [descripcion, setDescripcion] = useState(
    state.user?.direccionActual || ''
  );
  const [pickupNote, setPickupNote] = useState('');
  const [homeCoords, setHomeCoords] = useState(
    state.user?.coords || { lat: -7.1538, lng: -78.5082 }
  );
  const [selectedAddressId, setSelectedAddressId] = useState(
    state.user?.direcciones?.find(d => d.esPrincipal)?.id || state.user?.direcciones?.[0]?.id || null
  );

  // Modales
  const [mapPickerVisible, setMapPickerVisible] = useState(false);
  const [showStoreMap, setShowStoreMap] = useState(false);
  const [errors, setErrors] = useState({});

  // Animación de checkout
  const [checkoutModalVisible, setCheckoutModalVisible] = useState(false);
  const [checkoutPhase, setCheckoutPhase] = useState('processing'); // 'processing' | 'verifying' | 'approved'
  const [pendingOrder, setPendingOrder] = useState(null);

  const isPickup = tipoServicio === SERVICE_TYPES.PICKUP;
  const storeDeliveryFee = Number(state.selectedStore?.costoEnvio ?? 2.5);
  const costoEnvio = isPickup ? 0.0 : storeDeliveryFee;
  const totalPagar = cartSummary.subtotal + costoEnvio;

  // Manejo de cambio de pin dinámico
  const handlePickCoordinates = coords => {
    if (coords && coords.lat && coords.lng) {
      setHomeCoords(coords);
    }
  };

  // Iniciar flujo de pago con animación
  const handleStartPayment = () => {
    if (state.selectedStore?.pausada) {
      setErrors({
        storePaused: `${state.selectedStore.nombre} pausó temporalmente los pedidos (${state.selectedStore.motivoPausa || 'descargando mercadería'}). Elige otra tienda cercana.`,
      });
      return;
    }

    const storeLabel = state.selectedStore?.nombre || 'Tienda Mass';
    const cleanPickupNote = pickupNote.trim();
    const effectiveDescripcion = isPickup
      ? cleanPickupNote
        ? `Recojo en ${storeLabel} • ${cleanPickupNote}`
        : `Recojo en ${storeLabel}`
      : descripcion;

    const validation = validateOrderForm({
      clienteNombre,
      telefono,
      descripcion: effectiveDescripcion,
      cartItemsCount: cartSummary.totalCount,
    });

    if (!validation.isValid) {
      setErrors(validation.errors);
      return;
    }

    setErrors({});
    const allOrdersList = state.allOrders || state.orders;
    const maxOrderNum = allOrdersList.reduce((max, o) => {
      const num = parseInt(String(o.id || '').replace(/\D/g, ''), 10);
      return Number.isNaN(num) ? max : Math.max(max, num);
    }, 104);
    const nextOrderNumber = maxOrderNum + 1;
    const newOrderId = `MASS-${nextOrderNumber}`;
    const fechaRegistro = obtenerFechaActualFormateada();
    const isPickupOrder = isPickup;

    const assignedDriver = isPickupOrder
      ? null
      : (state.drivers || []).find(
          d => d.sedeId === state.selectedStore?.id && d.disponible
        ) ||
        (state.drivers || []).find(
          d => d.ciudad === state.selectedStore?.ciudad && d.disponible
        ) ||
        (state.drivers || [])[0] ||
        null;

    const pickupPin = generatePickupPin();
    const payment = {
      id: `pay-${newOrderId}`,
      orderId: newOrderId,
      metodoPago,
      monto: totalPagar,
      estado: 'APROBADO',
      codigoOperacion: generateOperationCode(metodoPago),
      fechaPago: fechaRegistro,
    };
    const statusHistory = [
      {
        estado: ORDER_STATUS.PENDIENTE,
        nota: 'Pedido recibido en tienda',
        createdAt: fechaRegistro,
      },
    ];

    const newOrder = createOrderEntity({
      id: newOrderId,
      uid: state.user?.uid || null,
      driverId: assignedDriver?.id || null,
      pickupPin,
      clienteNombre,
      telefono,
      tipoServicio,
      prioridad: isPickupOrder ? PRIORITY_LEVELS.NORMAL : prioridad,
      descripcion: effectiveDescripcion,
      estado: ORDER_STATUS.PENDIENTE,
      fechaRegistro,
      sedeId: state.selectedStore?.id,
      sedeNombre: state.selectedStore?.nombre,
      metodoPago,
      items: cartSummary.detailedItems,
      subtotal: cartSummary.subtotal,
      costoEnvio,
      total: totalPagar,
      homeCoords: isPickupOrder
        ? {
            lat: state.selectedStore?.lat ?? -7.1592,
            lng: state.selectedStore?.lng ?? -78.5146,
          }
        : homeCoords,
      payment,
      statusHistory,
    });

    setPendingOrder(newOrder);
    setCheckoutPhase('processing');
    setCheckoutModalVisible(true);
  };

  // Efecto que controla las fases de animación del pago
  useEffect(() => {
    if (!checkoutModalVisible || !pendingOrder) return;

    // Fase 1: Procesando pago (0 a 1100ms)
    const timer1 = setTimeout(() => {
      setCheckoutPhase('verifying');
    }, 1100);

    // Fase 2: Verificando tienda y stock (1100 a 2200ms)
    const timer2 = setTimeout(() => {
      setCheckoutPhase('approved');
    }, 2200);

    // Fase 3: Aprobado -> registrar y navegar a seguimiento (3200ms)
    const timer3 = setTimeout(() => {
      if (pendingOrder.tipoServicio !== SERVICE_TYPES.PICKUP) {
        updateUserLocation({ coords: homeCoords });
      }
      createOrder(pendingOrder);
      clearCart();
      setCheckoutModalVisible(false);
      onOrderCreated(pendingOrder.id);
    }, 3300);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      clearTimeout(timer3);
    };
  }, [checkoutModalVisible, pendingOrder]);

  return (
    <View style={styles.container}>
      {/* Cabecera */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={onBackCatalog}>
          <MassIcon name="arrow-left" size={18} color={COLORS.massBlue} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mi Bolsa</Text>
        {cartSummary.totalCount > 0 ? (
          <TouchableOpacity onPress={clearCart}>
            <Text style={styles.clearText}>Vaciar</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 40 }} />
        )}
      </View>

      {cartSummary.totalCount === 0 && !checkoutModalVisible ? (
        <View style={styles.emptyCartContainer}>
          <View style={[styles.emptyCartCard, SHADOWS.card]}>
            <View style={styles.emptyCartIconCircle}>
              <MassIcon name="shopping-bag" size={38} color={COLORS.massBlue} strokeWidth={2.2} />
            </View>
            <Text style={styles.emptyCartTitle}>Tu bolsa está vacía</Text>
            <Text style={styles.emptyCartSub}>
              Agrega tus productos favoritos desde el catálogo para realizar tu pedido.
            </Text>
            <PrimaryButton
              label="Explorar catálogo"
              icon="store"
              variant="yellow"
              onPress={onBackCatalog}
              style={{ width: '100%', marginTop: 8 }}
            />
          </View>
        </View>
      ) : (
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}>
        {(state.selectedStore?.pausada || errors.storePaused) && (
          <View style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
            backgroundColor: '#FEF2F2',
            borderWidth: 1,
            borderColor: COLORS.massRed,
            borderRadius: 14,
            padding: 12,
          }}>
            <MassIcon name="alert-circle" size={20} color={COLORS.massRed} />
            <Text style={{ flex: 1, fontSize: 12, fontWeight: '700', color: COLORS.massRed, lineHeight: 17 }}>
              {errors.storePaused ||
                `La sede ${state.selectedStore?.nombre} tiene pausada temporalmente la recepción de pedidos (${state.selectedStore?.motivoPausa || 'descarga de camión'}). Elige otra sede disponible.`}
            </Text>
          </View>
        )}

        {/* 1. Tipo de entrega */}
        <View style={[styles.sectionCard, SHADOWS.card]}>
          <Text style={styles.sectionLabel}>Tipo de entrega</Text>
          <View style={styles.rowGap}>
            {[SERVICE_TYPES.DELIVERY, SERVICE_TYPES.PICKUP].map(service => {
              const active = tipoServicio === service;
              return (
                <TouchableOpacity
                  key={service}
                  style={[styles.optionBtn, active && styles.optionBtnActive]}
                  onPress={() => setTipoServicio(service)}>
                  <MassIcon
                    name={service === SERVICE_TYPES.DELIVERY ? 'motorcycle' : 'store'}
                    size={18}
                    color={active ? COLORS.massBlue : COLORS.textSecondary}
                  />
                  <Text style={[styles.optionBtnText, active && styles.optionBtnTextActive]}>
                    {service}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        {/* 2. Dirección de entrega o Tienda para recojo */}
        {tipoServicio === SERVICE_TYPES.PICKUP ? (
          <View style={[styles.sectionCard, SHADOWS.card]}>
            <View style={styles.mapHeaderRow}>
              <Text style={styles.sectionLabel}>Tienda para recojo</Text>
              <View style={styles.freeBadge}>
                <Text style={styles.freeBadgeText}>Sin costo</Text>
              </View>
            </View>
            <Text style={styles.helperSubtitle}>
              Elige tu tienda más cercana:
            </Text>

            {/* Lista interactiva de tiendas Mass por proximidad */}
            <View style={styles.storeListContainer}>
              {storesByDistance.slice(0, 6).map(store => {
                const isSelected = state.selectedStore?.id === store.id;
                const distText =
                  store.distanceKm < 1
                    ? `${Math.round(store.distanceKm * 1000)} m`
                    : `${store.distanceKm.toFixed(1)} km`;

                return (
                  <TouchableOpacity
                    key={store.id}
                    style={[
                      styles.storeItemCard,
                      isSelected && styles.storeItemCardSelected,
                      store.pausada && { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' },
                    ]}
                    activeOpacity={0.8}
                    onPress={() => selectStore(store)}>
                    <View style={styles.storeIconWrapper}>
                      <MassIcon
                        name={store.pausada ? 'pause-circle' : 'store'}
                        size={20}
                        color={
                          store.pausada
                            ? '#B45309'
                            : isSelected
                            ? COLORS.massBlue
                            : COLORS.textSecondary
                        }
                      />
                    </View>

                    <View style={styles.storeDetails}>
                      <View style={styles.storeTitleRow}>
                        <Text
                          style={[
                            styles.storeNameText,
                            isSelected && styles.storeNameTextSelected,
                          ]}
                          numberOfLines={1}>
                          {store.nombre}
                        </Text>
                        <View
                          style={[
                            styles.distancePill,
                            store.pausada
                              ? { backgroundColor: '#FEF3C7' }
                              : isSelected && styles.distancePillSelected,
                          ]}>
                          <Text
                            style={[
                              styles.distancePillText,
                              store.pausada
                                ? { color: '#92400E' }
                                : isSelected && styles.distancePillTextSelected,
                            ]}>
                            {store.pausada ? 'Pausada' : `A ${distText}`}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.storeAddressText} numberOfLines={1}>
                        {store.direccion}
                      </Text>
                      <Text style={styles.storeHoursText}>
                        Horario: {store.horario || '7:00 am - 10:00 pm'}
                      </Text>
                    </View>

                    <View style={styles.radioWrapper}>
                      <MassIcon
                        name={isSelected ? 'check-circle' : 'radio-off'}
                        size={20}
                        color={isSelected ? COLORS.massBlue : COLORS.border}
                      />
                    </View>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/* Botón para ver mapa de la tienda elegida */}
            <TouchableOpacity
              style={styles.openMapBtn}
              onPress={() => setShowStoreMap(!showStoreMap)}>
              <MassIcon name="map-pin" size={15} color={COLORS.massBlue} />
              <Text style={styles.openMapBtnText}>
                {showStoreMap
                  ? 'Ocultar mapa de la tienda'
                  : `Ver ubicación de ${state.selectedStore.nombre} en el mapa`}
              </Text>
            </TouchableOpacity>

            {showStoreMap && (
              <View style={{ marginTop: 10 }}>
                <RealLeafletMap
                  mode="picker"
                  height={190}
                  storeCoords={{ lat: state.selectedStore.lat, lng: state.selectedStore.lng }}
                  homeCoords={{ lat: state.selectedStore.lat, lng: state.selectedStore.lng }}
                />
              </View>
            )}
          </View>
        ) : (
          /* MODO DELIVERY CON MAPA INTERACTIVO Y BOTÓN DE AMPLIAR */
          <View style={[styles.sectionCard, SHADOWS.card]}>
            <View style={styles.mapHeaderRow}>
              <Text style={styles.sectionLabel}>Dirección de entrega</Text>
              <TouchableOpacity
                style={styles.expandPinBtn}
                onPress={() => setMapPickerVisible(true)}>
                <MassIcon name="crosshair" size={13} color={COLORS.massBlue} />
                <Text style={styles.expandPinText}>Ampliar mapa</Text>
              </TouchableOpacity>
            </View>

            {/* Selector Rápido de Direcciones Guardadas del Usuario */}
            {state.user?.direcciones && state.user.direcciones.length > 0 && (
              <View style={styles.addressPillRow}>
                <Text style={styles.addressPillLabel}>Direcciones guardadas</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
                  {state.user.direcciones.map(dir => {
                    const isDirSelected = selectedAddressId === dir.id;
                    return (
                      <TouchableOpacity
                        key={dir.id}
                        style={[styles.savedAddressPill, isDirSelected && styles.savedAddressPillActive]}
                        onPress={() => {
                          setSelectedAddressId(dir.id);
                          setDescripcion(dir.direccion);
                          if (dir.coords) {
                            setHomeCoords(dir.coords);
                          }
                        }}>
                        <MassIcon
                          name={dir.etiqueta.toLowerCase().includes('trabajo') ? 'briefcase' : 'home'}
                          size={12}
                          color={isDirSelected ? COLORS.massBlue : COLORS.textSecondary}
                        />
                        <Text style={[styles.savedAddressPillText, isDirSelected && styles.savedAddressPillTextActive]}>
                          {dir.etiqueta}: {dir.direccion.split(',')[0]}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>
            )}

            <TouchableOpacity
              activeOpacity={0.95}
              onPress={() => setMapPickerVisible(true)}
              style={styles.mapClickableWrapper}>
              <RealLeafletMap
                mode="picker"
                height={180}
                storeCoords={{
                  lat: state.selectedStore.lat,
                  lng: state.selectedStore.lng,
                }}
                homeCoords={homeCoords}
                onPickLocation={handlePickCoordinates}
              />
              <View style={styles.mapTouchOverlay}>
                <View style={styles.mapTouchBadge}>
                  <MassIcon name="map-pin" size={13} color={COLORS.massBlue} />
                  <Text style={styles.mapTouchBadgeText}>
                    Toca aquí o en el mapa para mover el pin de entrega
                  </Text>
                </View>
              </View>
            </TouchableOpacity>

            <View style={styles.coordsInfoRow}>
              <MassIcon name="check-circle" size={14} color="#059669" />
              <Text style={styles.coordsInfoText}>
                Ubicación marcada en el mapa
              </Text>
            </View>

            <Text style={styles.originNote}>
              Desde {state.selectedStore?.nombre} • Envío S/ {storeDeliveryFee.toFixed(2)}
            </Text>
          </View>
        )}

        {/* 3. Datos de contacto y referencia */}
        <View style={[styles.sectionCard, SHADOWS.card]}>
          <View style={styles.mapHeaderRow}>
            <Text style={[styles.sectionLabel, { marginBottom: 0 }]}>
              {isPickup ? 'Quién recoge el pedido' : 'Quién recibe el pedido'}
            </Text>
            {!editingContact && !errors.clienteNombre && !errors.telefono && (
              <TouchableOpacity onPress={() => setEditingContact(true)}>
                <Text style={styles.addMoreLink}>Cambiar</Text>
              </TouchableOpacity>
            )}
          </View>

          {!editingContact && !errors.clienteNombre && !errors.telefono ? (
            <View style={styles.contactSummaryRow}>
              <MassIcon name="user" size={16} color={COLORS.massBlue} />
              <View style={{ flex: 1 }}>
                <Text style={styles.contactSummaryName}>{clienteNombre}</Text>
                <Text style={styles.contactSummaryPhone}>+51 {telefono}</Text>
              </View>
            </View>
          ) : (
            <View style={{ marginTop: 10 }}>
              <View style={styles.fieldBox}>
                <Text style={styles.inputLabel}>Nombre completo</Text>
                <TextInput
                  style={[styles.input, errors.clienteNombre && styles.inputError]}
                  value={clienteNombre}
                  onChangeText={setClienteNombre}
                  placeholder="Ej. Néstor José Abanto Huamán"
                  placeholderTextColor={COLORS.textMuted}
                />
                {errors.clienteNombre && (
                  <Text style={styles.errorText}>{errors.clienteNombre}</Text>
                )}
              </View>

              <View style={styles.fieldBox}>
                <Text style={styles.inputLabel}>Teléfono de contacto (9 dígitos)</Text>
                <TextInput
                  style={[styles.input, errors.telefono && styles.inputError]}
                  value={telefono}
                  onChangeText={setTelefono}
                  keyboardType="phone-pad"
                  maxLength={9}
                  placeholder="987654321"
                  placeholderTextColor={COLORS.textMuted}
                />
                {errors.telefono && <Text style={styles.errorText}>{errors.telefono}</Text>}
              </View>
            </View>
          )}

          {!isPickup ? (
            <>
              <View style={[styles.fieldBox, { marginTop: 12 }]}>
                <Text style={styles.inputLabel}>Velocidad de envío</Text>
                <View style={styles.rowGap}>
                  {[
                    { id: PRIORITY_LEVELS.ALTA, label: 'Envío rápido' },
                    { id: PRIORITY_LEVELS.NORMAL, label: 'Envío estándar' },
                  ].map(p => {
                    const active = prioridad === p.id;
                    return (
                      <TouchableOpacity
                        key={p.id}
                        style={[styles.optionBtn, active && styles.optionBtnActive]}
                        onPress={() => setPrioridad(p.id)}>
                        <MassIcon
                          name={p.id === PRIORITY_LEVELS.ALTA ? 'bolt' : 'clock'}
                          size={14}
                          color={active ? COLORS.massBlue : COLORS.textSecondary}
                        />
                        <Text
                          style={[styles.optionBtnText, active && styles.optionBtnTextActive]}>
                          {p.label}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>

              <View style={[styles.fieldBox, { marginBottom: 0 }]}>
                <Text style={styles.inputLabel}>Dirección exacta y referencia</Text>
                <TextInput
                  style={[styles.input, styles.textArea, errors.descripcion && styles.inputError]}
                  value={descripcion}
                  onChangeText={setDescripcion}
                  multiline
                  numberOfLines={2}
                  placeholder="Indica calle, número e instrucciones para el repartidor"
                  placeholderTextColor={COLORS.textMuted}
                />
                {errors.descripcion && (
                  <Text style={styles.errorText}>{errors.descripcion}</Text>
                )}
              </View>
            </>
          ) : (
            <View style={[styles.fieldBox, { marginTop: 12, marginBottom: 0 }]}>
              <Text style={styles.inputLabel}>Nota para la tienda (opcional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                value={pickupNote}
                onChangeText={setPickupNote}
                multiline
                numberOfLines={2}
                placeholder="Ej. Paso en 15 minutos, poner en bolsa doble..."
                placeholderTextColor={COLORS.textMuted}
              />
            </View>
          )}
        </View>

        {/* 4. Método de Pago */}
        <View style={[styles.sectionCard, SHADOWS.card]}>
          <Text style={styles.sectionLabel}>Método de pago</Text>
          <View style={styles.rowGap}>
            {[
              { id: PAYMENT_METHODS.YAPE, badgeType: 'yape', shortLabel: 'Yape' },
              { id: PAYMENT_METHODS.PLIN, badgeType: 'plin', shortLabel: 'Plin' },
              { id: PAYMENT_METHODS.CARD, badgeType: 'card', shortLabel: 'Tarjeta' },
            ].map(pm => {
              const active = metodoPago === pm.id;
              return (
                <TouchableOpacity
                  key={pm.id}
                  style={[styles.payOption, active && styles.payOptionActive]}
                  onPress={() => setMetodoPago(pm.id)}>
                  <PaymentBadge type={pm.badgeType} size={32} />
                  <Text
                    style={[styles.payOptionText, active && styles.payOptionTextActive]}
                    numberOfLines={1}>
                    {pm.shortLabel}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <View style={styles.payVerifyBanner}>
            <MassIcon name="shield" size={14} color={COLORS.massBlue} />
            <Text style={styles.payVerifyText}>
              {metodoPago === PAYMENT_METHODS.CARD
                ? 'Pago con tarjeta Visa, Mastercard u Oh!'
                : telefono
                ? `Pago con ${metodoPago} al +51 ${telefono}`
                : `Pago inmediato con ${metodoPago}`}
            </Text>
          </View>
        </View>

        {/* 5. Resumen del Pedido con Controles Interactivos */}
        <View style={[styles.sectionCard, SHADOWS.card]}>
          <View style={styles.mapHeaderRow}>
            <Text style={styles.sectionLabel}>
              Resumen del pedido ({cartSummary.totalCount})
            </Text>
            <TouchableOpacity onPress={onBackCatalog}>
              <Text style={styles.addMoreLink}>+ Agregar más</Text>
            </TouchableOpacity>
          </View>
          {errors.carrito && <Text style={styles.errorText}>{errors.carrito}</Text>}

          {cartSummary.detailedItems.map(item => (
            <View key={item.id} style={styles.itemRowInteractive}>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text style={styles.itemQtyName} numberOfLines={1}>
                  {item.nombre}
                </Text>
                <Text style={styles.itemUnitMeta}>
                  {item.marca} • S/ {item.precio.toFixed(2)} c/u
                </Text>
              </View>

              <View style={styles.checkoutStepper}>
                <TouchableOpacity
                  style={styles.checkoutStepBtn}
                  onPress={() => updateCartQty(item.id, -1)}>
                  <MassIcon name="minus" size={12} color={COLORS.massBlue} strokeWidth={2.5} />
                </TouchableOpacity>
                <Text style={styles.checkoutStepQty}>{item.qty}</Text>
                <TouchableOpacity
                  style={[styles.checkoutStepBtn, styles.checkoutStepBtnPlus]}
                  onPress={() => updateCartQty(item.id, 1)}>
                  <MassIcon name="plus" size={12} color={COLORS.massBlueDark} strokeWidth={2.5} />
                </TouchableOpacity>
              </View>

              <Text style={styles.itemSubtotal}>
                S/ {(item.qty * item.precio).toFixed(2)}
              </Text>
            </View>
          ))}

          <View style={styles.divider} />
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Precio regular</Text>
            <Text style={[styles.summaryValue, { textDecorationLine: 'line-through', color: COLORS.textMuted }]}>
              S/ {cartSummary.regularSubtotal.toFixed(2)}
            </Text>
          </View>
          {cartSummary.totalSavings > 0 && (
            <View style={styles.summaryRow}>
              <Text style={[styles.summaryLabel, { color: COLORS.emerald, fontWeight: '600' }]}>
                Tu ahorro en este pedido
              </Text>
              <Text style={[styles.summaryValue, { color: COLORS.emerald }]}>
                - S/ {cartSummary.totalSavings.toFixed(2)}
              </Text>
            </View>
          )}
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Subtotal productos</Text>
            <Text style={styles.summaryValue}>S/ {cartSummary.subtotal.toFixed(2)}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>
              {isPickup ? 'Recojo en tienda' : 'Envío'}
            </Text>
            <Text style={styles.summaryValue}>
              {costoEnvio === 0 ? 'Gratis' : `S/ ${costoEnvio.toFixed(2)}`}
            </Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.totalLabel}>Total a pagar</Text>
            <Text style={styles.totalValue}>S/ {totalPagar.toFixed(2)}</Text>
          </View>
        </View>
      </ScrollView>
      )}

      {/* Barra fija inferior de Pago */}
      {cartSummary.totalCount > 0 && (
        <View style={[styles.stickyPayFooter, SHADOWS.floating]}>
          <View>
            <Text style={styles.stickyTotalLabel}>Total a pagar</Text>
            <Text style={styles.stickyTotalValue}>S/ {totalPagar.toFixed(2)}</Text>
          </View>
          <TouchableOpacity
            style={styles.stickyPayBtn}
            activeOpacity={0.9}
            onPress={handleStartPayment}>
            <MassIcon name="credit-card" size={16} color={COLORS.massBlueDark} strokeWidth={2.2} />
            <Text style={styles.stickyPayBtnText}>Pagar ahora</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* ============================================================ */}
      {/* MODAL 1: MAPA COMPLETO PARA MOVER PIN DINÁMICAMENTE */}
      {/* ============================================================ */}
      <Modal
        visible={mapPickerVisible}
        animationType="slide"
        transparent={false}
        onRequestClose={() => setMapPickerVisible(false)}>
        <View style={styles.mapModalContainer}>
          {/* Cabecera del Modal */}
          <View
            style={[
              styles.mapModalHeader,
              { paddingTop: Math.max(insets.top, 12) + 8 },
            ]}>
            <View>
              <Text style={styles.mapModalTitle}>Ajustar punto de entrega</Text>
              <Text style={styles.mapModalSub}>
                Toca cualquier punto del mapa para mover tu ubicación
              </Text>
            </View>
            <TouchableOpacity
              style={styles.closeModalBtn}
              onPress={() => setMapPickerVisible(false)}>
              <MassIcon name="x" size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
          </View>

          {/* Mapa en altura extendida */}
          <View style={styles.mapModalBody}>
            <RealLeafletMap
              mode="picker"
              height={SCREEN_HEIGHT * 0.68}
              storeCoords={{
                lat: state.selectedStore.lat,
                lng: state.selectedStore.lng,
              }}
              homeCoords={homeCoords}
              onPickLocation={coords => {
                handlePickCoordinates(coords);
                if (!descripcion.trim()) {
                  setDescripcion('Ubicación marcada en el mapa');
                }
              }}
            />
          </View>

          {/* Barra inferior de confirmación */}
          <View
            style={[
              styles.mapModalFooter,
              { paddingBottom: Math.max(insets.bottom, 14) + 10 },
            ]}>
            <View style={styles.mapModalCoordsBox}>
              <MassIcon name="map-pin" size={16} color={COLORS.massBlue} />
              <View style={{ flex: 1 }}>
                <Text style={styles.coordsTitle}>Ubicación seleccionada</Text>
                <Text style={styles.coordsSubtitle}>
                  Toca el mapa si deseas mover el pin
                </Text>
              </View>
            </View>

            <TouchableOpacity
              style={styles.confirmCoordsBtn}
              activeOpacity={0.88}
              onPress={() => setMapPickerVisible(false)}>
              <MassIcon name="check-circle" size={18} color={COLORS.massBlue} strokeWidth={2.6} />
              <Text style={styles.confirmCoordsText}>Confirmar ubicación</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ============================================================ */}
      {/* MODAL 2: ANIMACIÓN DE CHECKOUT Y PROCESAMIENTO DE PAGO */}
      {/* ============================================================ */}
      <Modal
        visible={checkoutModalVisible}
        transparent={true}
        animationType="fade"
        onRequestClose={() => {}}>
        <View style={styles.checkoutOverlay}>
          <View style={[styles.checkoutCard, SHADOWS.card]}>
            {/* Indicador de Fases */}
            <View style={styles.phaseIndicatorRow}>
              <View
                style={[
                  styles.phaseDot,
                  (checkoutPhase === 'processing' ||
                    checkoutPhase === 'verifying' ||
                    checkoutPhase === 'approved') &&
                    styles.phaseDotActive,
                ]}
              />
              <View
                style={[
                  styles.phaseLine,
                  (checkoutPhase === 'verifying' || checkoutPhase === 'approved') &&
                    styles.phaseLineActive,
                ]}
              />
              <View
                style={[
                  styles.phaseDot,
                  (checkoutPhase === 'verifying' || checkoutPhase === 'approved') &&
                    styles.phaseDotActive,
                ]}
              />
              <View
                style={[
                  styles.phaseLine,
                  checkoutPhase === 'approved' && styles.phaseLineActive,
                ]}
              />
              <View
                style={[
                  styles.phaseDot,
                  checkoutPhase === 'approved' && styles.phaseDotActive,
                ]}
              />
            </View>

            {/* FASE 1: Procesando Pago */}
            {checkoutPhase === 'processing' && (
              <View style={styles.phaseContent}>
                <View style={styles.checkoutIconCircle}>
                  <ActivityIndicator size="large" color={COLORS.massBlue} />
                </View>
                <Text style={styles.checkoutTitle}>Procesando pago</Text>
                <Text style={styles.checkoutDesc}>
                  Confirmando con {metodoPago}...
                </Text>
                <View style={styles.amountPill}>
                  <Text style={styles.amountPillText}>Total: S/ {totalPagar.toFixed(2)}</Text>
                </View>
              </View>
            )}

            {/* FASE 2: Verificando Pedido */}
            {checkoutPhase === 'verifying' && (
              <View style={styles.phaseContent}>
                <View style={[styles.checkoutIconCircle, { backgroundColor: '#FEF08A' }]}>
                  <MassIcon name="store" size={36} color={COLORS.massBlue} />
                </View>
                <Text style={styles.checkoutTitle}>Confirmando con la tienda</Text>
                <Text style={styles.checkoutDesc}>
                  Asignando orden a {state.selectedStore.nombre}...
                </Text>
                <View style={[styles.amountPill, { backgroundColor: '#EFF6FF' }]}>
                  <Text style={[styles.amountPillText, { color: COLORS.massBlue }]}>
                    Validando pedido
                  </Text>
                </View>
              </View>
            )}

            {/* FASE 3: Aprobado */}
            {checkoutPhase === 'approved' && (
              <View style={styles.phaseContent}>
                <View style={[styles.checkoutIconCircle, { backgroundColor: '#DCFCE7' }]}>
                  <MassIcon name="check-circle" size={42} color="#166534" strokeWidth={2.8} />
                </View>
                <Text style={[styles.checkoutTitle, { color: '#166534' }]}>
                  ¡Pedido confirmado!
                </Text>
                <Text style={styles.checkoutDesc}>
                  Abriendo detalle de tu pedido...
                </Text>
                <View style={[styles.amountPill, { backgroundColor: '#DCFCE7' }]}>
                  <Text style={[styles.amountPillText, { color: '#166534' }]}>
                    Orden #{pendingOrder?.id} • S/ {totalPagar.toFixed(2)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>
      </Modal>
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
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { fontSize: 16, fontWeight: '700', color: COLORS.textPrimary },
  clearText: { fontSize: 13, fontWeight: '600', color: COLORS.massRed },
  scrollContent: { padding: 16, paddingBottom: 110, gap: 14 },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginBottom: 10,
  },
  helperSubtitle: {
    fontSize: 12,
    color: COLORS.textSecondary,
    fontWeight: '400',
    marginBottom: 10,
  },
  rowGap: { flexDirection: 'row', gap: 8 },
  optionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    gap: 8,
  },
  optionBtnActive: {
    borderColor: COLORS.massBlue,
    backgroundColor: COLORS.massBlueLight,
  },
  optionBtnText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  optionBtnTextActive: { color: COLORS.massBlue, fontWeight: '700' },
  addressPillRow: {
    marginBottom: 10,
    marginTop: 4,
  },
  addressPillLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    marginBottom: 6,
    letterSpacing: 0.5,
  },
  savedAddressPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.background,
    borderWidth: 1.2,
    borderColor: COLORS.border,
  },
  savedAddressPillActive: {
    backgroundColor: COLORS.massBlueLight,
    borderColor: COLORS.massBlue,
  },
  savedAddressPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  savedAddressPillTextActive: {
    color: COLORS.massBlue,
    fontWeight: '900',
  },
  mapHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  expandPinBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.massBlueLight,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  expandPinText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  mapClickableWrapper: {
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
  },
  mapTouchOverlay: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    alignItems: 'center',
    pointerEvents: 'none',
  },
  mapTouchBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: COLORS.massBlue,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 2,
  },
  mapTouchBadgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  coordsInfoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: '#F0FDF4',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DCFCE7',
  },
  coordsInfoText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#166534',
  },
  originNote: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 8,
  },
  storeListContainer: {
    gap: 8,
    marginBottom: 10,
  },
  storeItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 10,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    gap: 10,
  },
  storeItemCardSelected: {
    borderColor: COLORS.massBlue,
    backgroundColor: '#EFF6FF',
  },
  storeIconWrapper: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  storeDetails: { flex: 1, gap: 2 },
  storeTitleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  storeNameText: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.textPrimary,
    flex: 1,
  },
  storeNameTextSelected: {
    color: COLORS.massBlue,
    fontWeight: '900',
  },
  distancePill: {
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 6,
  },
  distancePillSelected: {
    backgroundColor: COLORS.massYellow,
  },
  distancePillText: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textSecondary,
  },
  distancePillTextSelected: {
    color: COLORS.massBlue,
  },
  storeAddressText: {
    fontSize: 10,
    color: COLORS.textSecondary,
    fontWeight: '600',
  },
  storeHoursText: {
    fontSize: 9,
    color: COLORS.textMuted,
    fontWeight: '600',
  },
  radioWrapper: {
    paddingLeft: 4,
  },
  freeBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  freeBadgeText: {
    color: '#166534',
    fontSize: 9,
    fontWeight: '900',
  },
  openMapBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.massBlueLight,
    paddingVertical: 10,
    borderRadius: 10,
    gap: 6,
  },
  openMapBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  fieldBox: { marginBottom: 12 },
  contactSummaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  contactSummaryName: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  contactSummaryPhone: {
    fontSize: 12,
    fontWeight: '400',
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 5,
  },
  input: {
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
  textArea: { minHeight: 60, textAlignVertical: 'top' },
  inputError: { borderColor: COLORS.massRed, backgroundColor: '#FFF5F5' },
  errorText: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.massRed,
    marginTop: 4,
  },
  payOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.surfaceAlt,
    gap: 6,
  },
  payOptionActive: {
    borderColor: COLORS.massBlue,
    backgroundColor: COLORS.massBlueLight,
  },
  payOptionText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  payOptionTextActive: { color: COLORS.massBlue, fontWeight: '700' },
  payVerifyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 10,
    backgroundColor: COLORS.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  payVerifyText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  addMoreLink: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.massBlue,
  },
  stickyPayFooter: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.surface,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stickyTotalLabel: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  stickyTotalValue: {
    fontSize: 19,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  stickyPayBtn: {
    backgroundColor: COLORS.massYellow,
    height: 48,
    paddingHorizontal: 22,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  stickyPayBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.massBlueDark,
  },
  itemRowInteractive: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  itemUnitMeta: {
    fontSize: 10,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 1,
  },
  checkoutStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.background,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 2,
    gap: 6,
  },
  checkoutStepBtn: {
    width: 24,
    height: 24,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkoutStepBtnPlus: {
    backgroundColor: COLORS.massYellow,
  },
  checkoutStepQty: {
    fontSize: 12,
    fontWeight: '900',
    color: COLORS.massBlue,
    minWidth: 14,
    textAlign: 'center',
  },
  emptyCartContainer: {
    flex: 1,
    padding: 20,
    justifyContent: 'center',
  },
  emptyCartCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 22,
    padding: 26,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  emptyCartIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: COLORS.massYellowLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  emptyCartTitle: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.massBlue,
    textAlign: 'center',
  },
  emptyCartSub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 18,
  },
  itemRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  itemQtyName: { fontSize: 12, fontWeight: '700', color: COLORS.textPrimary },
  itemSubtotal: { fontSize: 12, fontWeight: '900', color: COLORS.massBlue, minWidth: 58, textAlign: 'right' },
  divider: {
    height: 1,
    backgroundColor: COLORS.border,
    marginVertical: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: 2,
  },
  summaryLabel: { fontSize: 11, color: COLORS.textSecondary, fontWeight: '600' },
  summaryValue: { fontSize: 11, color: COLORS.textPrimary, fontWeight: '800' },
  totalLabel: { fontSize: 13, color: COLORS.massBlue, fontWeight: '900', marginTop: 4 },
  totalValue: { fontSize: 15, color: COLORS.massBlue, fontWeight: '900', marginTop: 4 },
  confirmButton: {
    backgroundColor: COLORS.massYellow,
    paddingVertical: 16,
    borderRadius: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  confirmButtonText: {
    fontSize: 13,
    fontWeight: '900',
    color: COLORS.massBlue,
    letterSpacing: 0.4,
  },

  // Estilos del Modal de Mapa Completo
  mapModalContainer: {
    flex: 1,
    backgroundColor: COLORS.surface,
  },
  mapModalHeader: {
    paddingTop: 45,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    backgroundColor: '#FFFFFF',
  },
  mapModalTitle: {
    fontSize: 16,
    fontWeight: '900',
    color: COLORS.massBlue,
  },
  mapModalSub: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '600',
    marginTop: 2,
  },
  closeModalBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapModalBody: {
    flex: 1,
    backgroundColor: '#E2E8F0',
  },
  mapModalFooter: {
    padding: 16,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    gap: 12,
  },
  mapModalCoordsBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#F8FAFC',
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  coordsTitle: {
    fontSize: 9,
    fontWeight: '900',
    color: COLORS.textMuted,
    letterSpacing: 0.5,
  },
  coordsSubtitle: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.massBlue,
    marginTop: 1,
  },
  confirmCoordsBtn: {
    backgroundColor: COLORS.massYellow,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    borderRadius: 14,
    gap: 8,
  },
  confirmCoordsText: {
    fontSize: 13,
    fontWeight: '900',
    color: COLORS.massBlue,
  },

  // Estilos del Modal de Animación de Pago
  checkoutOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 24, 76, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  checkoutCard: {
    width: '100%',
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: COLORS.massYellow,
  },
  phaseIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 24,
  },
  phaseDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#CBD5E1',
  },
  phaseDotActive: {
    backgroundColor: COLORS.massBlue,
    transform: [{ scale: 1.2 }],
  },
  phaseLine: {
    width: 40,
    height: 3,
    backgroundColor: '#CBD5E1',
  },
  phaseLineActive: {
    backgroundColor: COLORS.massBlue,
  },
  phaseContent: {
    alignItems: 'center',
    width: '100%',
  },
  checkoutIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.massBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  checkoutTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: COLORS.massBlue,
    textAlign: 'center',
    marginBottom: 6,
  },
  checkoutDesc: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    fontWeight: '600',
    marginBottom: 16,
  },
  amountPill: {
    backgroundColor: '#FEF08A',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  amountPillText: {
    fontSize: 13,
    fontWeight: '900',
    color: COLORS.massBlue,
  },
});
