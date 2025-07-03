import { createClient } from '@supabase/supabase-js';
import { LLMFunctionOptions } from './types';

export interface TranslationInput {
  content: Record<string, any>;
  targetLanguage: string;
  sourceLanguage?: string;
  tone?: string;
}

export interface TranslationOutput {
  translatedContent: Record<string, any>;
  language: string;
}

// Supported languages
export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Spanish' },
  { code: 'fr', name: 'French' },
  { code: 'de', name: 'German' },
  { code: 'it', name: 'Italian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'zh', name: 'Chinese (Simplified)' },
  { code: 'ja', name: 'Japanese' },
  { code: 'ko', name: 'Korean' },
  { code: 'ar', name: 'Arabic' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ru', name: 'Russian' }
];

async function translateContentBase(
  input: TranslationInput,
  options?: LLMFunctionOptions
): Promise<TranslationOutput> {
  const { content, targetLanguage, sourceLanguage = 'en', tone } = input;

  const targetLangName = SUPPORTED_LANGUAGES.find(l => l.code === targetLanguage)?.name || targetLanguage;
  const sourceLangName = SUPPORTED_LANGUAGES.find(l => l.code === sourceLanguage)?.name || sourceLanguage;

  const systemPrompt = `You are a professional translator specializing in portfolio and professional content translation.
Your task is to translate content from ${sourceLangName} to ${targetLangName}.

IMPORTANT RULES:
1. Maintain the same JSON structure - translate only the text values
2. Keep all JSON keys in English (do not translate keys)
3. Preserve markdown formatting in translated text
4. Maintain the professional tone and context
5. For technical terms that are commonly used in English globally, keep them in English
6. Ensure cultural appropriateness for the target language
${tone ? `7. Apply a ${tone} tone style to the translation` : ''}

Return ONLY the translated JSON content without any explanation or wrapper.`;

  const humanPrompt = `Translate this portfolio content to ${targetLangName}:

${JSON.stringify(content, null, 2)}`;

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: humanPrompt }
  ];

  const { route } = await import('@apex-portfolio/shared');
  const response = await route({
    messages,
    temperature: 0.3,
    response_format: { type: 'json_object' }
  }, options);
  
  try {
    const translatedContent = JSON.parse(response.data.choices[0]?.message?.content || '{}');
    return {
      translatedContent,
      language: targetLanguage
    };
  } catch (error) {
    console.error('[TranslationAgent] Failed to parse translation response:', error);
    throw new Error('Failed to parse translated content');
  }
}

// Export the translate function directly without tone guard
export const translateContent = translateContentBase;

// Store translation in database
export async function storeTranslation(
  jobId: string,
  sectionKey: string,
  language: string,
  content: Record<string, any>,
  supabaseUrl?: string,
  supabaseServiceKey?: string
) {
  const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = supabaseServiceKey || process.env.SUPABASE_SERVICE_KEY!;
  
  const supabase = createClient(url, key);

  const { error } = await supabase
    .from('translations')
    .upsert({
      job_id: jobId,
      section_key: sectionKey,
      language,
      content,
      updated_at: new Date().toISOString()
    }, {
      onConflict: 'job_id,section_key,language'
    });

  if (error) {
    console.error('[TranslationAgent] Failed to store translation:', error);
    throw error;
  }
}

// Batch translate all sections for a job
export async function translatePortfolioContent(
  jobId: string,
  sections: Record<string, any>,
  targetLanguages: string[],
  options?: LLMFunctionOptions & { 
    tone?: string;
    supabaseUrl?: string;
    supabaseServiceKey?: string;
  }
): Promise<void> {
  console.log(`[TranslationAgent] Starting translation for job ${jobId} to ${targetLanguages.join(', ')}`);

  for (const language of targetLanguages) {
    if (language === 'en') continue; // Skip English as it's the source

    for (const [sectionKey, sectionContent] of Object.entries(sections)) {
      try {
        console.log(`[TranslationAgent] Translating ${sectionKey} to ${language}`);
        
        const translationInput: TranslationInput = {
          content: sectionContent,
          targetLanguage: language,
          sourceLanguage: 'en'
        };
        
        if (options?.tone) {
          translationInput.tone = options.tone;
        }
        
        const { translatedContent } = await translateContent(
          translationInput,
          options
        );

        await storeTranslation(
          jobId,
          sectionKey,
          language,
          translatedContent,
          options?.supabaseUrl,
          options?.supabaseServiceKey
        );

        console.log(`[TranslationAgent] Successfully translated ${sectionKey} to ${language}`);
      } catch (error) {
        console.error(`[TranslationAgent] Error translating ${sectionKey} to ${language}:`, error);
        // Continue with other translations even if one fails
      }
    }
  }

  console.log(`[TranslationAgent] Completed all translations for job ${jobId}`);
}

// Retrieve translations for a specific job and language
export async function getTranslations(
  jobId: string,
  language: string,
  supabaseUrl?: string,
  supabaseServiceKey?: string
): Promise<Record<string, any>> {
  const url = supabaseUrl || process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = supabaseServiceKey || process.env.SUPABASE_SERVICE_KEY!;
  
  const supabase = createClient(url, key);

  const { data, error } = await supabase
    .from('translations')
    .select('section_key, content')
    .eq('job_id', jobId)
    .eq('language', language);

  if (error) {
    console.error('[TranslationAgent] Failed to retrieve translations:', error);
    throw error;
  }

  // Convert array to object keyed by section
  const translations: Record<string, any> = {};
  for (const row of data || []) {
    translations[row.section_key] = row.content;
  }

  return translations;
}

// Auto-detect user's preferred language from browser
export function detectUserLanguage(): string {
  // This function is not available in Node.js environment
  // Always return default language
  return 'en';
}