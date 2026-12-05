// src/components/OrderCard.js
import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { ORDER_STATUS, SERVICE_TYPES } from '../models/OrderModel';
import { COLORS, SHADOWS } from '../utils/theme';
import { MassIcon } from './MassIcon';
import { StatusChip, PriorityChip } from './StatusChip';

export const OrderCard = ({ order, onPress }) => {
  const isDelivery = order.tipoServicio === SERVICE_TYPES.DELIVERY;
  const isActiveOrder =
    order.estado === ORDER_STATUS.PENDIENTE || order.estado === ORDER_STATUS.EN_ATENCION;
  const totalUnits = (order.items || []).reduce((acc, it) => acc + (it.qty || 1), 0);
  const itemsPreview = (order.items || []).map(it => `${it.qty}x ${it.nombre}`).join(', ');

  return (
    <TouchableOpacity
      style={[styles.card, SHADOWS.card, isActiveOrder && styles.cardActive]}
      activeOpacity={0.88}
      onPress={() => onPress(order)}>
      {/* Cabecera de la tarjeta */}
      <View style={styles.headerRow}>
        <View style={styles.serviceIdentity}>
          <View style={styles.serviceIconBox}>
            <MassIcon
              name={isDelivery ? 'motorcycle' : 'store'}
              size={18}
              color={COLORS.massBlue}
            />
          </View>
          <View style={{ flex: 1 }}>
            <View style={styles.codeRow}>
              <Text style={styles.orderIdText}>#{order.id}</Text>
              {isDelivery && <PriorityChip priority={order.prioridad} />}
            </View>
            <Text style={styles.metaText}>
              {order.fechaRegistro} • {order.tipoServicio}
            </Text>
          </View>
        </View>
        <StatusChip status={order.estado} serviceType={order.tipoServicio} />
      </View>

      {/* Resumen limpio de tienda, dirección y productos */}
      <View style={styles.detailsBox}>
        <View style={styles.detailRow}>
          <MassIcon name="store" size={14} color={COLORS.massBlue} />
          <Text style={styles.detailBoldText} numberOfLines={1}>
            {order.sedeNombre}
          </Text>
        </View>
        {isDelivery && (
          <View style={styles.detailRow}>
            <MassIcon name="map-pin" size={14} color={COLORS.textSecondary} />
            <Text style={styles.detailText} numberOfLines={1}>
              {order.descripcion}
            </Text>
          </View>
        )}
        {itemsPreview ? (
          <View style={styles.detailRow}>
            <MassIcon name="shopping-bag" size={14} color={COLORS.emerald} />
            <Text style={styles.detailText} numberOfLines={1}>
              {totalUnits} {totalUnits === 1 ? 'producto' : 'productos'}: {itemsPreview}
            </Text>
          </View>
        ) : null}
      </View>

      {/* Pie de tarjeta con total y llamada a la acción */}
      <View style={styles.footerRow}>
        <View>
          <Text style={styles.paymentLabel}>{order.metodoPago}</Text>
          <Text style={styles.totalAmount}>S/ {Number(order.total).toFixed(2)}</Text>
        </View>
        <View style={styles.actionLink}>
          <Text style={styles.actionLinkText}>Ver detalle</Text>
          <MassIcon name="chevron-right" size={15} color={COLORS.massBlue} />
        </View>
      </View>
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.surface,
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  cardActive: {
    borderColor: '#BFDBFE',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  serviceIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flex: 1,
    marginRight: 8,
  },
  serviceIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.massBlueLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  codeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  orderIdText: {
    fontSize: 14,
    fontWeight: '700',
    color: COLORS.textPrimary,
  },
  metaText: {
    fontSize: 12,
    color: COLORS.textSecondary,
    marginTop: 2,
    fontWeight: '400',
  },
  detailsBox: {
    backgroundColor: COLORS.surfaceAlt,
    borderRadius: 12,
    padding: 10,
    gap: 6,
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  detailBoldText: {
    fontSize: 13,
    fontWeight: '600',
    color: COLORS.textPrimary,
    flex: 1,
  },
  detailText: {
    fontSize: 13,
    fontWeight: '400',
    color: COLORS.textSecondary,
    flex: 1,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: COLORS.borderSubtle,
    paddingTop: 10,
  },
  paymentLabel: {
    fontSize: 11,
    color: COLORS.textMuted,
    fontWeight: '500',
  },
  totalAmount: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  actionLink: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.massBlueLight,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
  },
  actionLinkText: {
    fontSize: 12,
    fontWeight: '600',
    color: COLORS.massBlue,
  },
});
