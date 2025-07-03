export * from './types';
import templatesData from './data/templates.json';
import { TemplateManifest } from './types';

export const templatesManifest: TemplateManifest = templatesData;

export const getTemplateById = (id: string) => {
  return templatesManifest.templates.find(template => template.id === id);
};

export const getTemplatesByCategory = (category: string) => {
  return templatesManifest.templates.filter(template => template.category === category);
};

export const getFreeTemplates = () => {
  return templatesManifest.templates.filter(template => !template.isPremium);
};

export const getPremiumTemplates = () => {
  return templatesManifest.templates.filter(template => template.isPremium);
};