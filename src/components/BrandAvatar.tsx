import React, { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, type ImageStyle, type StyleProp, type ViewStyle } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { AppBranding } from '../types/finance';
import { getBrandingInitials } from '../utils/branding';

interface BrandAvatarProps {
  branding: AppBranding;
  size?: number;
  borderRadius?: number;
  borderColor?: string;
  style?: StyleProp<ViewStyle>;
}

const DEFAULT_LOGO = require('../../assets/kft-logo.png');

export function BrandAvatar({
  branding,
  size = 40,
  borderRadius,
  borderColor,
  style,
}: BrandAvatarProps) {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [branding.avatarUri, branding.avatarType]);

  const radius = borderRadius ?? Math.round(size * 0.28);
  const frameStyle: ViewStyle = {
    width: size,
    height: size,
    borderRadius: radius,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    ...(borderColor ? { borderWidth: 1, borderColor } : {}),
  };

  const imgStyle: ImageStyle = {
    width: size,
    height: size,
    borderRadius: radius,
  };

  if (branding.avatarType === 'image' && branding.avatarUri && !imageError) {
    return (
      <View style={[frameStyle, style]}>
        <Image
          source={{ uri: branding.avatarUri }}
          style={imgStyle}
          resizeMode="cover"
          onError={() => setImageError(true)}
        />
      </View>
    );
  }

  if (branding.avatarType === 'monogram') {
    const initials = getBrandingInitials(branding.appName);
    const fontSize = Math.max(12, Math.round(size * (initials.length > 1 ? 0.38 : 0.46)));
    return (
      <View
        style={[
          frameStyle,
          { backgroundColor: branding.avatarColor || '#0F766E' },
          style,
        ]}
      >
        <Text style={[styles.monogramText, { fontSize }]}>{initials}</Text>
      </View>
    );
  }

  if (branding.avatarType === 'icon') {
    const iconName = (branding.avatarIcon || 'wallet') as keyof typeof Ionicons.glyphMap;
    return (
      <View
        style={[
          frameStyle,
          { backgroundColor: branding.avatarColor || '#0F766E' },
          style,
        ]}
      >
        <Ionicons name={iconName} size={Math.round(size * 0.54)} color="#FFFFFF" />
      </View>
    );
  }

  return (
    <View style={[frameStyle, style]}>
      <Image source={DEFAULT_LOGO} style={imgStyle} resizeMode="cover" />
    </View>
  );
}

const styles = StyleSheet.create({
  monogramText: {
    color: '#FFFFFF',
    fontWeight: '800',
    letterSpacing: 0.4,
  },
});
