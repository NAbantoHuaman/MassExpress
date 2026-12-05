// src/screens/HomeCatalogScreen.js
import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  FlatList,
  Modal,
  Image,
  ActivityIndicator,
  Alert,
  StyleSheet,
  Platform,
} from 'react-native';
import * as Location from 'expo-location';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMass } from '../context/MassContext';
import { formatDistanceLabel } from '../utils/validators';
import { COLORS, GRADIENTS, SHADOWS } from '../utils/theme';
import { MassIcon } from '../components/MassIcon';
import { ProductCard } from '../components/ProductCard';
import { GradientView } from '../components/ui';

export const HomeCatalogScreen = ({ onNavigateCheckout }) => {
  const insets = useSafeAreaInsets();
  const {
    state,
    storesByDistance,
    cartSummary,
    selectStore,
    updateUserLocation,
    updateCartQty,
  } = useMass();

  const [rawSearchQuery, setRawSearchQuery] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todos');
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [gpsModalVisible, setGpsModalVisible] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [addressInput, setAddressInput] = useState(
    state.user?.direccionActual || 'Jr. Del Comercio 450, Cajamarca'
  );

  // Debounce para el buscador (evita re-renders pesados en cada pulsación rápida)
  useEffect(() => {
    const handler = setTimeout(() => {
      setSearchQuery(rawSearchQuery);
    }, 180);
    return () => clearTimeout(handler);
  }, [rawSearchQuery]);

  const currentStoreDistance = useMemo(() => {
    const found = storesByDistance.find(s => s.id === state.selectedStore?.id);
    return found ? formatDistanceLabel(found.distanceKm) : '0.35 km';
  }, [storesByDistance, state.selectedStore?.id]);

  const normalizeStr = str =>
    (str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

  const filteredProducts = useMemo(() => {
    const q = normalizeStr(searchQuery.trim());
    return (state.products || []).filter(product => {
      const matchesSearch =
        !q ||
        normalizeStr(product.nombre).includes(q) ||
        normalizeStr(product.marca).includes(q) ||
        normalizeStr(product.sku).includes(q) ||
        normalizeStr(product.categoria).includes(q);

      const matchesCat =
        q.length > 0
          ? selectedCategory === 'Todos' || product.categoria === selectedCategory || matchesSearch
          : selectedCategory === 'Todos' || product.categoria === selectedCategory;

      return matchesCat && matchesSearch;
    });
  }, [state.products, searchQuery, selectedCategory]);

  const handleChooseStore = store => {
    if (addressInput.trim().length >= 4) {
      updateUserLocation({ direccionActual: addressInput.trim() });
    }
    selectStore(store);
    setGpsModalVisible(false);
  };

  // Obtención de GPS real mediante expo-location
  const handleGetCurrentLocation = async () => {
    setLocatingGps(true);
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert(
          'Permiso de ubicación',
          'Activa el permiso de ubicación para encontrar tu Tienda Mass más cercana.'
        );
        setLocatingGps(false);
        return;
      }

      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      if (loc && loc.coords) {
        const coords = {
          lat: loc.coords.latitude,
          lng: loc.coords.longitude,
        };

        let newAddress = 'Ubicación actual';
        try {
          const reverseList = await Location.reverseGeocodeAsync(coords);
          if (reverseList && reverseList.length > 0) {
            const first = reverseList[0];
            const street = first.street || first.name || 'Calle';
            const city = first.city || first.subregion || first.region || '';
            newAddress = `${street}${first.streetNumber ? ` ${first.streetNumber}` : ''}, ${city}`;
          }
        } catch (e) {}

        setAddressInput(newAddress);
        updateUserLocation({
          direccionActual: newAddress,
          coords,
        });

        // La lista storesByDistance se re-ordena automáticamente por cercanía
        Alert.alert('Ubicación actualizada', `Ubicación fijada en: ${newAddress}`);
      }
    } catch (err) {
      Alert.alert(
        'Ubicación no disponible',
        'No pudimos obtener tu ubicación. Escribe tu dirección manualmente.'
      );
    } finally {
      setLocatingGps(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Cabecera compacta de 2 filas */}
      <GradientView colors={GRADIENTS.hero} style={styles.header}>
        <View style={styles.headerTopRow}>
          <TouchableOpacity
            style={styles.locationSelector}
            activeOpacity={0.85}
            onPress={() => {
              setAddressInput(state.user?.direccionActual || '');
              setGpsModalVisible(true);
            }}>
            <View style={styles.pinBadge}>
              <MassIcon name="map-pin" size={16} color={COLORS.massBlueDark} />
            </View>
            <View style={{ flex: 1 }}>
              <View style={styles.labelRow}>
                <Text style={styles.sendToLabel}>Entregar en</Text>
                <MassIcon name="chevron-down" size={12} color={COLORS.massYellow} />
              </View>
              <Text style={styles.addressText} numberOfLines={1}>
                {state.user?.direccionActual || 'Jr. Del Comercio 450, Cajamarca'}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.storePillBtn}
            activeOpacity={0.85}
            onPress={() => {
              setAddressInput(state.user?.direccionActual || '');
              setGpsModalVisible(true);
            }}>
            <MassIcon name="store" size={13} color={COLORS.massYellow} />
            <Text style={styles.storePillText} numberOfLines={1}>
              {(state.selectedStore?.nombre || 'Tienda Mass').replace(/^Mass\s+/i, '')}
            </Text>
            <MassIcon name="chevron-down" size={12} color="#CBD5E1" />
          </TouchableOpacity>
        </View>

        {/* Buscador de Productos en Sede */}
        <View style={styles.searchBox}>
          <MassIcon name="search" size={16} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={rawSearchQuery}
            onChangeText={setRawSearchQuery}
            placeholder="Buscar arroz, aceite, leche, gaseosa..."
            placeholderTextColor={COLORS.textMuted}
          />
          {rawSearchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setRawSearchQuery('');
                setSearchQuery('');
              }}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
              <MassIcon name="x" size={16} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </GradientView>

      {/* Catálogo Virtualizado con FlatList */}
      <FlatList
        data={filteredProducts}
        keyExtractor={item => item.id}
        numColumns={2}
        columnWrapperStyle={filteredProducts.length > 0 ? styles.columnWrapper : undefined}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        ListHeaderComponent={
          <View>
            {state.selectedStore?.pausada && (
              <View style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                backgroundColor: '#FFFBEB',
                borderWidth: 1,
                borderColor: '#F59E0B',
                borderRadius: 12,
                padding: 12,
                marginBottom: 12,
              }}>
                <MassIcon name="pause-circle" size={20} color="#B45309" />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E' }}>
                    Sede en pausa temporal
                  </Text>
                  <Text style={{ fontSize: 11, color: '#B45309', marginTop: 1 }}>
                    {state.selectedStore.motivoPausa || 'Descarga de mercadería en curso'}. Puedes cambiar de Tienda Mass arriba.
                  </Text>
                </View>
              </View>
            )}

            {/* Banner Promocional Tiendas Mass */}
            <GradientView
              colors={GRADIENTS.yellow}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={[styles.promoBanner, SHADOWS.card]}>
              <View style={{ flex: 1 }}>
                <Text style={styles.promoTitle}>Ahorra todos los días</Text>
                <Text style={styles.promoSubtitle}>
                  {state.selectedStore?.nombre || 'Tienda Mass'} •{' '}
                  {state.selectedStore?.tiempoEstimado || '15 - 20 min'}
                </Text>
              </View>
              <View style={styles.promoIconCircle}>
                <MassIcon name="shopping-bag" size={24} color={COLORS.massBlueDark} strokeWidth={2.1} />
              </View>
            </GradientView>

            {/* Filtros de Categoría con Iconografía */}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.categoriesRow}>
              {(state.categories || []).map(cat => {
                const active = selectedCategory === cat.id;
                return (
                  <TouchableOpacity
                    key={cat.id}
                    style={[styles.categoryChip, active && styles.categoryChipActive]}
                    onPress={() => setSelectedCategory(cat.id)}>
                    <MassIcon
                      name={cat.icon}
                      size={14}
                      color={active ? '#FFFFFF' : COLORS.massBlue}
                      strokeWidth={2.1}
                    />
                    <Text style={[styles.categoryText, active && styles.categoryTextActive]}>
                      {cat.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            {/* Encabezado de Grilla */}
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Productos</Text>
              <Text style={styles.sectionCount}>{filteredProducts.length} productos</Text>
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptySearchBox}>
            <MassIcon name="search" size={34} color={COLORS.textMuted} />
            <Text style={styles.emptySearchTitle}>No encontramos productos para "{searchQuery}"</Text>
            <Text style={styles.emptySearchSub}>
              Intenta con otro término o explora todas las categorías de Tiendas Mass.
            </Text>
            <TouchableOpacity
              style={styles.resetSearchBtn}
              onPress={() => {
                setRawSearchQuery('');
                setSearchQuery('');
                setSelectedCategory('Todos');
              }}>
              <Text style={styles.resetSearchBtnText}>Ver todo el catálogo</Text>
            </TouchableOpacity>
          </View>
        }
        renderItem={({ item }) => (
          <ProductCard
            product={item}
            quantity={state.cart[item.id] || 0}
            onUpdateQty={updateCartQty}
            onPressProduct={setSelectedProduct}
          />
        )}
      />

      {/* Barra Flotante de Carrito */}
      {cartSummary.totalCount > 0 && (
        <View style={[styles.floatingCartWrapper, SHADOWS.floating]}>
          <TouchableOpacity
            style={styles.floatingCartBtn}
            activeOpacity={0.92}
            onPress={onNavigateCheckout}>
            <View style={styles.cartLeft}>
              <View style={styles.cartCountBox}>
                <Text style={styles.cartCountText}>{cartSummary.totalCount}</Text>
              </View>
              <View>
                <Text style={styles.cartTitleText}>Ver mi bolsa</Text>
                <Text style={styles.cartSubText}>
                  {cartSummary.totalSavings > 0
                    ? `Ahorras S/ ${cartSummary.totalSavings.toFixed(2)}`
                    : 'Delivery o recojo en tienda'}
                </Text>
              </View>
            </View>
            <View style={styles.cartRight}>
              <Text style={styles.cartTotalText}>S/ {cartSummary.subtotal.toFixed(2)}</Text>
              <MassIcon name="chevron-right" size={16} color="#FFFFFF" />
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Modal de Detalle de Producto */}
      <Modal
        visible={!!selectedProduct}
        transparent
        animationType="slide"
        onRequestClose={() => setSelectedProduct(null)}>
        <View style={styles.modalBackdrop}>
          {selectedProduct && (() => {
            const liveProd =
              (state.products || []).find(p => p.id === selectedProduct.id) || selectedProduct;
            const qty = state.cart[liveProd.id] || 0;
            const stockDisp = Math.max(0, Number(liveProd.stock ?? 0));
            const discountPct = Math.round(
              ((liveProd.precioRegular - liveProd.precio) / liveProd.precioRegular) * 100
            );
            const savings = Math.max(0, liveProd.precioRegular - liveProd.precio);

            return (
              <View
                style={[
                  styles.productDetailSheet,
                  { paddingBottom: Math.max(insets.bottom, 16) + 16 },
                ]}>
                <View style={styles.sheetHandle} />
                <TouchableOpacity
                  style={styles.detailCloseBtn}
                  onPress={() => setSelectedProduct(null)}>
                  <MassIcon name="x" size={18} color={COLORS.textSecondary} />
                </TouchableOpacity>

                <View style={styles.detailImageBox}>
                  <Image
                    source={{ uri: liveProd.imagen }}
                    style={styles.detailImage}
                    resizeMode="contain"
                  />
                  {discountPct > 0 && (
                    <View style={styles.detailDiscountBadge}>
                      <Text style={styles.detailDiscountText}>-{discountPct}%</Text>
                    </View>
                  )}
                </View>

                <Text style={styles.detailBrand}>{liveProd.marca}</Text>
                <Text style={styles.detailName}>{liveProd.nombre}</Text>
                <Text style={styles.detailUnit}>
                  {liveProd.unidad} •{' '}
                  {stockDisp > 0 ? `Disponible en sala: ${stockDisp} und.` : 'Agotado en sala'}
                </Text>

                <View style={styles.detailPriceRow}>
                  <Text style={styles.detailPrice}>S/ {liveProd.precio.toFixed(2)}</Text>
                  {discountPct > 0 && (
                    <>
                      <Text style={styles.detailOldPrice}>
                        S/ {liveProd.precioRegular.toFixed(2)}
                      </Text>
                      <View style={styles.detailSavingsTag}>
                        <Text style={styles.detailSavingsText}>
                          Ahorras S/ {savings.toFixed(2)}
                        </Text>
                      </View>
                    </>
                  )}
                </View>

                <View style={styles.detailActionRow}>
                  {stockDisp <= 0 && qty === 0 ? (
                    <View style={[styles.detailAddBtn, { backgroundColor: '#E2E8F0' }]}>
                      <MassIcon name="x-circle" size={16} color={COLORS.textMuted} />
                      <Text style={[styles.detailAddBtnText, { color: COLORS.textMuted }]}>
                        Sin stock disponible en esta sede
                      </Text>
                    </View>
                  ) : qty === 0 ? (
                    <TouchableOpacity
                      style={styles.detailAddBtn}
                      activeOpacity={0.9}
                      onPress={() => updateCartQty(liveProd.id, 1)}>
                      <MassIcon name="plus" size={16} color={COLORS.massBlueDark} strokeWidth={2.4} />
                      <Text style={styles.detailAddBtnText}>
                        Agregar a mi bolsa • S/ {liveProd.precio.toFixed(2)}
                      </Text>
                    </TouchableOpacity>
                  ) : (
                    <View style={styles.detailInCartRow}>
                      <View style={styles.detailStepper}>
                        <TouchableOpacity
                          style={styles.detailStepBtn}
                          onPress={() => updateCartQty(liveProd.id, -1)}>
                          <MassIcon name="minus" size={16} color="#FFFFFF" strokeWidth={2.5} />
                        </TouchableOpacity>
                        <Text style={styles.detailStepQty}>{qty}</Text>
                        <TouchableOpacity
                          disabled={qty >= stockDisp}
                          style={[
                            styles.detailStepBtn,
                            styles.detailStepBtnPlus,
                            qty >= stockDisp && { opacity: 0.45 },
                          ]}
                          onPress={() => updateCartQty(liveProd.id, 1)}>
                          <MassIcon name="plus" size={16} color={COLORS.massBlueDark} strokeWidth={2.5} />
                        </TouchableOpacity>
                      </View>
                      <TouchableOpacity
                        style={styles.detailDoneBtn}
                        onPress={() => setSelectedProduct(null)}>
                        <Text style={styles.detailDoneBtnText}>
                          Listo • S/ {(qty * liveProd.precio).toFixed(2)}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              </View>
            );
          })()}
        </View>
      </Modal>

      {/* Modal GPS: Selección de Sede Mass */}
      <Modal
        visible={gpsModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setGpsModalVisible(false)}>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalSheet, { paddingBottom: Math.max(insets.bottom, 16) + 12 }]}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Tiendas Mass cercanas</Text>
                <Text style={styles.modalSubtitle}>
                  Elige la tienda más cercana a tu dirección
                </Text>
              </View>
              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setGpsModalVisible(false)}>
                <Text style={styles.closeBtnText}>Cerrar</Text>
              </TouchableOpacity>
            </View>

            <Text style={styles.inputLabel}>Tu dirección</Text>
            <View style={styles.modalInputBox}>
              <MassIcon name="map-pin" size={16} color={COLORS.massBlue} />
              <TextInput
                style={styles.modalInput}
                value={addressInput}
                onChangeText={setAddressInput}
                placeholder="Ingresa tu calle, jirón o avenida y número"
              />
            </View>

            <TouchableOpacity
              style={styles.gpsAutoBtn}
              activeOpacity={0.85}
              disabled={locatingGps}
              onPress={handleGetCurrentLocation}>
              {locatingGps ? (
                <ActivityIndicator size="small" color={COLORS.massBlue} />
              ) : (
                <MassIcon name="crosshair" size={16} color={COLORS.massBlue} />
              )}
              <Text style={styles.gpsAutoBtnText}>
                {locatingGps ? 'Buscando ubicación...' : 'Usar mi ubicación actual'}
              </Text>
            </TouchableOpacity>

            <Text style={styles.inputLabel}>Elige tu tienda Mass</Text>
            <ScrollView style={{ maxHeight: 310 }}>
              {storesByDistance.map((store, idx) => {
                const isSelected = store.id === state.selectedStore?.id;
                return (
                  <TouchableOpacity
                    key={store.id}
                    style={[styles.storeOptionCard, isSelected && styles.storeOptionActive]}
                    onPress={() => handleChooseStore(store)}>
                    <View
                      style={[
                        styles.storeOptionIcon,
                        isSelected && styles.storeOptionIconActive,
                      ]}>
                      <MassIcon
                        name="store"
                        size={18}
                        color={isSelected ? COLORS.massYellow : COLORS.massBlue}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={styles.storeOptionTitleRow}>
                        <Text style={styles.storeOptionName} numberOfLines={1}>
                          {store.nombre}
                        </Text>
                        {store.pausada ? (
                          <View style={[styles.nearestBadge, { backgroundColor: '#FEF3C7' }]}>
                            <Text style={[styles.nearestBadgeText, { color: '#92400E' }]}>
                              En pausa
                            </Text>
                          </View>
                        ) : idx === 0 ? (
                          <View style={styles.nearestBadge}>
                            <Text style={styles.nearestBadgeText}>Más cercana</Text>
                          </View>
                        ) : null}
                      </View>
                      <Text style={styles.storeOptionAddress}>{store.direccion}</Text>
                      <Text style={styles.storeOptionMeta}>
                        {formatDistanceLabel(store.distanceKm)} • {store.tiempoEstimado}
                      </Text>
                    </View>
                    <MassIcon
                      name={isSelected ? 'check-circle' : 'radio-off'}
                      size={18}
                      color={isSelected ? COLORS.massBlue : COLORS.textMuted}
                    />
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  header: {
    backgroundColor: COLORS.massBlue,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 14,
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
  locationSelector: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
  },
  pinBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.massYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sendToLabel: {
    fontSize: 11,
    fontWeight: '500',
    color: '#CBD5E1',
  },
  addressText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  storePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.14)',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    gap: 5,
    maxWidth: 138,
  },
  storePillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
    flexShrink: 1,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 44,
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: COLORS.textPrimary,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 104,
  },
  promoBanner: {
    backgroundColor: COLORS.massYellow,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  promoTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.massBlueDark,
    lineHeight: 21,
  },
  promoSubtitle: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.massBlueDark,
    marginTop: 2,
  },
  promoIconCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: 'rgba(0, 34, 112, 0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
  },
  categoriesRow: {
    gap: 8,
    paddingBottom: 14,
  },
  categoryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: COLORS.surface,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  categoryChipActive: {
    backgroundColor: COLORS.massBlue,
    borderColor: COLORS.massBlue,
  },
  categoryText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  categoryTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  sectionCount: {
    fontSize: 12,
    fontWeight: '500',
    color: COLORS.textSecondary,
  },
  columnWrapper: {
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  gpsAutoBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: COLORS.massBlueLight,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    paddingVertical: 11,
    borderRadius: 12,
    marginBottom: 12,
  },
  gpsAutoBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.massBlue,
  },
  emptySearchBox: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 28,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    marginTop: 8,
  },
  emptySearchTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    marginTop: 10,
    textAlign: 'center',
  },
  emptySearchSub: {
    fontSize: 13,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
  resetSearchBtn: {
    marginTop: 12,
    backgroundColor: COLORS.massBlue,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  resetSearchBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  floatingCartWrapper: {
    position: 'absolute',
    bottom: 14,
    left: 16,
    right: 16,
  },
  floatingCartBtn: {
    backgroundColor: COLORS.massBlue,
    borderRadius: 16,
    paddingHorizontal: 16,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  cartLeft: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cartCountBox: {
    width: 30,
    height: 30,
    borderRadius: 9,
    backgroundColor: COLORS.massYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cartCountText: { fontSize: 13, fontWeight: '700', color: COLORS.massBlueDark },
  cartTitleText: { fontSize: 14, fontWeight: '700', color: '#FFFFFF' },
  cartSubText: { fontSize: 11, color: '#CBD5E1', fontWeight: '400' },
  cartRight: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  cartTotalText: { fontSize: 15, fontWeight: '700', color: COLORS.massYellow, fontVariant: ['tabular-nums'] },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'flex-end',
  },
  productDetailSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
    paddingBottom: 28,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 12,
  },
  detailCloseBtn: {
    position: 'absolute',
    top: 16,
    right: 16,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.surfaceAlt,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  detailImageBox: {
    height: 210,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
    position: 'relative',
  },
  detailImage: {
    width: '85%',
    height: '85%',
  },
  detailDiscountBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    backgroundColor: COLORS.massRed,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  detailDiscountText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  detailBrand: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textTransform: 'uppercase',
  },
  detailName: {
    fontSize: 18,
    fontWeight: '700',
    color: COLORS.textPrimary,
    lineHeight: 24,
    marginTop: 3,
  },
  detailUnit: {
    fontSize: 13,
    fontWeight: '400',
    color: COLORS.textSecondary,
    marginTop: 4,
  },
  detailPriceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 12,
    marginBottom: 18,
  },
  detailPrice: {
    fontSize: 22,
    fontWeight: '700',
    color: COLORS.massBlue,
    fontVariant: ['tabular-nums'],
  },
  detailOldPrice: {
    fontSize: 14,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  detailSavingsTag: {
    backgroundColor: COLORS.emeraldLight,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  detailSavingsText: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.emerald,
  },
  detailActionRow: {
    marginTop: 4,
  },
  detailAddBtn: {
    backgroundColor: COLORS.massYellow,
    height: 50,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  detailAddBtnText: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.massBlueDark,
  },
  detailInCartRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  detailStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.massBlue,
    borderRadius: 14,
    padding: 5,
    gap: 12,
  },
  detailStepBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailStepBtnPlus: {
    backgroundColor: COLORS.massYellow,
  },
  detailStepQty: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
    minWidth: 20,
    textAlign: 'center',
  },
  detailDoneBtn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    backgroundColor: COLORS.massYellow,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailDoneBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.massBlueDark,
  },
  modalSheet: {
    backgroundColor: COLORS.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: COLORS.textPrimary },
  modalSubtitle: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  closeBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 10,
  },
  closeBtnText: { fontSize: 12, fontWeight: '600', color: COLORS.textSecondary },
  inputLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
    marginTop: 6,
  },
  modalInputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 46,
    gap: 8,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  modalInput: { flex: 1, fontSize: 14, fontWeight: '500', color: COLORS.textPrimary },
  storeOptionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    marginBottom: 8,
    gap: 12,
  },
  storeOptionActive: {
    borderColor: COLORS.massBlue,
    backgroundColor: COLORS.massBlueLight,
  },
  storeOptionIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: COLORS.massBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storeOptionIconActive: {
    backgroundColor: COLORS.massBlue,
  },
  storeOptionTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  storeOptionName: { fontSize: 14, fontWeight: '700', color: COLORS.textPrimary },
  nearestBadge: {
    backgroundColor: COLORS.emeraldLight,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  nearestBadgeText: { fontSize: 10, fontWeight: '600', color: COLORS.emerald },
  storeOptionAddress: { fontSize: 12, color: COLORS.textSecondary, marginTop: 2 },
  storeOptionMeta: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.massBlue,
    marginTop: 4,
  },
});
