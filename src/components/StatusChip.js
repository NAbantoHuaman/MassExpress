// src/components/StatusChip.js
import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { ORDER_STATUS, PRIORITY_LEVELS, SERVICE_TYPES } from '../models/OrderModel';
import { COLORS } from '../utils/theme';
import { MassIcon } from './MassIcon';

export const StatusChip = ({ status, serviceType }) => {
  const isPickup = serviceType === SERVICE_TYPES.PICKUP;

  const getConfig = () => {
    switch (status) {
      case ORDER_STATUS.PENDIENTE:
        return {
          label: 'En sala',
          bg: COLORS.amberLight,
          color: COLORS.amber,
          icon: 'clock',
        };
      case ORDER_STATUS.EN_ATENCION:
        return {
          label: isPickup ? 'Listo en tienda' : 'En ruta',
          bg: COLORS.massBlueLight,
          color: COLORS.massBlue,
          icon: isPickup ? 'store' : 'motorcycle',
        };
      case ORDER_STATUS.FINALIZADO:
        return {
          label: 'Entregado',
          bg: COLORS.emeraldLight,
          color: COLORS.emerald,
          icon: 'check-circle',
        };
      case ORDER_STATUS.CANCELADO:
        return {
          label: 'Cancelado',
          bg: COLORS.massRedLight,
          color: COLORS.massRed,
          icon: 'x-circle',
        };
      default:
        return {
          label: status,
          bg: '#F1F5F9',
          color: COLORS.textSecondary,
          icon: 'package',
        };
    }
  };

  const config = getConfig();

  return (
    <View style={[styles.chip, { backgroundColor: config.bg }]}>
      <MassIcon name={config.icon} size={13} color={config.color} strokeWidth={2.2} />
      <Text style={[styles.label, { color: config.color }]}>{config.label}</Text>
    </View>
  );
};

export const PriorityChip = ({ priority }) => {
  const isHigh = priority === PRIORITY_LEVELS.ALTA;
  return (
    <View
      style={[
        styles.priorityChip,
        { backgroundColor: isHigh ? COLORS.massRedLight : '#F1F5F9' },
      ]}>
      <MassIcon
        name={isHigh ? 'bolt' : 'clock'}
        size={11}
        color={isHigh ? COLORS.massRed : COLORS.textSecondary}
        strokeWidth={2.2}
      />
      <Text
        style={[
          styles.priorityText,
          { color: isHigh ? COLORS.massRed : COLORS.textSecondary },
        ]}>
        {isHigh ? 'Rápido' : 'Estándar'}
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: 999,
    gap: 5,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0,
    paddingRight: 1,
  },
  priorityChip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    gap: 4,
  },
  priorityText: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0,
    paddingRight: 1,
  },
});
