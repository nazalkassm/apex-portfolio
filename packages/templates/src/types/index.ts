export interface Template {
  id: string;
  name: string;
  description: string;
  category: string;
  tags: string[];
  coverImage: string;
  previewUrl?: string;
  priceCents: number; // 0 for free templates
  features: string[];
  isPremium: boolean;
  colorScheme?: {
    primary: string;
    secondary: string;
    accent: string;
  };
  fonts?: {
    heading: string;
    body: string;
  };
}

export interface TemplateManifest {
  version: string;
  templates: Template[];
}