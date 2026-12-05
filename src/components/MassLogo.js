// src/components/MassLogo.js
import React from 'react';
import Svg, { Defs, LinearGradient, Stop, Rect, Text as SvgText } from 'react-native-svg';

export const MassLogo = ({ size = 'lg' }) => {
  const width = size === 'sm' ? 92 : 156;
  const height = size === 'sm' ? 40 : 68;

  return (
    <Svg width={width} height={height} viewBox="0 0 156 68">
      <Defs>
        <LinearGradient id="massBadgeGrad" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFE135" />
          <Stop offset="1" stopColor="#FFD100" />
        </LinearGradient>
      </Defs>
      <Rect
        x="2"
        y="2"
        width="152"
        height="64"
        rx="16"
        fill="url(#massBadgeGrad)"
        stroke="#FFFFFF"
        strokeWidth="2.5"
      />
      <Rect
        x="6"
        y="5"
        width="144"
        height="18"
        rx="11"
        fill="#FFFFFF"
        opacity="0.18"
      />
      <SvgText
        x="78"
        y="20"
        fill="#0033A0"
        fontSize="9.5"
        fontWeight="700"
        letterSpacing="2.4"
        textAnchor="middle">
        TIENDAS
      </SvgText>
      <SvgText
        x="78"
        y="52"
        fill="#0033A0"
        fontSize="36"
        fontWeight="800"
        letterSpacing="-1.2"
        textAnchor="middle">
        Mass
      </SvgText>
    </Svg>
  );
};
