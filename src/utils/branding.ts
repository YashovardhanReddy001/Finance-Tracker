import { DEFAULT_APP_BRANDING } from '../constants/defaults';
import type { AppAvatarPreset, AppBranding } from '../types/finance';

const VALID_AVATAR_PRESETS = new Set<AppAvatarPreset>([
  'default',
  'monogram',
  'icon',
  'image',
]);

const MAX_APP_NAME_LEN = 24;
const MAX_APP_SUBTITLE_LEN = 40;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Normalizes and fills missing branding fields from defaults so legacy
 * backups, partial updates, and empty titles render cleanly.
 */
export function resolveBranding(raw?: unknown): AppBranding {
  if (!isRecord(raw)) {
    return { ...DEFAULT_APP_BRANDING };
  }

  const trimmedName =
    typeof raw.appName === 'string'
      ? raw.appName.trim().slice(0, MAX_APP_NAME_LEN)
      : '';
  const appName = trimmedName || DEFAULT_APP_BRANDING.appName;

  const appSubtitle =
    typeof raw.appSubtitle === 'string'
      ? raw.appSubtitle.trim().slice(0, MAX_APP_SUBTITLE_LEN)
      : DEFAULT_APP_BRANDING.appSubtitle;

  let avatarType: AppAvatarPreset = VALID_AVATAR_PRESETS.has(
    raw.avatarType as AppAvatarPreset
  )
    ? (raw.avatarType as AppAvatarPreset)
    : 'default';

  const avatarUri =
    typeof raw.avatarUri === 'string' && raw.avatarUri.trim().length > 0
      ? raw.avatarUri.trim()
      : undefined;

  if (avatarType === 'image' && !avatarUri) {
    avatarType = 'default';
  }

  const avatarIcon =
    typeof raw.avatarIcon === 'string' && raw.avatarIcon.trim().length > 0
      ? raw.avatarIcon.trim()
      : DEFAULT_APP_BRANDING.avatarIcon;

  const avatarColor =
    typeof raw.avatarColor === 'string' && HEX_COLOR_REGEX.test(raw.avatarColor.trim())
      ? raw.avatarColor.trim()
      : DEFAULT_APP_BRANDING.avatarColor;

  return {
    appName,
    appSubtitle,
    avatarType,
    avatarIcon,
    avatarColor,
    avatarUri: avatarType === 'image' ? avatarUri : undefined,
  };
}

/**
 * Computes 1-2 uppercase initials for the monogram avatar preset.
 */
export function getBrandingInitials(appName: string): string {
  const words = appName
    .trim()
    .split(/\s+/)
    .filter((w) => w.length > 0);
  if (words.length === 0) return 'K';
  if (words.length === 1) {
    return words[0].slice(0, 2).toUpperCase();
  }
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function isCustomBranding(branding: AppBranding): boolean {
  return (
    branding.appName !== DEFAULT_APP_BRANDING.appName ||
    branding.appSubtitle !== DEFAULT_APP_BRANDING.appSubtitle ||
    branding.avatarType !== DEFAULT_APP_BRANDING.avatarType
  );
}
