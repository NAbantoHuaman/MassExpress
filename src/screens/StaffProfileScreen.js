// src/screens/StaffProfileScreen.js
// Ficha Corporativa y Gestión de Turno Operativo (Sin tarjetas personales, direcciones de casa ni carrito).
// Exclusiva para Operario Multifuncional de Sala y Administrador / Jefe de Zona de Tiendas Mass.

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Modal,
  StyleSheet,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useMass } from '../context/MassContext';
import { ORDER_STATUS } from '../models/OrderModel';
import { COLORS, GRADIENTS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { GradientView, PrimaryButton } from '../components/ui';

export const StaffProfileScreen = ({ onLogout, onNavigateRoute }) => {
  const {
    state,
    logoutUser,
    updateUserProfile,
    setStaffAssignedStore,
    refreshOperationalData,
  } = useMass();

  const user = state.user || {};
  const roleStr = String(user.rol || 'Operario');
  const isAdmin =
    roleStr.toLowerCase().includes('admin') || roleStr.toLowerCase().includes('jefe');

  const assignedSedeId =
    user.sedeAsignadaId || state.selectedStore?.id || state.stores?.[0]?.id || 'store-caj-1';
  const assignedStore =
    (state.stores || []).find(s => s.id === assignedSedeId) || state.stores?.[0] || null;

  // Modales operativos: edición de ficha corporativa y selector de sede
  const [editModalVisible, setEditModalVisible] = useState(false);
  const [nombreInput, setNombreInput] = useState(user.nombre || '');
  const [dniInput, setDniInput] = useState(user.dni || '');
  const [editError, setEditError] = useState('');

  const [storePickerVisible, setStorePickerVisible] = useState(false);
  const [storeSearch, setStoreSearch] = useState('');
  const [isSyncing, setIsSyncing] = useState(false);

  const initials = useMemo(() => {
    const parts = String(user.nombre || 'TM')
      .trim()
      .split(/\s+/)
      .slice(0, 2);
    return parts.map(p => p[0]?.toUpperCase() || '').join('') || 'TM';
  }, [user.nombre]);

  const shiftStats = useMemo(() => {
    const allOrders = state.allOrders || [];
    const scopedOrders = isAdmin
      ? allOrders
      : allOrders.filter(o => o.sedeId === assignedSedeId);

    const pendingPick = scopedOrders.filter(o => o.estado === ORDER_STATUS.PENDIENTE).length;
    const waitingPin = scopedOrders.filter(o => o.estado === ORDER_STATUS.EN_ATENCION).length;
    const closedWithPin = scopedOrders.filter(o => o.estado === ORDER_STATUS.FINALIZADO).length;
    const lowStockCount = (state.products || []).filter(
      p => Number(p.stock ?? 0) <= 20
    ).length;

    return { pendingPick, waitingPin, closedWithPin, lowStockCount };
  }, [state.allOrders, state.products, isAdmin, assignedSedeId]);

  const staffCode = isAdmin
    ? `Cód. ${String(user.dni || '7098').slice(-4)}`
    : `Cód. ${String(user.dni || '7123').slice(-4)}`;

  const handleSyncNow = async () => {
    setIsSyncing(true);
    await refreshOperationalData(assignedSedeId);
    setIsSyncing(false);
  };

  const handleSaveStaffData = () => {
    if (nombreInput.trim().length < 4) {
      setEditError('Escribe tu nombre y apellido.');
      return;
    }
    if (dniInput.trim() && !/^\d{8}$/.test(dniInput.trim())) {
      setEditError('Tu DNI debe tener 8 números.');
      return;
    }
    updateUserProfile({
      nombre: nombreInput.trim(),
      dni: dniInput.trim(),
    });
    setEditModalVisible(false);
  };

  const handleEndShift = () => {
    logoutUser();
    if (onLogout) {
      onLogout();
    }
  };

  const rolePermissions = isAdmin
    ? [
        'Pausar o reanudar pedidos en una tienda cuando llega mercadería',
        'Ver las ventas del día, compra promedio y medios de pago usados',
        'Revisar los pedidos entregados con clave de 4 números',
        'Ajustar y reponer el stock disponible de cada tienda',
      ]
    : [
        'Ver los pedidos pagados apenas entran a la tienda',
        'Marcar cada producto mientras armas la bolsa en los pasillos',
        'Pedir la clave de 4 números antes de entregar el pedido',
        'Sumar mercadería nueva (+10) o registrar bajas en tienda',
      ];

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}>
        {/* Fotocheck Digital Corporativo Tiendas Mass (Cabecera continua sin corte superior) */}
        <GradientView
          colors={isAdmin ? GRADIENTS.dark : GRADIENTS.hero}
          style={styles.credentialHero}>
          <View style={styles.companyRow}>
            <View style={styles.companyBadge}>
              <MassIcon name="shield" size={12} color={COLORS.massBlueDark} />
              <Text style={styles.companyBadgeText}>TIENDAS MASS</Text>
            </View>
            <View style={styles.shiftLivePill}>
              <View style={styles.liveGreenDot} />
              <Text style={styles.shiftLiveText}>EN TURNO</Text>
            </View>
          </View>

          <View style={styles.staffMainRow}>
            <View style={styles.avatarBox}>
              <Text style={styles.avatarInitials}>{initials}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.roleHeadline}>
                {isAdmin ? 'ENCARGADO DE TIENDA' : 'PERSONAL DE TIENDA'}
              </Text>
              <Text style={styles.staffName}>{user.nombre || 'Lucía Paredes Soto'}</Text>
              <Text style={styles.staffSub}>
                {staffCode} • DNI {user.dni || '71234568'} • +51 {user.telefono}
              </Text>
            </View>
            <TouchableOpacity
              style={styles.editIconBtn}
              onPress={() => {
                setNombreInput(user.nombre || '');
                setDniInput(user.dni || '');
                setEditError('');
                setEditModalVisible(true);
              }}>
              <MassIcon name="edit" size={16} color="#FFFFFF" />
            </TouchableOpacity>
          </View>

          <View style={styles.credentialFooter}>
            <View style={styles.credMetaItem}>
              <MassIcon name="store" size={13} color={COLORS.massYellow} />
              <Text style={styles.credMetaText} numberOfLines={1}>
                Tienda: {assignedStore?.nombre || 'Mass Jr. Del Comercio'}
              </Text>
            </View>
            <View style={styles.credMetaItem}>
              <MassIcon name="clock" size={13} color={COLORS.massYellow} />
              <Text style={styles.credMetaText}>7:00 am - 10:00 pm</Text>
            </View>
          </View>
        </GradientView>

        {/* Indicadores Operativos del Turno en Vivo */}
        <View style={styles.bodyPadding}>
          <View style={[styles.sectionCard, SHADOWS.card]}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Resumen de tu turno</Text>
              <TouchableOpacity onPress={handleSyncNow}>
                <Text style={styles.linkAction}>
                  {isSyncing ? 'Actualizando...' : 'Actualizar'}
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.metricsGrid}>
              <TouchableOpacity
                style={[styles.metricTile, { backgroundColor: '#FFFBEB', borderColor: '#FDE68A' }]}
                activeOpacity={0.8}
                onPress={() => onNavigateRoute && onNavigateRoute('operator')}>
                <MassIcon name="clipboard" size={17} color="#B45309" />
                <Text style={[styles.metricNum, { color: '#B45309' }]}>
                  {shiftStats.pendingPick}
                </Text>
                <Text style={styles.metricLabel}>Por armar</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.metricTile, { backgroundColor: COLORS.massBlueLight, borderColor: '#BFDBFE' }]}
                activeOpacity={0.8}
                onPress={() => onNavigateRoute && onNavigateRoute('operator')}>
                <MassIcon name="key" size={17} color={COLORS.massBlue} />
                <Text style={[styles.metricNum, { color: COLORS.massBlue }]}>
                  {shiftStats.waitingPin}
                </Text>
                <Text style={styles.metricLabel}>Por entregar</Text>
              </TouchableOpacity>

              <View
                style={[styles.metricTile, { backgroundColor: '#F0FDF4', borderColor: '#BBF7D0' }]}>
                <MassIcon name="check-circle" size={17} color="#15803D" />
                <Text style={[styles.metricNum, { color: '#15803D' }]}>
                  {shiftStats.closedWithPin}
                </Text>
                <Text style={styles.metricLabel}>Entregados hoy</Text>
              </View>

              <TouchableOpacity
                style={[styles.metricTile, { backgroundColor: '#FEF2F2', borderColor: '#FECACA' }]}
                activeOpacity={0.8}
                onPress={() => onNavigateRoute && onNavigateRoute('inventory')}>
                <MassIcon name="package" size={17} color={COLORS.massRed} />
                <Text style={[styles.metricNum, { color: COLORS.massRed }]}>
                  {shiftStats.lowStockCount}
                </Text>
                <Text style={styles.metricLabel}>Por reponer</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Sede Asignada para el Turno */}
          <View style={[styles.sectionCard, SHADOWS.card]}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Tu tienda de turno</Text>
              {assignedStore && (
                <View
                  style={[
                    styles.sedeStateBadge,
                    { backgroundColor: assignedStore.pausada ? '#FEF3C7' : '#DCFCE7' },
                  ]}>
                  <Text
                    style={[
                      styles.sedeStateText,
                      { color: assignedStore.pausada ? '#B45309' : '#15803D' },
                    ]}>
                    {assignedStore.pausada ? 'PAUSADA' : 'ABIERTA'}
                  </Text>
                </View>
              )}
            </View>

            <Text style={styles.helperText}>
              Esta es la tienda donde estás trabajando hoy:
            </Text>

            {assignedStore && (
              <View style={[styles.storeOptionRow, styles.storeOptionRowActive]}>
                <View style={styles.assignedIconCircle}>
                  <MassIcon name="store" size={18} color={COLORS.massBlue} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.storeOptionTitle, { color: COLORS.massBlueDark, fontWeight: '800' }]}>
                    {assignedStore.nombre}
                  </Text>
                  <Text style={styles.storeOptionAddr} numberOfLines={2}>
                    {assignedStore.direccion} • {assignedStore.ciudad}
                  </Text>
                </View>
                <View style={styles.assignedTag}>
                  <Text style={styles.assignedTagText}>Activa</Text>
                </View>
              </View>
            )}

            <TouchableOpacity
              style={styles.changeStoreBtn}
              activeOpacity={0.85}
              onPress={() => {
                setStoreSearch('');
                setStorePickerVisible(true);
              }}>
              <MassIcon name="map-pin" size={14} color={COLORS.massBlue} />
              <Text style={styles.changeStoreBtnText}>
                Cambiar de tienda ({state.stores?.length || 0} locales)
              </Text>
              <MassIcon name="chevron-right" size={15} color={COLORS.massBlue} />
            </TouchableOpacity>
          </View>

          {/* Facultades Operativas Habilitadas */}
          <View style={[styles.sectionCard, SHADOWS.card]}>
            <Text style={styles.sectionTitle}>Lo que puedes hacer aquí</Text>
            {rolePermissions.map((perm, idx) => (
              <View key={idx} style={styles.permRow}>
                <View style={styles.permCheckCircle}>
                  <MassIcon name="check" size={11} color={COLORS.massBlue} strokeWidth={3} />
                </View>
                <Text style={styles.permText}>{perm}</Text>
              </View>
            ))}
          </View>

          {/* Cierre de Turno */}
          <PrimaryButton
            label="Cerrar sesión"
            icon="log-out"
            variant="danger"
            onPress={handleEndShift}
          />
        </View>
      </ScrollView>

      {/* Modal para Editar Datos del Colaborador */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback onPress={e => e.stopPropagation()}>
              <View style={[styles.modalCard, SHADOWS.floating]}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.modalTitle}>Editar mis datos</Text>
                  <TouchableOpacity onPress={() => setEditModalVisible(false)}>
                    <MassIcon name="x" size={20} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.fieldLabel}>Nombre y apellidos</Text>
                <TextInput
                  style={styles.textInput}
                  value={nombreInput}
                  onChangeText={setNombreInput}
                  placeholder="Ej. Joel Yaro Leguía"
                />

                <Text style={styles.fieldLabel}>DNI (8 dígitos)</Text>
                <TextInput
                  style={styles.textInput}
                  value={dniInput}
                  onChangeText={v => setDniInput(v.replace(/\D/g, '').slice(0, 8))}
                  keyboardType="number-pad"
                  maxLength={8}
                  placeholder="71234568"
                />

                {editError ? <Text style={styles.errorText}>{editError}</Text> : null}

                <PrimaryButton
                  label="Guardar cambios"
                  icon="check-circle"
                  variant="blue"
                  onPress={handleSaveStaffData}
                  style={{ marginTop: 10 }}
                />
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>

      {/* Modal Selector de Sede Asignada con Buscador */}
      <Modal
        visible={storePickerVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setStorePickerVisible(false)}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback onPress={e => e.stopPropagation()}>
              <View style={[styles.modalCard, SHADOWS.floating, { maxHeight: '80%' }]}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.modalTitle}>Seleccionar sede de turno</Text>
                  <TouchableOpacity onPress={() => setStorePickerVisible(false)}>
                    <MassIcon name="x" size={20} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <TextInput
                  style={styles.textInput}
                  value={storeSearch}
                  onChangeText={setStoreSearch}
                  placeholder="Filtrar por nombre, avenida o ciudad..."
                />

                <ScrollView
                  style={{ maxHeight: 340 }}
                  contentContainerStyle={{ gap: 8 }}
                  keyboardShouldPersistTaps="handled"
                  showsVerticalScrollIndicator={false}>
                  {(state.stores || [])
                    .filter(st => {
                      const q = storeSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        st.nombre.toLowerCase().includes(q) ||
                        st.direccion.toLowerCase().includes(q) ||
                        st.ciudad.toLowerCase().includes(q)
                      );
                    })
                    .map(st => {
                      const isAssigned = st.id === assignedSedeId;
                      return (
                        <TouchableOpacity
                          key={st.id}
                          style={[
                            styles.storeOptionRow,
                            isAssigned && styles.storeOptionRowActive,
                          ]}
                          onPress={() => {
                            setStaffAssignedStore(st.id);
                            setStorePickerVisible(false);
                          }}>
                          <MassIcon
                            name={isAssigned ? 'radio-on' : 'radio-off'}
                            size={17}
                            color={isAssigned ? COLORS.massBlue : COLORS.textMuted}
                          />
                          <View style={{ flex: 1 }}>
                            <Text
                              style={[
                                styles.storeOptionTitle,
                                isAssigned && { color: COLORS.massBlueDark, fontWeight: '800' },
                              ]}>
                              {st.nombre}
                            </Text>
                            <Text style={styles.storeOptionAddr} numberOfLines={1}>
                              {st.direccion} • {st.ciudad}
                            </Text>
                          </View>
                          {st.pausada ? (
                            <View style={[styles.assignedTag, { backgroundColor: '#FEF3C7' }]}>
                              <Text style={[styles.assignedTagText, { color: '#92400E' }]}>
                                Pausada
                              </Text>
                            </View>
                          ) : isAssigned ? (
                            <View style={styles.assignedTag}>
                              <Text style={styles.assignedTagText}>Actual</Text>
                            </View>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                </ScrollView>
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
  scrollContent: { paddingBottom: 34 },
  credentialHero: {
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
    gap: 14,
  },
  companyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  companyBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: COLORS.massYellow,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  companyBadgeText: {
    fontSize: 9,
    fontWeight: '900',
    color: COLORS.massBlueDark,
    letterSpacing: 0.3,
    paddingRight: 2,
  },
  shiftLivePill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 5,
    backgroundColor: 'rgba(34, 197, 94, 0.22)',
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 12,
  },
  liveGreenDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#4ADE80',
  },
  shiftLiveText: {
    fontSize: 9,
    fontWeight: '800',
    color: '#FFFFFF',
    paddingRight: 2,
  },
  staffMainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  avatarBox: {
    width: 54,
    height: 54,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 209, 0, 0.18)',
    borderWidth: 1.5,
    borderColor: COLORS.massYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitials: {
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.massYellow,
  },
  roleHeadline: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massYellow,
    letterSpacing: 0.5,
  },
  staffName: {
    fontSize: 17,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 2,
  },
  staffSub: {
    fontSize: 11,
    color: '#CBD5E1',
    marginTop: 3,
    fontWeight: '500',
  },
  editIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  credentialFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.14)',
    gap: 10,
  },
  credMetaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
  },
  credMetaText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#E2E8F0',
  },
  bodyPadding: {
    paddingHorizontal: 16,
    paddingTop: 10,
    gap: 14,
  },
  sectionCard: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 10,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  linkAction: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  metricsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 9,
  },
  metricTile: {
    width: '48.4%',
    borderRadius: 13,
    padding: 12,
    borderWidth: 1,
    gap: 4,
  },
  metricNum: {
    fontSize: 21,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  sedeStateBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 8,
  },
  sedeStateText: {
    fontSize: 9,
    fontWeight: '900',
  },
  helperText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 17,
  },
  storeOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 11,
    borderRadius: 12,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  storeOptionRowActive: {
    backgroundColor: COLORS.massBlueLight,
    borderColor: COLORS.massBlue,
  },
  storeOptionTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  storeOptionAddr: {
    fontSize: 11,
    color: COLORS.textSecondary,
    marginTop: 1,
  },
  assignedTag: {
    backgroundColor: COLORS.massYellow,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 7,
  },
  assignedTagText: {
    fontSize: 10,
    fontWeight: '900',
    color: COLORS.massBlueDark,
  },
  assignedIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 11,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  changeStoreBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 11,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  changeStoreBtnText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.massBlue,
  },
  permRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
  },
  permCheckCircle: {
    width: 19,
    height: 19,
    borderRadius: 10,
    backgroundColor: COLORS.massBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  permText: {
    flex: 1,
    fontSize: 12,
    color: COLORS.textSecondary,
    lineHeight: 18,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.62)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    gap: 10,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  textInput: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  errorText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.massRed,
  },
});
