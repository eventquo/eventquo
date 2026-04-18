export type BlockType = 'text' | 'heading' | 'image' | 'button' | 'divider' | 'spacer' | 'logo' | 'social' | 'signature' | 'html';

export interface BlockProps {
  // Text / Heading
  content?: string;
  fontSize?: number;
  fontWeight?: string;
  color?: string;
  textAlign?: 'left' | 'center' | 'right';
  lineHeight?: number;
  fontFamily?: string;
  letterSpacing?: number;

  // Image / Logo
  src?: string;
  alt?: string;
  width?: number; // percentage
  align?: 'left' | 'center' | 'right';
  linkUrl?: string;
  borderRadius?: number;

  // Button
  label?: string;
  url?: string;
  backgroundColor?: string;
  textColor?: string;
  btnBorderRadius?: number;
  paddingX?: number;
  paddingY?: number;
  fullWidth?: boolean;

  // Click-to-tag (button + logo blocks)
  clickTagId?: string | null;

  // Spacer
  height?: number;

  // Divider
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: 'solid' | 'dashed' | 'dotted';

  // Social
  links?: SocialLink[];
  iconSize?: number;

  // Signature
  sigName?: string;
  sigTitle?: string;
  sigCompany?: string;
  sigPhone?: string;
  sigMobile?: string;
  sigExtension?: string;
  sigEmail?: string;
  sigWebsite?: string;
  sigPhoto?: string;

  // HTML block
  htmlBorderRadius?: number;
}

export interface SocialLink {
  platform: 'facebook' | 'instagram' | 'twitter' | 'linkedin' | 'youtube' | 'tiktok' | 'website';
  url: string;
}

export interface Block {
  id: string;
  type: BlockType;
  props: BlockProps;
}

export interface Column {
  id: string;
  span: number; // 1-12 grid (e.g. 6 = half)
  blocks: Block[];
}

export interface Row {
  id: string;
  columns: Column[];
  backgroundColor?: string;
  paddingTop?: number;
  paddingBottom?: number;
  paddingLeft?: number;
  paddingRight?: number;
}

export interface GlobalStyles {
  backgroundColor: string;
  contentWidth: number;
  contentBackgroundColor: string;
  fontFamily: string;
  borderRadius: number;
  contentBorderWidth: number;
  contentBorderColor: string;
}

export interface EmailTemplateData {
  rows: Row[];
  globalStyles: GlobalStyles;
}

export const EMAIL_SAFE_FONTS = [
  { label: 'Poppins', value: "'Poppins', Arial, sans-serif" },
  { label: 'Raleway', value: "'Raleway', Arial, sans-serif" },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Helvetica', value: 'Helvetica, Arial, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: "'Times New Roman', Times, serif" },
  { label: 'Verdana', value: 'Verdana, Geneva, sans-serif' },
  { label: 'Trebuchet MS', value: "'Trebuchet MS', sans-serif" },
  { label: 'Courier New', value: "'Courier New', Courier, monospace" },
];
