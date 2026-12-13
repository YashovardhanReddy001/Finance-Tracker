import React from 'react';
import { StyleSheet, View } from 'react-native';

interface ProgressBarProps {
  ratio: number;
  fillColor: string;
  trackColor: string;
  height?: number;
}

export function ProgressBar({
  ratio,
  fillColor,
  trackColor,
  height = 8,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(ratio) ? ratio : 0));
  return (
    <View
      style={[
        styles.track,
        { backgroundColor: trackColor, height, borderRadius: height / 2 },
      ]}
    >
      <View
        style={[
          styles.fill,
          {
            width: `${Math.round(clamped * 100)}%`,
            backgroundColor: fillColor,
            height,
            borderRadius: height / 2,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    width: '100%',
    overflow: 'hidden',
  },
  fill: {
    minWidth: 0,
  },
});
