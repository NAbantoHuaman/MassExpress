// src/utils/theme.js

export const COLORS = {
  massBlue: '#0033A0',       // Azul corporativo Tiendas Mass
  massBlueDark: '#002270',   // Azul profundo para contrastes
  massBlueMid: '#1A4FD1',
  massBlueLight: '#EFF4FF',  // Fondo suave para elementos seleccionados
  massYellow: '#FFD100',     // Amarillo identidad Tiendas Mass
  massYellowDark: '#E5BB00',
  massYellowLight: '#FFF9DB',
  massRed: '#D90429',        // Rojo corporativo para descuentos y alertas
  massRedLight: '#FEE2E2',
  yapePurple: '#742384',
  plinCyan: '#00B4D8',
  emerald: '#059669',
  emeraldLight: '#D1FAE5',
  amber: '#D97706',
  amberLight: '#FEF3C7',
  background: '#F6F7FB',
  surface: '#FFFFFF',
  surfaceAlt: '#F8FAFC',
  border: '#E8ECF4',
  borderSubtle: '#F1F5F9',
  textPrimary: '#0F172A',
  textSecondary: '#475569',
  textMuted: '#94A3B8',
};

export const GRADIENTS = {
  hero: ['#002B8A', '#0033A0'],
  yellow: ['#FFD61A', '#FFD100'],
  success: ['#34D399', '#059669'],
  promoBlue: ['#0033A0', '#1A4FD1'],
  promoRed: ['#B00020', '#D90429'],
  promoGreen: ['#047857', '#10B981'],
  dark: ['#0F172A', '#1E293B'],
};

export const TYPOGRAPHY = {
  hero: { fontSize: 22, fontWeight: '700', letterSpacing: -0.4, lineHeight: 28 },
  h1: { fontSize: 18, fontWeight: '700', letterSpacing: -0.3, lineHeight: 24 },
  h2: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2, lineHeight: 22 },
  h3: { fontSize: 14, fontWeight: '600', lineHeight: 20 },
  body: { fontSize: 14, fontWeight: '400', lineHeight: 20 },
  bodyMedium: { fontSize: 14, fontWeight: '500', lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: '500', lineHeight: 16 },
  label: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  price: { fontSize: 16, fontWeight: '700', fontVariant: ['tabular-nums'] },
  priceLg: { fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'] },
};

export const RADIUS = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
};

export const SHADOWS = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 10,
    elevation: 2,
  },
  floating: {
    shadowColor: '#002270',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 8,
  },
  yellowGlow: {
    shadowColor: '#E5BB00',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.22,
    shadowRadius: 8,
    elevation: 3,
  },
};
