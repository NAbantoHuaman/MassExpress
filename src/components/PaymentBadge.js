// src/components/PaymentBadge.js
import React from 'react';
import { View, StyleSheet } from 'react-native';
import Svg, { Path, Circle } from 'react-native-svg';
import { COLORS } from '../utils/theme';
import { MassIcon } from './MassIcon';

export const PaymentBadge = ({ type = 'yape', method, size = 36 }) => {
  const normalized = String(method || type || 'yape').toLowerCase();
  const radius = Math.round(size * 0.28);

  if (normalized.includes('yape')) {
    return (
      <View style={[styles.badge, { width: size, height: size, borderRadius: radius, backgroundColor: COLORS.yapePurple }]}>
        <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
          <Path
            d="M5 5l7 8.5V20M19 5l-5.2 6.3"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Circle cx="18.5" cy="17.5" r="2.8" fill="#00D4AA" />
        </Svg>
      </View>
    );
  }

  if (normalized.includes('plin')) {
    return (
      <View style={[styles.badge, { width: size, height: size, borderRadius: radius, backgroundColor: COLORS.plinCyan }]}>
        <Svg width={size * 0.62} height={size * 0.62} viewBox="0 0 24 24" fill="none">
          <Path
            d="M7 19V5h5.5a4.5 4.5 0 0 1 0 9H7"
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Path
            d="M17.5 16.5l1.2 2.3 2.3 1.2-2.3 1.2-1.2 2.3-1.2-2.3-2.3-1.2 2.3-1.2z"
            fill="#FFFFFF"
          />
        </Svg>
      </View>
    );
  }

  return (
    <View style={[styles.badge, { width: size, height: size, borderRadius: radius, backgroundColor: '#0F172A' }]}>
      <MassIcon name="credit-card" size={Math.round(size * 0.52)} color="#FFD100" strokeWidth={2.2} />
    </View>
  );
};

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
