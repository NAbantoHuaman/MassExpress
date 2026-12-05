// src/screens/StoreInventoryScreen.js
// Módulo Operativo de Inventario en Sala y Reposición de Góndola
// Exclusivo para Operario Multifuncional y Administrador de Sede (sin carrito ni compras de cliente).
// Cualquier reposición (+10 jaba), baja por merma (-1) o arqueo físico impacta en tiempo real
// el catálogo del Cliente, SQLite local y el Backend API REST.

import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Image,
  Modal,
  StyleSheet,
  TouchableWithoutFeedback,
  Keyboard,
} from 'react-native';
import { useMass } from '../context/MassContext';
import { COLORS, GRADIENTS, SHADOWS, RADIUS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { GradientView, PrimaryButton } from '../components/ui';

const STOCK_REASONS = [
  'Llegó mercadería a tienda',
  'Conteo en estantes',
  'Producto dañado o vencido',
];

export const StoreInventoryScreen = () => {
  const {
    state,
    selectStore,
    adjustProductStock,
    refreshOperationalData,
  } = useMass();

  const activeSedeId =
    state.selectedStore?.id || state.user?.sedeAsignadaId || state.stores?.[0]?.id || 'store-caj-1';
  const activeStore =
    (state.stores || []).find(s => s.id === activeSedeId) || state.stores?.[0] || null;

  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState('ALL'); // 'ALL' | 'LOW' | 'OUT' | categoryId
  const [syncing, setSyncing] = useState(false);
  const [imgErrors, setImgErrors] = useState({});

  // Modal de Conteo Físico / Arqueo de Góndola
  const [auditProduct, setAuditProduct] = useState(null);
  const [exactCountInput, setExactCountInput] = useState('');
  const [auditReason, setAuditReason] = useState(STOCK_REASONS[0]);
  const [lastAdjustedBanner, setLastAdjustedBanner] = useState('');

  const normalizeStr = str =>
    String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const inventoryStats = useMemo(() => {
    const prods = state.products || [];
    const totalSkus = prods.length;
    const totalUnits = prods.reduce((acc, p) => acc + Math.max(0, Number(p.stock || 0)), 0);
    const lowCount = prods.filter(p => Number(p.stock || 0) > 0 && Number(p.stock || 0) <= 20).length;
    const outCount = prods.filter(p => Number(p.stock || 0) <= 0).length;
    return { totalSkus, totalUnits, lowCount, outCount, alertCount: lowCount + outCount };
  }, [state.products]);

  const filteredProducts = useMemo(() => {
    const q = normalizeStr(searchQuery.trim());
    return (state.products || [])
      .filter(prod => {
        const st = Number(prod.stock || 0);
        const matchesSearch =
          !q ||
          normalizeStr(prod.nombre).includes(q) ||
          normalizeStr(prod.sku).includes(q) ||
          normalizeStr(prod.marca).includes(q) ||
          normalizeStr(prod.categoria).includes(q);

        if (!matchesSearch) return false;
        if (filterMode === 'ALL') return true;
        if (filterMode === 'LOW') return st <= 20;
        if (filterMode === 'OUT') return st <= 0;
        return prod.categoria === filterMode;
      })
      .sort((a, b) => Number(a.stock || 0) - Number(b.stock || 0));
  }, [state.products, searchQuery, filterMode]);

  const handleManualSync = async () => {
    setSyncing(true);
    await refreshOperationalData(activeSedeId);
    setSyncing(false);
  };

  const handleSelectSede = store => {
    selectStore(store);
  };

  const handleQuickDelta = (prod, delta) => {
    const nextVal = Math.max(0, Number(prod.stock || 0) + delta);
    adjustProductStock(prod.id, { exactStock: nextVal, sedeId: activeSedeId });
    setLastAdjustedBanner(
      `${prod.nombre}: quedaron ${nextVal} und. en ${activeStore?.nombre || 'tienda'}`
    );
  };

  const openAuditModal = prod => {
    setAuditProduct(prod);
    setExactCountInput(String(Number(prod.stock ?? 0)));
    setAuditReason(STOCK_REASONS[0]);
  };

  const handleSaveAudit = () => {
    if (!auditProduct) return;
    const parsed = parseInt(String(exactCountInput || '0').replace(/\D/g, ''), 10);
    const cleanStock = Number.isNaN(parsed) ? 0 : Math.max(0, parsed);
    adjustProductStock(auditProduct.id, { exactStock: cleanStock, sedeId: activeSedeId });
    setLastAdjustedBanner(
      `Stock guardado (${auditProduct.nombre}): ${cleanStock} unidades disponibles.`
    );
    setAuditProduct(null);
  };

  const renderItem = ({ item }) => {
    const stock = Math.max(0, Number(item.stock ?? 0));
    const isOut = stock === 0;
    const isLow = stock > 0 && stock <= 20;
    const fillRatio = Math.min(1, stock / 80);

    const statusLabel = isOut
      ? 'Agotado'
      : isLow
      ? 'Quedan pocos'
      : 'Con stock';

    const statusColors = isOut
      ? { bg: '#FEE2E2', fg: COLORS.massRed, bar: COLORS.massRed }
      : isLow
      ? { bg: '#FEF3C7', fg: '#B45309', bar: '#F59E0B' }
      : { bg: '#DCFCE7', fg: '#15803D', bar: '#16A34A' };

    return (
      <View style={[styles.skuCard, SHADOWS.card, isOut && styles.skuCardOut]}>
        <View style={styles.skuTopRow}>
          {/* Miniatura del SKU */}
          <View style={styles.thumbBox}>
            {item.imagen && !imgErrors[item.id] ? (
              <Image
                source={{ uri: item.imagen }}
                style={styles.thumbImg}
                resizeMode="contain"
                onError={() => setImgErrors(prev => ({ ...prev, [item.id]: true }))}
              />
            ) : (
              <MassIcon name="package" size={24} color={COLORS.massBlue} />
            )}
          </View>

          {/* Datos Maestros del SKU */}
          <View style={{ flex: 1 }}>
            <View style={styles.skuMetaRow}>
              <View style={styles.skuCodePill}>
                <Text style={styles.skuCodeText}>{item.sku}</Text>
              </View>
              <Text style={styles.brandLabel}>{item.marca}</Text>
              <View style={[styles.healthBadge, { backgroundColor: statusColors.bg }]}>
                <Text style={[styles.healthBadgeText, { color: statusColors.fg }]}>
                  {statusLabel}
                </Text>
              </View>
            </View>

            <Text style={styles.prodName} numberOfLines={1}>
              {item.nombre}
            </Text>

            <View style={styles.priceUnitRow}>
              <Text style={styles.unitLabel}>{item.unidad}</Text>
              <Text style={styles.dotSep}>•</Text>
              <Text style={styles.shelfPrice}>S/ {Number(item.precio).toFixed(2)}</Text>
            </View>

            {/* Barra de Nivel en Góndola */}
            <View style={styles.levelTrack}>
              <View
                style={[
                  styles.levelFill,
                  { width: `${Math.max(isOut ? 0 : 6, Math.round(fillRatio * 100))}%`, backgroundColor: statusColors.bar },
                ]}
              />
            </View>
          </View>
        </View>

        {/* Controles Operativos de Sala (Sin Carrito de Compras) */}
        <View style={styles.opsFooter}>
          <View style={styles.stockCounterBox}>
            <Text style={styles.stockCounterCaption}>EN TIENDA</Text>
            <Text
              style={[
                styles.stockCounterVal,
                isOut && { color: COLORS.massRed },
                isLow && { color: '#B45309' },
              ]}>
              {stock} <Text style={styles.stockCounterUnit}>und.</Text>
            </Text>
          </View>

          <View style={styles.opsBtnGroup}>
            <TouchableOpacity
              disabled={isOut}
              style={[styles.opsSmallBtn, styles.opsMermaBtn, isOut && { opacity: 0.4 }]}
              onPress={() => handleQuickDelta(item, -1)}>
              <MassIcon name="minus" size={13} color={COLORS.massRed} strokeWidth={2.5} />
              <Text style={styles.opsMermaText}>1 Baja</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.opsSmallBtn, styles.opsRestockBtn]}
              onPress={() => handleQuickDelta(item, 10)}>
              <MassIcon name="plus" size={13} color={COLORS.massBlueDark} strokeWidth={2.6} />
              <Text style={styles.opsRestockText}>10 Reponer</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.opsSmallBtn, styles.opsAuditBtn]}
              onPress={() => openAuditModal(item)}>
              <MassIcon name="edit" size={13} color={COLORS.massBlue} strokeWidth={2.2} />
              <Text style={styles.opsAuditText}>Editar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      {/* Cabecera Operativa de Almacén y Góndola */}
      <GradientView colors={GRADIENTS.hero} style={styles.header}>
        <View style={styles.headerTopRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.eyebrow}>STOCK DE TIENDA</Text>
            <Text style={styles.headerTitle}>Productos y reposición</Text>
          </View>

          <TouchableOpacity
            style={styles.syncPill}
            activeOpacity={0.8}
            onPress={handleManualSync}>
            <MassIcon
              name={syncing ? 'loader' : 'refresh'}
              size={13}
              color={COLORS.massYellow}
            />
            <Text style={styles.syncPillText}>
              {syncing ? 'Actualizando' : state.apiConnected ? 'En línea' : 'Local'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Selector de Sede Operativa */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sedeRow}>
          {(state.stores || []).map(st => {
            const active = st.id === activeSedeId;
            return (
              <TouchableOpacity
                key={st.id}
                style={[styles.sedeChip, active && styles.sedeChipActive]}
                onPress={() => handleSelectSede(st)}>
                <MassIcon
                  name="store"
                  size={12}
                  color={active ? COLORS.massBlueDark : '#E2E8F0'}
                />
                <Text style={[styles.sedeChipText, active && styles.sedeChipTextActive]}>
                  {st.nombre.replace(/^Mass\s+/i, '')}
                  {st.pausada ? ' • Pausada' : ''}
                </Text>
              </TouchableOpacity>
            );
          })}
        </ScrollView>

        {/* Buscador Técnico por SKU / Marca / Producto */}
        <View style={styles.searchBar}>
          <MassIcon name="search" size={16} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Buscar producto, marca o código..."
            placeholderTextColor={COLORS.textMuted}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <MassIcon name="x" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </GradientView>

      <FlatList
        data={filteredProducts}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View style={styles.headerWidgets}>
            {/* Resumen Numérico de Existencias */}
            <View style={styles.kpiStrip}>
              <View style={[styles.kpiBox, SHADOWS.card]}>
                <Text style={styles.kpiLabel}>PRODUCTOS</Text>
                <Text style={styles.kpiNum}>{inventoryStats.totalSkus}</Text>
              </View>
              <View style={[styles.kpiBox, SHADOWS.card]}>
                <Text style={styles.kpiLabel}>TOTAL UNIDADES</Text>
                <Text style={styles.kpiNum}>{inventoryStats.totalUnits}</Text>
              </View>
              <View
                style={[
                  styles.kpiBox,
                  SHADOWS.card,
                  inventoryStats.alertCount > 0 && {
                    backgroundColor: '#FFFBEB',
                    borderColor: '#FCD34D',
                  },
                ]}>
                <Text style={styles.kpiLabel}>POR REPONER</Text>
                <Text
                  style={[
                    styles.kpiNum,
                    {
                      color:
                        inventoryStats.alertCount > 0 ? '#B45309' : COLORS.emerald,
                    },
                  ]}>
                  {inventoryStats.alertCount}
                </Text>
              </View>
            </View>

            {/* Confirmación instantánea del último ajuste */}
            {lastAdjustedBanner ? (
              <View style={styles.feedbackBanner}>
                <MassIcon name="check-circle" size={15} color="#15803D" />
                <Text style={styles.feedbackBannerText} numberOfLines={2}>
                  {lastAdjustedBanner}
                </Text>
                <TouchableOpacity onPress={() => setLastAdjustedBanner('')}>
                  <MassIcon name="x" size={14} color="#15803D" />
                </TouchableOpacity>
              </View>
            ) : null}

            {/* Filtros Operativos */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.filterRow}>
              {[
                { id: 'ALL', label: `Todos (${inventoryStats.totalSkus})`, icon: 'grid' },
                {
                  id: 'LOW',
                  label: `Por reponer (${inventoryStats.alertCount})`,
                  icon: 'alert-circle',
                },
                ...(state.categories || [])
                  .filter(c => c.id !== 'Todos')
                  .map(c => ({ id: c.id, label: c.label, icon: c.icon || 'package' })),
              ].map(chip => {
                const active = filterMode === chip.id;
                return (
                  <TouchableOpacity
                    key={chip.id}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                    onPress={() => setFilterMode(chip.id)}>
                    <MassIcon
                      name={chip.icon}
                      size={13}
                      color={active ? '#FFFFFF' : COLORS.massBlue}
                    />
                    <Text
                      style={[
                        styles.filterChipText,
                        active && styles.filterChipTextActive,
                      ]}>
                      {chip.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={
          <View style={[styles.emptyBox, SHADOWS.card]}>
            <MassIcon name="package" size={30} color={COLORS.massBlue} />
            <Text style={styles.emptyTitle}>No encontramos productos</Text>
            <Text style={styles.emptySub}>
              Prueba con otro nombre o cambia la categoría seleccionada.
            </Text>
          </View>
        }
      />

      {/* Modal de Conteo Físico / Arqueo de Góndola */}
      <Modal
        visible={Boolean(auditProduct)}
        transparent
        animationType="fade"
        onRequestClose={() => setAuditProduct(null)}>
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback onPress={e => e.stopPropagation()}>
              <View style={[styles.modalCard, SHADOWS.floating]}>
                <View style={styles.modalHeader}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.modalEyebrow}>
                      ACTUALIZAR STOCK • {auditProduct?.sku}
                    </Text>
                    <Text style={styles.modalTitle} numberOfLines={2}>
                      {auditProduct?.nombre}
                    </Text>
                  </View>
                  <TouchableOpacity onPress={() => setAuditProduct(null)}>
                    <MassIcon name="x" size={20} color={COLORS.textSecondary} />
                  </TouchableOpacity>
                </View>

                <Text style={styles.modalFieldLabel}>
                  Cantidad actual en {activeStore?.nombre || 'tienda'}
                </Text>
                <TextInput
                  style={styles.countInput}
                  value={exactCountInput}
                  onChangeText={val => setExactCountInput(val.replace(/\D/g, '').slice(0, 4))}
                  keyboardType="number-pad"
                  placeholder="0"
                />

                {/* Atajos rápidos de almacén */}
                <View style={styles.presetRow}>
                  {[
                    { label: 'Agotado (0)', val: 0 },
                    {
                      label: '+12 Display',
                      val: Number(exactCountInput || 0) + 12,
                    },
                    {
                      label: '+24 Caja',
                      val: Number(exactCountInput || 0) + 24,
                    },
                    { label: 'Tope (80)', val: 80 },
                  ].map(preset => (
                    <TouchableOpacity
                      key={preset.label}
                      style={styles.presetPill}
                      onPress={() => setExactCountInput(String(preset.val))}>
                      <Text style={styles.presetPillText}>{preset.label}</Text>
                    </TouchableOpacity>
                  ))}
                </View>

                <Text style={styles.modalFieldLabel}>Motivo del cambio</Text>
                <View style={{ gap: 6 }}>
                  {STOCK_REASONS.map(r => {
                    const sel = auditReason === r;
                    return (
                      <TouchableOpacity
                        key={r}
                        style={[styles.reasonRow, sel && styles.reasonRowActive]}
                        onPress={() => setAuditReason(r)}>
                        <MassIcon
                          name={sel ? 'radio-on' : 'radio-off'}
                          size={15}
                          color={sel ? COLORS.massBlue : COLORS.textMuted}
                        />
                        <Text
                          style={[styles.reasonText, sel && styles.reasonTextActive]}>
                          {r}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <PrimaryButton
                  label="Guardar stock"
                  icon="check-circle"
                  variant="blue"
                  onPress={handleSaveAudit}
                  style={{ marginTop: 14 }}
                />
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
  header: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 16,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    gap: 10,
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  eyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massYellow,
    letterSpacing: 0.7,
  },
  headerTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    marginTop: 1,
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  syncPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    paddingRight: 2,
  },
  sedeRow: { gap: 8, paddingRight: 8 },
  sedeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.14)',
  },
  sedeChipActive: {
    backgroundColor: COLORS.massYellow,
  },
  sedeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#E2E8F0',
  },
  sedeChipTextActive: {
    color: COLORS.massBlueDark,
    fontWeight: '800',
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  listContent: {
    padding: 16,
    paddingBottom: 32,
    gap: 12,
  },
  headerWidgets: {
    gap: 12,
    marginBottom: 4,
  },
  kpiStrip: {
    flexDirection: 'row',
    gap: 10,
  },
  kpiBox: {
    flex: 1,
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  kpiLabel: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
    letterSpacing: 0.4,
  },
  kpiNum: {
    fontSize: 19,
    fontWeight: '900',
    color: COLORS.massBlue,
    marginTop: 3,
    fontVariant: ['tabular-nums'],
  },
  feedbackBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  feedbackBannerText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
  },
  filterRow: { gap: 8, paddingRight: 6 },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 18,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  filterChipActive: {
    backgroundColor: COLORS.massBlue,
    borderColor: COLORS.massBlue,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  skuCard: {
    backgroundColor: COLORS.surface,
    borderRadius: RADIUS.md,
    padding: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 11,
  },
  skuCardOut: {
    borderColor: '#FECACA',
    backgroundColor: '#FFFBFB',
  },
  skuTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  thumbBox: {
    width: 56,
    height: 56,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
  },
  thumbImg: {
    width: '100%',
    height: '100%',
  },
  skuMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  skuCodePill: {
    backgroundColor: COLORS.massBlueLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  skuCodeText: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massBlue,
    fontVariant: ['tabular-nums'],
  },
  brandLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
  },
  healthBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    marginLeft: 'auto',
  },
  healthBadgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  prodName: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 4,
  },
  priceUnitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  unitLabel: {
    fontSize: 11,
    color: COLORS.textSecondary,
    fontWeight: '500',
  },
  dotSep: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  shelfPrice: {
    fontSize: 12,
    fontWeight: '800',
    color: COLORS.massBlue,
    fontVariant: ['tabular-nums'],
  },
  levelTrack: {
    height: 5,
    backgroundColor: '#E2E8F0',
    borderRadius: 3,
    marginTop: 7,
    overflow: 'hidden',
  },
  levelFill: {
    height: '100%',
    borderRadius: 3,
  },
  opsFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    gap: 8,
  },
  stockCounterBox: {
    minWidth: 74,
  },
  stockCounterCaption: {
    fontSize: 9,
    fontWeight: '800',
    color: COLORS.textMuted,
  },
  stockCounterVal: {
    fontSize: 17,
    fontWeight: '900',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  stockCounterUnit: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  opsBtnGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  opsSmallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 7,
    borderRadius: 9,
    borderWidth: 1,
  },
  opsMermaBtn: {
    backgroundColor: '#FFF5F5',
    borderColor: '#FECACA',
  },
  opsMermaText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.massRed,
  },
  opsRestockBtn: {
    backgroundColor: COLORS.massYellow,
    borderColor: COLORS.massYellowDark,
  },
  opsRestockText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.massBlueDark,
  },
  opsAuditBtn: {
    backgroundColor: COLORS.massBlueLight,
    borderColor: '#BFDBFE',
  },
  opsAuditText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  emptyBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 10,
    gap: 6,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '800',
    color: COLORS.textPrimary,
  },
  emptySub: {
    fontSize: 12,
    color: COLORS.textSecondary,
    textAlign: 'center',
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
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  modalEyebrow: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.massBlue,
    letterSpacing: 0.5,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: COLORS.textPrimary,
    marginTop: 2,
  },
  modalFieldLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  countInput: {
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1.5,
    borderColor: COLORS.massBlue,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 22,
    fontWeight: '900',
    color: COLORS.massBlueDark,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  presetPill: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: COLORS.massBlueLight,
  },
  presetPillText: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.massBlue,
  },
  reasonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: COLORS.surfaceAlt,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  reasonRowActive: {
    backgroundColor: COLORS.massBlueLight,
    borderColor: COLORS.massBlue,
  },
  reasonText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
  },
  reasonTextActive: {
    color: COLORS.massBlueDark,
    fontWeight: '800',
  },
});
