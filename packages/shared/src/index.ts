// Main exports from shared package
export * from './router';
export * from './wizard-client';

// Re-export convenience function
export { route, openRouter } from './router';
export { wizardClient, WizardClient } from './wizard-client';