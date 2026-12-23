/** Mirrors mobile `src/theme/tokens.ts` — keep behaviour identical. */
/** Web: local stand-in for React Native's TextStyle (only the fields used below). */
type TextStyle = {
  fontSize?: number;
  lineHeight?: number;
  fontWeight?: '400' | '600' | '700';
  letterSpacing?: number;
};

export const space = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const motion = {
  fast: 150,
  base: 250,
  slow: 400,
  countUp: 700,
} as const;

/** Minimum touch target (pt). */
export const HIT = 44;

export type TypeVariant =
  | 'display1'
  | 'display2'
  | 'display3'
  | 'title1'
  | 'title2'
  | 'body'
  | 'bodySm'
  | 'label'
  | 'labelSm';

type TypeSpec = Pick<TextStyle, 'fontSize' | 'lineHeight' | 'fontWeight' | 'letterSpacing'> & {
  display?: boolean;
  /** Cap on dynamic-type scaling so big numbers keep their layout. */
  maxScale: number;
};

export const typeScale: Record<TypeVariant, TypeSpec> = {
  display1: { fontSize: 40, lineHeight: 46, display: true, maxScale: 1.2, letterSpacing: -0.5 },
  display2: { fontSize: 34, lineHeight: 40, display: true, maxScale: 1.25, letterSpacing: -0.4 },
  display3: { fontSize: 28, lineHeight: 34, display: true, maxScale: 1.3, letterSpacing: -0.2 },
  title1: { fontSize: 22, lineHeight: 28, fontWeight: '700', maxScale: 1.5 },
  title2: { fontSize: 18, lineHeight: 24, fontWeight: '600', maxScale: 1.6 },
  body: { fontSize: 16, lineHeight: 22, fontWeight: '400', maxScale: 1.8 },
  bodySm: { fontSize: 14, lineHeight: 20, fontWeight: '400', maxScale: 1.8 },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600', maxScale: 1.6, letterSpacing: 0.1 },
  labelSm: { fontSize: 12, lineHeight: 16, fontWeight: '600', maxScale: 1.5, letterSpacing: 0.3 },
};

export type StatusTone = 'success' | 'warning' | 'danger' | 'info';
export type StatusColors = Record<StatusTone, { fg: string; bg: string; on: string }>;

/** Status colours are fixed per mode and never derived from the brand. */
export const statusColors: Record<'light' | 'dark', StatusColors> = {
  light: {
    success: { fg: '#1E7A46', bg: '#E3F4EA', on: '#FFFFFF' },
    warning: { fg: '#9A5B00', bg: '#FFF1D6', on: '#FFFFFF' },
    danger: { fg: '#C2261C', bg: '#FDE7E5', on: '#FFFFFF' },
    info: { fg: '#1D5FBF', bg: '#E4EEFC', on: '#FFFFFF' },
  },
  dark: {
    success: { fg: '#5BD08C', bg: '#13301F', on: '#06170D' },
    warning: { fg: '#F5B93E', bg: '#36280C', on: '#1C1302' },
    danger: { fg: '#FF7A70', bg: '#3A1714', on: '#200806' },
    info: { fg: '#7DB2FF', bg: '#142A4A', on: '#06142A' },
  },
};

export const neutrals = {
  light: {
    bg: '#F6F6F4',
    surface: '#FFFFFF',
    surfaceRaised: '#FFFFFF',
    border: '#E3E3DF',
    text: '#141517',
    textMuted: '#5D6168',
  },
  dark: {
    bg: '#0D0E10',
    surface: '#17181B',
    surfaceRaised: '#202226',
    border: '#2C2F34',
    text: '#F3F4F6',
    textMuted: '#A3A8B0',
  },
} as const;

export const INK = '#111111';
export const PAPER = '#FFFFFF';
