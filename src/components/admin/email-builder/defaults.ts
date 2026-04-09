import { Block, BlockType, Column, EmailTemplateData, GlobalStyles, Row } from './types';

let _counter = 0;
export const uid = () => `block-${Date.now()}-${++_counter}`;

// EventQuo brand palette
const BRAND = {
  charcoal: '#131919',
  gold: '#e2dad4',
  cream: '#f0ece8',
  white: '#ffffff',
  textDark: '#333333',
  textMuted: '#6b7280',
};

export const DEFAULT_GLOBAL_STYLES: GlobalStyles = {
  backgroundColor: BRAND.cream,
  contentWidth: 600,
  contentBackgroundColor: BRAND.white,
  fontFamily: "'Poppins', Arial, sans-serif",
  borderRadius: 8,
  contentBorderWidth: 0,
  contentBorderColor: '#e0e0e0',
};

export const defaultBlockProps = (type: BlockType): Block['props'] => {
  switch (type) {
    case 'text':
      return {
        content: 'Write your text here…',
        fontSize: 15,
        fontWeight: '400',
        color: BRAND.textDark,
        textAlign: 'left',
        lineHeight: 1.6,
        fontFamily: "'Raleway', Arial, sans-serif",
      };
    case 'heading':
      return {
        content: 'Your Heading',
        fontSize: 28,
        fontWeight: '700',
        color: BRAND.charcoal,
        textAlign: 'center',
        lineHeight: 1.3,
        letterSpacing: -0.5,
        fontFamily: "'Poppins', Arial, sans-serif",
      };
    case 'image':
      return {
        src: '',
        alt: 'Image',
        width: 100,
        align: 'center',
        borderRadius: 0,
      };
    case 'logo':
      return {
        src: '',
        alt: 'Logo',
        width: 40,
        align: 'center',
        linkUrl: '',
        borderRadius: 0,
      };
    case 'button':
      return {
        label: 'Click Here',
        url: '#',
        backgroundColor: BRAND.charcoal,
        textColor: BRAND.white,
        btnBorderRadius: 6,
        paddingX: 32,
        paddingY: 14,
        fullWidth: false,
        fontSize: 15,
        fontWeight: '600',
        textAlign: 'center',
      };
    case 'divider':
      return {
        borderColor: BRAND.gold,
        borderWidth: 1,
        borderStyle: 'solid',
      };
    case 'spacer':
      return { height: 24 };
    case 'social':
      return {
        links: [
          { platform: 'facebook', url: '#' },
          { platform: 'instagram', url: '#' },
        ],
        iconSize: 24,
        textAlign: 'center',
      };
    case 'signature':
      return {
        sigName: 'Your Name',
        sigTitle: 'Your Title',
        sigCompany: 'Company Name',
        sigPhone: '(555) 123-4567',
        sigEmail: 'hello@company.com',
        sigWebsite: 'www.company.com',
        sigPhoto: '',
        color: BRAND.textDark,
        fontFamily: "'Raleway', Arial, sans-serif",
      };
    case 'html':
      return {
        content: '',
        htmlBorderRadius: 0,
      };
    default:
      return {};
  }
};

export const createBlock = (type: BlockType): Block => ({
  id: uid(),
  type,
  props: defaultBlockProps(type),
});

export const createRow = (columnCount: 1 | 2 | 3): Row => {
  const spanMap = { 1: [12], 2: [6, 6], 3: [4, 4, 4] };
  const spans = spanMap[columnCount];
  return {
    id: uid(),
    columns: spans.map((span) => ({
      id: uid(),
      span,
      blocks: [],
    })),
    paddingTop: 16,
    paddingBottom: 16,
    paddingLeft: 24,
    paddingRight: 24,
  };
};

export const createDefaultTemplate = (): EmailTemplateData => ({
  rows: [],
  globalStyles: { ...DEFAULT_GLOBAL_STYLES },
});
