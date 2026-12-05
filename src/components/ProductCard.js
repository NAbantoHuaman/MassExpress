import React, { useState, useEffect } from 'react';
import { View, Text, TouchableOpacity, Image, StyleSheet } from 'react-native';
import { COLORS, SHADOWS } from '../utils/theme';
import { MassIcon } from './MassIcon';

export const ProductCard = ({ product, quantity = 0, onUpdateQty, onPressProduct }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [product.imagen]);

  const discountPct = Math.round(
    ((product.precioRegular - product.precio) / product.precioRegular) * 100
  );

  const inCart = quantity > 0;
  const stockCount = Number(product.stock ?? 0);
  const isOutOfStock = stockCount <= 0;
  const isLowStock = stockCount > 0 && stockCount <= 20;

  return (
    <View style={[styles.card, SHADOWS.card, inCart && styles.cardActive, isOutOfStock && styles.cardExhausted]}>
      <TouchableOpacity
        activeOpacity={0.85}
        onPress={() => onPressProduct && onPressProduct(product)}>
        <View style={styles.topRow}>
          {isOutOfStock ? (
            <View style={styles.outOfStockBadge}>
              <Text style={styles.outOfStockText}>AGOTADO</Text>
            </View>
          ) : discountPct > 0 ? (
            <View style={styles.discountBadge}>
              <Text style={styles.discountText}>-{discountPct}%</Text>
            </View>
          ) : (
            <View />
          )}
          {inCart ? (
            <View style={styles.inCartBadge}>
              <MassIcon name="check" size={10} color={COLORS.massBlueDark} strokeWidth={2.6} />
              <Text style={styles.inCartText}>En bolsa ({quantity})</Text>
            </View>
          ) : isLowStock ? (
            <View style={styles.lowStockBadge}>
              <Text style={styles.lowStockText}>Quedan {stockCount}</Text>
            </View>
          ) : null}
        </View>

        <View style={styles.imageContainer}>
          {product.imagen && !imgError ? (
            <Image
              source={{ uri: product.imagen }}
              style={styles.productImage}
              resizeMode="contain"
              onError={() => setImgError(true)}
            />
          ) : (
            <View style={styles.placeholderContainer}>
              <MassIcon name="package" size={28} color={COLORS.massBlue} strokeWidth={1.8} />
            </View>
          )}
        </View>

        <View style={styles.infoSection}>
          <Text style={styles.brandText}>{product.marca.toUpperCase()}</Text>
          <Text style={styles.titleText} numberOfLines={2}>
            {product.nombre}
          </Text>
          <Text style={styles.unitText}>{product.unidad}</Text>

          <View style={styles.priceRow}>
            <Text style={styles.priceCurrent}>S/ {product.precio.toFixed(2)}</Text>
            {discountPct > 0 && (
              <Text style={styles.priceOld}>S/ {product.precioRegular.toFixed(2)}</Text>
            )}
          </View>
        </View>
      </TouchableOpacity>

      {isOutOfStock && quantity === 0 ? (
        <View style={[styles.addButton, styles.addButtonDisabled]}>
          <MassIcon name="x-circle" size={13} color={COLORS.textMuted} strokeWidth={2.2} />
          <Text style={styles.addButtonDisabledText}>Sin stock en tienda</Text>
        </View>
      ) : quantity === 0 ? (
        <TouchableOpacity
          style={styles.addButton}
          activeOpacity={0.85}
          onPress={() => onUpdateQty(product.id, 1)}>
          <MassIcon name="plus" size={14} color={COLORS.massBlueDark} strokeWidth={2.4} />
          <Text style={styles.addButtonText}>Agregar</Text>
        </TouchableOpacity>
      ) : (
        <View style={styles.stepperContainer}>
          <TouchableOpacity
            style={styles.stepBtn}
            onPress={() => onUpdateQty(product.id, -1)}>
            <MassIcon name="minus" size={14} color="#FFFFFF" strokeWidth={2.5} />
          </TouchableOpacity>
          <Text style={styles.stepQtyText}>{quantity}</Text>
          <TouchableOpacity
            disabled={quantity >= stockCount}
            style={[
              styles.stepBtn,
              styles.stepBtnPlus,
              quantity >= stockCount && { opacity: 0.45 },
            ]}
            onPress={() => onUpdateQty(product.id, 1)}>
            <MassIcon name="plus" size={14} color={COLORS.massBlueDark} strokeWidth={2.5} />
          </TouchableOpacity>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    width: '48.5%',
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#EEF2F7',
    justifyContent: 'space-between',
  },
  cardActive: {
    borderColor: COLORS.massBlue,
    borderWidth: 1.5,
    backgroundColor: '#F8FAFF',
  },
  cardExhausted: {
    opacity: 0.72,
    backgroundColor: '#F8FAFC',
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 20,
  },
  outOfStockBadge: {
    backgroundColor: '#475569',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  outOfStockText: {
    color: '#FFFFFF',
    fontSize: 9,
    fontWeight: '800',
  },
  lowStockBadge: {
    backgroundColor: '#FEF3C7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  lowStockText: {
    color: '#92400E',
    fontSize: 9,
    fontWeight: '700',
  },
  discountBadge: {
    backgroundColor: COLORS.massRed,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  discountText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '700',
  },
  inCartBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: COLORS.massYellow,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  inCartText: {
    color: COLORS.massBlueDark,
    fontSize: 9,
    fontWeight: '700',
  },
  imageContainer: {
    height: 122,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    marginVertical: 8,
    padding: 4,
    position: 'relative',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  placeholderContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoSection: {
    marginBottom: 10,
  },
  brandText: {
    fontSize: 10,
    fontWeight: '600',
    color: COLORS.textSecondary,
    letterSpacing: 0.3,
  },
  titleText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    lineHeight: 17,
    height: 34,
    marginTop: 2,
  },
  unitText: {
    fontSize: 11,
    fontWeight: '400',
    color: COLORS.textSecondary,
    marginTop: 2,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 6,
  },
  priceCurrent: {
    fontSize: 16,
    fontWeight: '700',
    color: COLORS.massBlue,
    fontVariant: ['tabular-nums'],
  },
  priceOld: {
    fontSize: 11,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
    fontVariant: ['tabular-nums'],
  },
  addButton: {
    backgroundColor: COLORS.massYellow,
    height: 36,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  addButtonText: {
    color: COLORS.massBlueDark,
    fontSize: 13,
    fontWeight: '700',
  },
  addButtonDisabled: {
    backgroundColor: '#E2E8F0',
  },
  addButtonDisabledText: {
    color: COLORS.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: COLORS.massBlue,
    borderRadius: 10,
    padding: 4,
  },
  stepBtn: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnPlus: {
    backgroundColor: COLORS.massYellow,
  },
  stepQtyText: {
    color: COLORS.massYellow,
    fontSize: 13,
    fontWeight: '900',
  },
});
