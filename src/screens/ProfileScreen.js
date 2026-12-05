// src/screens/ProfileScreen.js
import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  StyleSheet,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useMass } from '../context/MassContext';
import { ORDER_STATUS, PAYMENT_METHODS } from '../models/OrderModel';
import { COLORS, GRADIENTS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { PaymentBadge } from '../components/PaymentBadge';
import { GradientView } from '../components/ui';

export const ProfileScreen = ({ onLogout }) => {
  const { state, logoutUser, updateUserProfile, updateUserLocation, addUserAddress } = useMass();
  const preferredPayment = state.user?.metodoPagoPreferido || PAYMENT_METHODS.YAPE;

  // Estados del modal de edición de credenciales
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [nombre, setNombre] = useState(state.user?.nombre || '');
  const [telefono, setTelefono] = useState(state.user?.telefono || '');
  const [dni, setDni] = useState(state.user?.dni || '');
  const [direccion, setDireccion] = useState(state.user?.direccionActual || '');
  const [password, setPassword] = useState(state.user?.password || '');
  const [saveToast, setSaveToast] = useState(false);

  // Estados para añadir nueva dirección
  const [addAddressModalVisible, setAddAddressModalVisible] = useState(false);
  const [newEtiqueta, setNewEtiqueta] = useState('Casa');
  const [newDireccion, setNewDireccion] = useState('');

  const handleOpenEdit = () => {
    setNombre(state.user?.nombre || '');
    setTelefono(state.user?.telefono || '');
    setDni(state.user?.dni || '');
    setDireccion(state.user?.direccionActual || '');
    setPassword(state.user?.password || '');
    setEditModalVisible(true);
  };

  const handleAddNewAddress = () => {
    if (newDireccion.trim().length < 5) {
      Alert.alert('Dirección inválida', 'Ingresa una dirección de al menos 5 caracteres.');
      return;
    }

    addUserAddress({
      etiqueta: newEtiqueta.trim() || 'Entrega',
      direccion: newDireccion.trim(),
      coords: state.user?.coords || { lat: -7.1558, lng: -78.5108 },
    });

    setNewDireccion('');
    setAddAddressModalVisible(false);
    Alert.alert('Dirección guardada', `Se guardó "${newEtiqueta.trim() || 'Entrega'}" en tus puntos de entrega.`);
  };

  const userMetrics = useMemo(() => {
    const validOrders = state.orders.filter(o => o.estado !== ORDER_STATUS.CANCELADO);
    const totalSpent = validOrders.reduce((acc, o) => acc + Number(o.total || 0), 0);
    const realSavings = validOrders.reduce((acc, o) => {
      const orderSaving = (o.items || []).reduce((itemAcc, it) => {
        const regular = Number(it.precioRegular ?? it.precio ?? 0);
        const paid = Number(it.precio ?? 0);
        const diff = Math.max(0, regular - paid);
        return itemAcc + diff * Number(it.qty || 1);
      }, 0);
      return acc + orderSaving;
    }, 0);
    return {
      ordersCount: validOrders.length,
      totalSpent: totalSpent.toFixed(2),
      totalSavings: realSavings.toFixed(2),
    };
  }, [state.orders]);

  const handleSignOut = () => {
    logoutUser();
    onLogout();
  };

  const handleSaveProfile = () => {
    if (!nombre.trim() || telefono.trim().length !== 9) {
      Alert.alert('Datos requeridos', 'Ingresa un nombre válido y un número de celular de 9 dígitos.');
      return;
    }

    updateUserProfile({
      nombre: nombre.trim(),
      telefono: telefono.trim(),
      dni: dni.trim(),
      direccionActual: direccion.trim(),
      password,
    });

    setSaveToast(true);
    setTimeout(() => {
      setSaveToast(false);
      setEditModalVisible(false);
    }, 1200);
  };

  const initials = (state.user?.nombre || 'NA')
    .split(' ')
    .slice(0, 2)
    .map(w => w[0])
    .join('')
    .toUpperCase();

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Cabecera Hero limpia */}
        <GradientView colors={GRADIENTS.hero} style={styles.hero}>
          <View style={[styles.avatar, SHADOWS.card]}>
            <Text style={styles.avatarInitials}>{initials}</Text>
          </View>
          <Text style={styles.userName}>{state.user?.nombre || 'Cliente Mass'}</Text>
          <Text style={styles.userRole}>
            {state.user?.telefono ? `+51 ${state.user.telefono}` : 'Sin celular registrado'}
            {state.user?.dni ? ` • DNI ${state.user.dni}` : ''}
          </Text>

          <TouchableOpacity
            style={styles.editProfileBtn}
            activeOpacity={0.85}
            onPress={handleOpenEdit}>
            <MassIcon name="edit" size={14} color={COLORS.massBlueDark} />
            <Text style={styles.editProfileBtnText}>Editar mis datos</Text>
          </TouchableOpacity>
        </GradientView>

        <View style={styles.content}>
          {/* Tarjeta de Métricas Dinámicas de Compra y Ahorro */}
          <View style={[styles.statsCard, SHADOWS.card]}>
            <View style={styles.statBox}>
              <Text style={styles.statValue}>{userMetrics.ordersCount}</Text>
              <Text style={styles.statLabel}>Pedidos</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={[styles.statValue, { color: COLORS.emerald }]}>
                S/ {userMetrics.totalSavings}
              </Text>
              <Text style={styles.statLabel}>Ahorro Mass</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.statBox}>
              <Text style={styles.statValue}>S/ {userMetrics.totalSpent}</Text>
              <Text style={styles.statLabel}>Compras totales</Text>
            </View>
          </View>

          {/* Sección de Direcciones Guardadas */}
          <View style={[styles.infoCard, SHADOWS.card]}>
            <View style={styles.sectionHeaderRow}>
              <Text style={styles.cardSectionTitle}>Mis direcciones de entrega</Text>
              <TouchableOpacity onPress={() => setAddAddressModalVisible(true)}>
                <Text style={styles.linkText}>+ Añadir</Text>
              </TouchableOpacity>
            </View>

            {state.user?.direcciones && state.user.direcciones.length > 0 ? (
              state.user.direcciones.map((dir, index) => {
                const isCurrentAddress = state.user?.direccionActual === dir.direccion;
                return (
                  <TouchableOpacity
                    key={dir.id || index}
                    activeOpacity={0.8}
                    onPress={() =>
                      updateUserLocation({
                        direccionActual: dir.direccion,
                        coords: dir.coords || state.user?.coords,
                      })
                    }
                    style={[
                      styles.addressItem,
                      index > 0 && { marginTop: 8 },
                      isCurrentAddress && styles.addressItemActive,
                    ]}>
                    <View style={styles.addressIconBox}>
                      <MassIcon
                        name={dir.etiqueta?.toLowerCase().includes('trabajo') ? 'briefcase' : 'map-pin'}
                        size={16}
                        color={COLORS.massBlue}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.tagRow}>
                        <Text style={styles.addressLabel}>{dir.etiqueta || 'Dirección'}</Text>
                        {isCurrentAddress ? (
                          <View style={styles.defaultBadge}>
                            <Text style={styles.defaultBadgeText}>Actual</Text>
                          </View>
                        ) : dir.esPrincipal ? (
                          <View style={styles.principalBadge}>
                            <Text style={styles.principalBadgeText}>Principal</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.addressDetail}>{dir.direccion}</Text>
                    </View>
                    {isCurrentAddress && (
                      <MassIcon name="check-circle" size={16} color={COLORS.emerald} />
                    )}
                  </TouchableOpacity>
                );
              })
            ) : (
              <View style={styles.addressItem}>
                <View style={styles.addressIconBox}>
                  <MassIcon name="map-pin" size={16} color={COLORS.massBlue} />
                </View>
                <View style={{ flex: 1 }}>
                  <View style={styles.tagRow}>
                    <Text style={styles.addressLabel}>Principal</Text>
                    <View style={styles.defaultBadge}>
                      <Text style={styles.defaultBadgeText}>Actual</Text>
                    </View>
                  </View>
                  <Text style={styles.addressDetail}>
                    {state.user?.direccionActual || 'Sin dirección registrada'}
                  </Text>
                </View>
              </View>
            )}
          </View>

          {/* Sección de Métodos de Pago Interactiva */}
          <View style={[styles.infoCard, SHADOWS.card]}>
            <Text style={styles.cardSectionTitle}>Método de pago predeterminado</Text>

            {[
              {
                id: PAYMENT_METHODS.YAPE,
                badgeType: 'yape',
                name: 'Yape',
                sub: state.user?.telefono ? `+51 ${state.user.telefono}` : 'Vinculado a tu celular',
              },
              { id: PAYMENT_METHODS.PLIN, badgeType: 'plin', name: 'Plin', sub: 'Transferencia inmediata' },
              { id: PAYMENT_METHODS.CARD, badgeType: 'card', name: 'Tarjeta débito / crédito', sub: 'Visa, Mastercard u Oh!' },
            ].map((pm, idx) => {
              const isSelected = preferredPayment === pm.id;
              return (
                <TouchableOpacity
                  key={pm.id}
                  style={[
                    styles.paymentRow,
                    idx === 2 && { borderBottomWidth: 0, paddingBottom: 0 },
                  ]}
                  activeOpacity={0.75}
                  onPress={() => updateUserProfile({ metodoPagoPreferido: pm.id })}>
                  <PaymentBadge type={pm.badgeType} size={36} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.tagRow}>
                      <Text style={styles.payName}>{pm.name}</Text>
                      {isSelected && (
                        <View style={styles.preferredPill}>
                          <Text style={styles.preferredPillText}>Predeterminado</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.paySub}>{pm.sub}</Text>
                  </View>
                  {isSelected ? (
                    <View style={styles.activeCheck}>
                      <MassIcon name="check" size={12} color={COLORS.emerald} strokeWidth={2.8} />
                    </View>
                  ) : (
                    <MassIcon name="radio-off" size={18} color={COLORS.textMuted} strokeWidth={1.8} />
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          {/* Información de Sede Tiendas Mass */}
          <View style={[styles.infoCard, SHADOWS.card]}>
            <Text style={styles.cardSectionTitle}>Mi tienda Mass</Text>

            <View style={styles.infoRow}>
              <MassIcon name="store" size={16} color={COLORS.massBlue} />
              <View style={{ flex: 1 }}>
                <Text style={styles.storeName}>
                  {state.selectedStore?.nombre || 'Mass Jr. Del Comercio'}
                </Text>
                <Text style={styles.storeAddress}>
                  {state.selectedStore?.direccion || 'Cercado de Cajamarca'}
                </Text>
                <Text style={styles.storeHours}>
                  Horario: {state.selectedStore?.horario || '7:00 am - 10:00 pm'}
                </Text>
              </View>
            </View>
          </View>

          {/* Soporte y Seguridad */}
          <View style={[styles.infoCard, SHADOWS.card]}>
            <Text style={styles.cardSectionTitle}>Ayuda y soporte</Text>

            <TouchableOpacity
              style={styles.helpRow}
              onPress={() =>
                Alert.alert(
                  'Atención por WhatsApp',
                  'Escríbenos al 999 888 777 todos los días de 7:00 a. m. a 10:00 p. m.'
                )
              }>
              <MassIcon name="phone" size={16} color={COLORS.massBlue} />
              <Text style={styles.helpText}>Escríbenos por WhatsApp</Text>
              <MassIcon name="chevron-right" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.helpRow}
              onPress={() =>
                Alert.alert(
                  'Envíos y recojos',
                  'Puedes recoger gratis en cualquiera de nuestras tiendas dando tu clave de 4 dígitos o pedir delivery desde S/ 2.50.'
                )
              }>
              <MassIcon name="alert-circle" size={16} color={COLORS.massBlue} />
              <Text style={styles.helpText}>Dudas sobre envíos y recojos</Text>
              <MassIcon name="chevron-right" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          </View>

          {/* Botón discreto de Cierre de Sesión */}
          <TouchableOpacity style={styles.logoutBtn} activeOpacity={0.8} onPress={handleSignOut}>
            <MassIcon name="log-out" size={16} color={COLORS.massRed} />
            <Text style={styles.logoutText}>Cerrar sesión</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Modal para Editar Datos y Credenciales */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setEditModalVisible(false)}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback onPress={e => e.stopPropagation()}>
              <View style={[styles.editDialog, SHADOWS.floating]}>
                <View style={styles.dialogHeader}>
                  <Text style={styles.dialogTitle}>Editar mis datos</Text>
                  <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                    <MassIcon name="x" size={20} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={styles.dialogBody} keyboardShouldPersistTaps="handled">
                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>Nombre completo</Text>
                    <TextInput
                      style={styles.dialogInput}
                      value={nombre}
                      onChangeText={setNombre}
                      placeholder="Ej. Néstor José Abanto"
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>Celular (9 dígitos)</Text>
                    <TextInput
                      style={styles.dialogInput}
                      value={telefono}
                      onChangeText={setTelefono}
                      keyboardType="phone-pad"
                      maxLength={9}
                      placeholder="987654321"
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>DNI (8 dígitos)</Text>
                    <TextInput
                      style={styles.dialogInput}
                      value={dni}
                      onChangeText={setDni}
                      keyboardType="number-pad"
                      maxLength={8}
                      placeholder="72849103"
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>Dirección de entrega</Text>
                    <TextInput
                      style={styles.dialogInput}
                      value={direccion}
                      onChangeText={setDireccion}
                      placeholder="Calle, número y ciudad"
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>Contraseña</Text>
                    <TextInput
                      style={styles.dialogInput}
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry
                      placeholder="Nueva contraseña"
                    />
                  </View>

                  {saveToast && (
                    <View style={styles.toastSuccess}>
                      <MassIcon name="check-circle" size={16} color="#059669" />
                      <Text style={styles.toastSuccessText}>¡Datos actualizados con éxito!</Text>
                    </View>
                  )}

                  <TouchableOpacity
                    style={styles.saveDialogBtn}
                    activeOpacity={0.88}
                    onPress={handleSaveProfile}>
                    <Text style={styles.saveDialogBtnText}>Guardar cambios</Text>
                  </TouchableOpacity>
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal para Añadir Nueva Dirección */}
      <Modal
        visible={addAddressModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setAddAddressModalVisible(false)}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalOverlay}>
            <TouchableWithoutFeedback onPress={e => e.stopPropagation()}>
              <View style={[styles.editDialog, SHADOWS.floating]}>
                <View style={styles.dialogHeader}>
                  <Text style={styles.dialogTitle}>Añadir dirección de entrega</Text>
                  <TouchableOpacity onPress={() => setAddAddressModalVisible(false)}>
                    <MassIcon name="x" size={20} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <View style={styles.dialogBody}>
                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>Etiqueta (Ej. Casa, Trabajo, Familia)</Text>
                    <View style={{ flexDirection: 'row', gap: 8, marginBottom: 6 }}>
                      {['Casa', 'Trabajo', 'Familia'].map(tag => (
                        <TouchableOpacity
                          key={tag}
                          style={[
                            styles.tagOptionBtn,
                            newEtiqueta === tag && styles.tagOptionBtnActive,
                          ]}
                          onPress={() => setNewEtiqueta(tag)}>
                          <Text
                            style={[
                              styles.tagOptionText,
                              newEtiqueta === tag && styles.tagOptionTextActive,
                            ]}>
                            {tag}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                    <TextInput
                      style={styles.dialogInput}
                      value={newEtiqueta}
                      onChangeText={setNewEtiqueta}
                      placeholder="O escribe una etiqueta personalizada"
                    />
                  </View>

                  <View style={styles.fieldGroup}>
                    <Text style={styles.inputLabel}>Dirección completa</Text>
                    <TextInput
                      style={[styles.dialogInput, { minHeight: 60, textAlignVertical: 'top' }]}
                      value={newDireccion}
                      onChangeText={setNewDireccion}
                      multiline
                      placeholder="Calle, avenida, número, piso y referencia"
                    />
                  </View>

                  <TouchableOpacity
                    style={styles.saveDialogBtn}
                    activeOpacity={0.88}
                    onPress={handleAddNewAddress}>
                    <Text style={styles.saveDialogBtnText}>Guardar dirección</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  scrollContent: { paddingBottom: 40 },
  hero: {
    backgroundColor: COLORS.massBlue,
    paddingTop: 28,
    paddingBottom: 36,
    alignItems: 'center',
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: COLORS.massYellow,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
    borderWidth: 3,
    borderColor: '#FFFFFF',
  },
  avatarInitials: { fontSize: 24, fontWeight: '700', color: COLORS.massBlueDark },
  userName: { fontSize: 19, fontWeight: '700', color: '#FFFFFF', letterSpacing: -0.3 },
  userRole: { fontSize: 13, color: '#CBD5E1', marginTop: 4, fontWeight: '400' },
  editProfileBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.massYellow,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
    marginTop: 12,
  },
  editProfileBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.massBlueDark,
  },
  content: { padding: 16, marginTop: -20, gap: 14 },
  statsCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statBox: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1, backgroundColor: COLORS.border },
  statValue: { fontSize: 16, fontWeight: '700', color: COLORS.massBlue, fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, color: COLORS.textSecondary, marginTop: 3, fontWeight: '500' },
  infoCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 16,
    gap: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  linkText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.massBlue,
  },
  addressItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: COLORS.surfaceAlt,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  addressItemActive: {
    borderColor: COLORS.massBlue,
    backgroundColor: COLORS.massBlueLight,
  },
  addressIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: COLORS.massBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  addressLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  defaultBadge: {
    backgroundColor: '#DCFCE7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  defaultBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: '#166534',
  },
  principalBadge: {
    backgroundColor: COLORS.massBlueLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  principalBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.massBlue,
  },
  addressDetail: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  paymentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderSubtle,
  },
  preferredPill: {
    backgroundColor: COLORS.massBlueLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  preferredPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.massBlue,
  },
  payName: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  paySub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  activeCheck: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.emeraldLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  storeName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  storeAddress: {
    fontSize: 13,
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  storeHours: {
    fontSize: 12,
    color: COLORS.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  helpRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  helpText: {
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textPrimary,
    flex: 1,
  },
  logoutBtn: {
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: '#FEE2E2',
    paddingVertical: 14,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  logoutText: {
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.massRed,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.7)',
    justifyContent: 'flex-end',
  },
  editDialog: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    padding: 20,
  },
  dialogHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    paddingBottom: 10,
  },
  dialogTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.massBlue,
  },
  dialogBody: {
    gap: 12,
    paddingBottom: 30,
  },
  fieldGroup: {
    gap: 4,
  },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
  },
  dialogInput: {
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  tagOptionBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#F1F5F9',
    borderWidth: 1,
    borderColor: '#CBD5E1',
  },
  tagOptionBtnActive: {
    backgroundColor: COLORS.massBlueLight,
    borderColor: COLORS.massBlue,
  },
  tagOptionText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  tagOptionTextActive: {
    color: COLORS.massBlue,
    fontWeight: '700',
  },
  toastSuccess: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#DCFCE7',
    padding: 10,
    borderRadius: 10,
    gap: 6,
  },
  toastSuccessText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
  },
  saveDialogBtn: {
    backgroundColor: COLORS.massYellow,
    paddingVertical: 14,
    borderRadius: 14,
    alignItems: 'center',
    marginTop: 10,
  },
  saveDialogBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.massBlueDark,
  },
});
