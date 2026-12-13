import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import type { ThemePalette } from '../constants/theme';
import type { CategorySlice } from '../utils/analytics';
import { formatCompactINR } from '../utils/currency';

interface DonutChartProps {
  slices: CategorySlice[];
  totalPaise: number;
  centerLabel: string;
  palette: ThemePalette;
  size?: number;
  strokeWidth?: number;
}

export function DonutChart({
  slices,
  totalPaise,
  centerLabel,
  palette,
  size = 176,
  strokeWidth = 24,
}: DonutChartProps) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  let cumulativeFraction = 0;

  return (
    <View style={[styles.wrapper, { width: size, height: size }]}>
      <Svg width={size} height={size}>
        <G transform={`rotate(-90 ${center} ${center})`}>
          <Circle
            cx={center}
            cy={center}
            r={radius}
            stroke={palette.surfaceAlt}
            strokeWidth={strokeWidth}
            fill="transparent"
          />
          {totalPaise > 0 &&
            slices.map((slice) => {
              const fraction = slice.totalPaise / totalPaise;
              const segmentLength = Math.max(0, fraction * circumference);
              const dashOffset = -cumulativeFraction * circumference;
              cumulativeFraction += fraction;
              if (segmentLength <= 0.5) return null;
              return (
                <Circle
                  key={slice.category.id}
                  cx={center}
                  cy={center}
                  r={radius}
                  stroke={slice.category.color}
                  strokeWidth={strokeWidth}
                  strokeDasharray={`${segmentLength} ${circumference}`}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="butt"
                  fill="transparent"
                />
              );
            })}
        </G>
      </Svg>
      <View style={styles.centerOverlay} pointerEvents="none">
        <Text style={[styles.centerCaption, { color: palette.textMuted }]}>
          {centerLabel}
        </Text>
        <Text
          style={[styles.centerAmount, { color: palette.textPrimary }]}
          numberOfLines={1}
          adjustsFontSizeToFit
        >
          {formatCompactINR(totalPaise)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  centerOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    width: '62%',
  },
  centerCaption: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  centerAmount: {
    fontSize: 18,
    fontWeight: '800',
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
});
