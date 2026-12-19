export interface PinyinToken {
  c: string;
  p: string;
}

export interface RichText {
  text: string;
  tokens: PinyinToken[];
}

export interface Category {
  id: string;
  name: string;
  color: string;
  icon: string;
}

export interface CatalogDay {
  day: number;
  id: string;
  categoryId: string;
  title: string;
  summary: string;
  badgeIcon: string;
  status: 'ready' | 'coming_soon';
  coverImage: string | null;
  hasVideo: boolean;
  dataFile: string | null;
}

export interface CatalogData {
  version: string;
  title: string;
  subtitle: string;
  targetAge: number;
  categories: Category[];
  days: CatalogDay[];
}

export interface ParagraphBlock {
  id: string;
  type: 'paragraph';
  text: string;
  tokens: PinyinToken[];
}

export interface SubheadingBlock {
  id: string;
  type: 'subheading';
  text: string;
  tokens: PinyinToken[];
}

export interface MediaBlock {
  id: string;
  type: 'media';
  mediaKind: 'video_or_image' | 'image' | 'gif_or_image' | 'interactive_3d';
  widgetName?: 'SunEarthMoon3D' | string;
  gifUrl?: string;
  imageUrl?: string;
  videoUrl?: string;
  caption?: string | RichText;
}

export type ArticleBlock = ParagraphBlock | SubheadingBlock | MediaBlock;

export interface ArticleData {
  id: string;
  day: number;
  categoryId: string;
  categoryName: string;
  badge: {
    icon: string;
    name: string;
  };
  estimatedMinutes: number;
  title: RichText;
  subtitle: RichText;
  blocks: ArticleBlock[];
  funFact: RichText;
  questions: RichText[];
}

export type FontSizeKey = 'lg' | 'xl';

export interface ReaderSettings {
  showPinyin: boolean;
  fontSize: FontSizeKey;
}
