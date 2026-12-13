import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Rect, Text as SvgText } from 'react-native-svg';
import { spacing, type ThemePalette } from '../constants/theme';
import type { MonthlyBarPoint } from '../utils/analytics';
import { formatCompactINR } from '../utils/currency';

interface CashflowBarChartProps {
  data: MonthlyBarPoint[];
  palette: ThemePalette;
  width?: number;
  height?: number;
}

export function CashflowBarChart({
  data,
  palette,
  width = 320,
  height = 190,
}: CashflowBarChartProps) {
  const maxVal = Math.max(
    100_00, // minimum ₹100 scale
    ...data.flatMap((d) => [d.incomePaise, d.expensePaise])
  );

  const padLeft = 46;
  const padRight = 10;
  const padTop = 14;
  const padBottom = 26;
  const chartW = Math.max(120, width - padLeft - padRight);
  const chartH = Math.max(80, height - padTop - padBottom);

  const groupWidth = chartW / Math.max(1, data.length);
  const barWidth = Math.min(14, Math.max(7, (groupWidth - 12) / 2));
  const gridTicks = [0, 0.5, 1];

  return (
    <View>
      <View style={styles.legendRow}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: palette.income }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>
            Income
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: palette.expense }]} />
          <Text style={[styles.legendText, { color: palette.textSecondary }]}>
            Expense
          </Text>
        </View>
      </View>

      <Svg width={width} height={height}>
        {gridTicks.map((tick) => {
          const y = padTop + chartH * (1 - tick);
          const tickVal = Math.round(maxVal * tick);
          return (
            <React.Fragment key={tick}>
              <Line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={palette.border}
                strokeWidth={1}
                strokeDasharray={tick === 0 ? undefined : '3,3'}
              />
              <SvgText
                x={padLeft - 6}
                y={y + 4}
                fontSize={10}
                fill={palette.textMuted}
                textAnchor="end"
              >
                {tick === 0 ? '₹0' : formatCompactINR(tickVal)}
              </SvgText>
            </React.Fragment>
          );
        })}

        {data.map((point, idx) => {
          const groupX = padLeft + idx * groupWidth + groupWidth / 2;
          const incH = (point.incomePaise / maxVal) * chartH;
          const expH = (point.expensePaise / maxVal) * chartH;
          const incY = padTop + chartH - incH;
          const expY = padTop + chartH - expH;

          return (
            <React.Fragment key={point.monthKey}>
              <Rect
                x={groupX - barWidth - 1.5}
                y={incY}
                width={barWidth}
                height={Math.max(incH > 0 ? 3 : 0, incH)}
                rx={3}
                fill={palette.income}
              />
              <Rect
                x={groupX + 1.5}
                y={expY}
                width={barWidth}
                height={Math.max(expH > 0 ? 3 : 0, expH)}
                rx={3}
                fill={palette.expense}
              />
              <SvgText
                x={groupX}
                y={height - 6}
                fontSize={11}
                fontWeight="600"
                fill={palette.textSecondary}
                textAnchor="middle"
              >
                {point.label}
              </SvgText>
            </React.Fragment>
          );
        })}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  legendRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.lg,
    marginBottom: spacing.xs,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  legendDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendText: {
    fontSize: 12,
    fontWeight: '600',
  },
});
