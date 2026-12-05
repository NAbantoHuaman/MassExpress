// src/components/MassIcon.js
import React from 'react';
import Svg, { Path, Circle, Rect, Polyline, Line } from 'react-native-svg';
import { COLORS } from '../utils/theme';

/**
 * Sistema de íconos vectoriales SVG (trazos estilo Feather).
 * Todos los nombres usados en la app deben existir aquí.
 * Nota: react-native-svg en Android Fabric no siempre hereda stroke/fill desde <Svg>,
 * por eso svgProps va en <Svg> y sp va directamente en cada primitiva hija.
 */
export const MassIcon = ({ name, size = 20, color = COLORS.massBlue, strokeWidth = 2, fill = 'none', filled = false }) => {
  const svgProps = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
  };

  const sp = {
    fill,
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  };

  switch (name) {
    case 'store':
      return filled ? (
        <Svg {...svgProps}>
          <Path {...sp} d="M3 8l1.6-4.4A1.5 1.5 0 0 1 6 2.5h12a1.5 1.5 0 0 1 1.4 1.1L21 8H3z" fill={color} />
          <Path {...sp} d="M4 9.5h16v9.5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9.5z" fill={color} />
          <Path {...sp} d="M9.5 21v-5.5a2.5 2.5 0 0 1 5 0V21" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={1.6} />
        </Svg>
      ) : (
        <Svg {...svgProps}>
          <Path {...sp} d="M4 10v9.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V10" />
          <Path {...sp} d="M2.5 7.5L4.3 3.5h15.4l1.8 4" />
          <Path {...sp} d="M2.5 7.5a2.4 2.4 0 0 0 4.75 0 2.4 2.4 0 0 0 4.75 0 2.4 2.4 0 0 0 4.75 0 2.4 2.4 0 0 0 4.75 0" />
          <Path {...sp} d="M9.5 21v-5a2.5 2.5 0 0 1 5 0v5" />
        </Svg>
      );
    case 'home':
      return filled ? (
        <Svg {...svgProps}>
          <Path {...sp} d="M3 10l9-7.5L21 10v9.5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V10z" fill={color} />
          <Path {...sp} d="M9.5 21.5V14a1.5 1.5 0 0 1 1.5-1.5h2a1.5 1.5 0 0 1 1.5 1.5v7.5" fill="#FFFFFF" stroke="#FFFFFF" strokeWidth={1.5} />
        </Svg>
      ) : (
        <Svg {...svgProps}>
          <Path {...sp} d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
          <Polyline {...sp} points="9 22 9 12 15 12 15 22" />
        </Svg>
      );
    case 'motorcycle':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="5.5" cy="17.5" r="2.8" fill={filled ? color : 'none'} />
          <Circle {...sp} cx="18.5" cy="17.5" r="2.8" fill={filled ? color : 'none'} />
          <Rect {...sp} x="2.5" y="7" width="6.5" height="5.5" rx="1.4" fill={filled ? color : 'none'} />
          <Path {...sp} d="M9 12.5h4.2l1.8-4.5h2.2l1.8 6.5" fill="none" />
          <Path {...sp} d="M4.5 14.5h7.8l2-2h3.5" fill="none" />
          <Path {...sp} d="M14 5.5h2.8" fill="none" />
        </Svg>
      );
    case 'map-pin':
      return filled ? (
        <Svg {...svgProps}>
          <Path {...sp} d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" fill={color} />
          <Circle {...sp} cx="12" cy="10" r="3" fill="#FFFFFF" stroke="#FFFFFF" />
        </Svg>
      ) : (
        <Svg {...svgProps}>
          <Path {...sp} d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
          <Circle {...sp} cx="12" cy="10" r="3" />
        </Svg>
      );
    case 'navigation':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="3 11 22 2 13 21 11 13 3 11" />
        </Svg>
      );
    case 'crosshair':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="8" />
          <Circle {...sp} cx="12" cy="12" r="2.5" />
          <Line {...sp} x1="12" y1="1" x2="12" y2="4" />
          <Line {...sp} x1="12" y1="20" x2="12" y2="23" />
          <Line {...sp} x1="1" y1="12" x2="4" y2="12" />
          <Line {...sp} x1="20" y1="12" x2="23" y2="12" />
        </Svg>
      );
    case 'clock':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="10" />
          <Polyline {...sp} points="12 6 12 12 16 14" />
        </Svg>
      );
    case 'check-circle':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
          <Polyline {...sp} points="22 4 12 14.01 9 11.01" />
        </Svg>
      );
    case 'check':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="20 6 9 17 4 12" />
        </Svg>
      );
    case 'x':
      return (
        <Svg {...svgProps}>
          <Line {...sp} x1="18" y1="6" x2="6" y2="18" />
          <Line {...sp} x1="6" y1="6" x2="18" y2="18" />
        </Svg>
      );
    case 'x-circle':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="10" />
          <Line {...sp} x1="15" y1="9" x2="9" y2="15" />
          <Line {...sp} x1="9" y1="9" x2="15" y2="15" />
        </Svg>
      );
    case 'alert-circle':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="10" />
          <Line {...sp} x1="12" y1="8" x2="12" y2="12" />
          <Line {...sp} x1="12" y1="16" x2="12.01" y2="16" />
        </Svg>
      );
    case 'bolt':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
        </Svg>
      );
    case 'search':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="11" cy="11" r="8" />
          <Line {...sp} x1="21" y1="21" x2="16.65" y2="16.65" />
        </Svg>
      );
    case 'shopping-bag':
      return filled ? (
        <Svg {...svgProps}>
          <Path {...sp} d="M4 7h16l-.9 12a2 2 0 0 1-2 1.85H6.9a2 2 0 0 1-2-1.85L4 7z" fill={color} />
          <Path {...sp} d="M8 7V6a4 4 0 0 1 8 0v1" fill="none" />
          <Path {...sp} d="M15 11a3 3 0 0 1-6 0" fill="none" stroke="#FFFFFF" strokeWidth={1.8} />
        </Svg>
      ) : (
        <Svg {...svgProps}>
          <Path {...sp} d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
          <Line {...sp} x1="3" y1="6" x2="21" y2="6" />
          <Path {...sp} d="M16 10a4 4 0 0 1-8 0" />
        </Svg>
      );
    case 'trash':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="3 6 5 6 21 6" />
          <Path {...sp} d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
        </Svg>
      );
    case 'edit':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
          <Path {...sp} d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
        </Svg>
      );
    case 'user':
      return filled ? (
        <Svg {...svgProps}>
          <Path {...sp} d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2z" fill={color} />
          <Circle {...sp} cx="12" cy="7" r="4" fill={color} />
        </Svg>
      ) : (
        <Svg {...svgProps}>
          <Path {...sp} d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
          <Circle {...sp} cx="12" cy="7" r="4" />
        </Svg>
      );
    case 'id-card':
      return (
        <Svg {...svgProps}>
          <Rect {...sp} x="2" y="3" width="20" height="18" rx="2" />
          <Circle {...sp} cx="8" cy="10" r="3" />
          <Line {...sp} x1="14" y1="8" x2="18" y2="8" />
          <Line {...sp} x1="14" y1="12" x2="18" y2="12" />
          <Path {...sp} d="M4 18c0-2.2 1.8-4 4-4s4 1.8 4 4" />
        </Svg>
      );
    case 'phone':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
        </Svg>
      );
    case 'message':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z" />
        </Svg>
      );
    case 'lock':
      return (
        <Svg {...svgProps}>
          <Rect {...sp} x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <Path {...sp} d="M7 11V7a5 5 0 0 1 10 0v4" />
        </Svg>
      );
    case 'eye':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <Circle {...sp} cx="12" cy="12" r="3" />
        </Svg>
      );
    case 'eye-off':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
          <Line {...sp} x1="1" y1="1" x2="23" y2="23" />
        </Svg>
      );
    case 'shield':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </Svg>
      );
    case 'credit-card':
      return (
        <Svg {...svgProps}>
          <Rect {...sp} x="1" y="4" width="22" height="16" rx="2" ry="2" />
          <Line {...sp} x1="1" y1="10" x2="23" y2="10" />
        </Svg>
      );
    case 'wallet':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M20 12V8H6a2 2 0 0 1-2-2c0-1.1.9-2 2-2h12v4" />
          <Path {...sp} d="M4 6v12c0 1.1.9 2 2 2h14v-4" />
          <Path {...sp} d="M18 12a2 2 0 0 0 0 4h4v-4z" />
        </Svg>
      );
    case 'qr-code':
    case 'grid':
      return (
        <Svg {...svgProps}>
          <Rect {...sp} x="3" y="3" width="7" height="7" rx="1.5" />
          <Rect {...sp} x="14" y="3" width="7" height="7" rx="1.5" />
          <Rect {...sp} x="14" y="14" width="7" height="7" rx="1.5" />
          <Rect {...sp} x="3" y="14" width="7" height="7" rx="1.5" />
        </Svg>
      );
    case 'package':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M16.5 9.4l-9-5.19M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <Polyline {...sp} points="3.27 6.96 12 12.01 20.73 6.96" />
          <Line {...sp} x1="12" y1="22.08" x2="12" y2="12" />
        </Svg>
      );
    case 'droplet':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z" />
        </Svg>
      );
    case 'cup':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M18 8h1a4 4 0 0 1 0 8h-1" />
          <Path {...sp} d="M2 8h16v9a4 4 0 0 1-4 4H6a4 4 0 0 1-4-4V8z" />
          <Line {...sp} x1="6" y1="1" x2="6" y2="4" />
          <Line {...sp} x1="10" y1="1" x2="10" y2="4" />
          <Line {...sp} x1="14" y1="1" x2="14" y2="4" />
        </Svg>
      );
    case 'sun':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="5" />
          <Line {...sp} x1="12" y1="1" x2="12" y2="3" />
          <Line {...sp} x1="12" y1="21" x2="12" y2="23" />
          <Line {...sp} x1="4.22" y1="4.22" x2="5.64" y2="5.64" />
          <Line {...sp} x1="18.36" y1="18.36" x2="19.78" y2="19.78" />
          <Line {...sp} x1="1" y1="12" x2="3" y2="12" />
          <Line {...sp} x1="21" y1="12" x2="23" y2="12" />
          <Line {...sp} x1="4.22" y1="19.78" x2="5.64" y2="18.36" />
          <Line {...sp} x1="18.36" y1="5.64" x2="19.78" y2="4.22" />
        </Svg>
      );
    case 'sparkles':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
          <Path {...sp} d="M19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z" />
        </Svg>
      );
    case 'tag':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
          <Line {...sp} x1="7" y1="7" x2="7.01" y2="7" />
        </Svg>
      );
    case 'gift':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="20 12 20 22 4 22 4 12" />
          <Rect {...sp} x="2" y="7" width="20" height="5" />
          <Line {...sp} x1="12" y1="22" x2="12" y2="7" />
          <Path {...sp} d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z" />
          <Path {...sp} d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z" />
        </Svg>
      );
    case 'star':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" />
        </Svg>
      );
    case 'chevron-right':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="9 18 15 12 9 6" />
        </Svg>
      );
    case 'chevron-down':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="6 9 12 15 18 9" />
        </Svg>
      );
    case 'arrow-left':
      return (
        <Svg {...svgProps}>
          <Line {...sp} x1="19" y1="12" x2="5" y2="12" />
          <Polyline {...sp} points="12 19 5 12 12 5" />
        </Svg>
      );
    case 'arrow-up':
      return (
        <Svg {...svgProps}>
          <Line {...sp} x1="12" y1="19" x2="12" y2="5" />
          <Polyline {...sp} points="5 12 12 5 19 12" />
        </Svg>
      );
    case 'plus':
      return (
        <Svg {...svgProps}>
          <Line {...sp} x1="12" y1="5" x2="12" y2="19" />
          <Line {...sp} x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      );
    case 'minus':
      return (
        <Svg {...svgProps}>
          <Line {...sp} x1="5" y1="12" x2="19" y2="12" />
        </Svg>
      );
    case 'log-out':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <Polyline {...sp} points="16 17 21 12 16 7" />
          <Line {...sp} x1="21" y1="12" x2="9" y2="12" />
        </Svg>
      );
    case 'refresh':
      return (
        <Svg {...svgProps}>
          <Polyline {...sp} points="23 4 23 10 17 10" />
          <Polyline {...sp} points="1 20 1 14 7 14" />
          <Path {...sp} d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15" />
        </Svg>
      );
    case 'loader':
      return (
        <Svg {...svgProps}>
          <Line {...sp} x1="12" y1="2" x2="12" y2="6" />
          <Line {...sp} x1="12" y1="18" x2="12" y2="22" />
          <Line {...sp} x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
          <Line {...sp} x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
          <Line {...sp} x1="2" y1="12" x2="6" y2="12" />
          <Line {...sp} x1="18" y1="12" x2="22" y2="12" />
          <Line {...sp} x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
          <Line {...sp} x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
        </Svg>
      );
    case 'radio-on':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="10" fill="none" />
          <Circle {...sp} cx="12" cy="12" r="5" fill={color} />
        </Svg>
      );
    case 'radio-off':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="10" />
        </Svg>
      );
    case 'briefcase':
      return (
        <Svg {...svgProps}>
          <Rect {...sp} x="2" y="7" width="20" height="14" rx="2" ry="2" />
          <Path {...sp} d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16" />
        </Svg>
      );
    case 'clipboard':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2" />
          <Rect {...sp} x="8" y="2" width="8" height="4" rx="1" ry="1" />
          <Line {...sp} x1="9" y1="12" x2="15" y2="12" />
          <Line {...sp} x1="9" y1="16" x2="13" y2="16" />
        </Svg>
      );
    case 'bar-chart':
      return (
        <Svg {...svgProps}>
          <Line {...sp} x1="18" y1="20" x2="18" y2="10" />
          <Line {...sp} x1="12" y1="20" x2="12" y2="4" />
          <Line {...sp} x1="6" y1="20" x2="6" y2="14" />
        </Svg>
      );
    case 'pause-circle':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="10" />
          <Line {...sp} x1="10" y1="15" x2="10" y2="9" />
          <Line {...sp} x1="14" y1="15" x2="14" y2="9" />
        </Svg>
      );
    case 'play-circle':
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="10" />
          <Polyline {...sp} points="10 8 16 12 10 16 10 8" />
        </Svg>
      );
    case 'key':
      return (
        <Svg {...svgProps}>
          <Path {...sp} d="M21 2l-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4" />
        </Svg>
      );
    default:
      return (
        <Svg {...svgProps}>
          <Circle {...sp} cx="12" cy="12" r="9" />
        </Svg>
      );
  }
};
