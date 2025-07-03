import { Runnable } from '@langchain/core/runnables';
import { HumanMessage, SystemMessage } from '@langchain/core/messages';
import { createClient } from '@supabase/supabase-js';
import { withToneGuard } from './withToneGuard';
import { LLMFunctionParams, LLMFunctionOptions } from './types';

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
  params: LLMFunctionParams,
  options?: LLMFunctionOptions
): Promise<TranslationOutput> {
  const { llm } = params;
  const { content, targetLanguage, sourceLanguage = 'en', tone } = params.input as TranslationInput;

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
    new SystemMessage(systemPrompt),
    new HumanMessage(humanPrompt)
  ];

  const response = await llm.invoke(messages);
  
  try {
    const translatedContent = JSON.parse(response.content as string);
    return {
      translatedContent,
      language: targetLanguage
    };
  } catch (error) {
    console.error('[TranslationAgent] Failed to parse translation response:', error);
    throw new Error('Failed to parse translated content');
  }
}

// Apply tone guard if tone is specified
export const translateContent = withToneGuard(translateContentBase);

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
  params: LLMFunctionParams,
  options?: LLMFunctionOptions & { tone?: string }
): Promise<void> {
  console.log(`[TranslationAgent] Starting translation for job ${jobId} to ${targetLanguages.join(', ')}`);

  for (const language of targetLanguages) {
    if (language === 'en') continue; // Skip English as it's the source

    for (const [sectionKey, sectionContent] of Object.entries(sections)) {
      try {
        console.log(`[TranslationAgent] Translating ${sectionKey} to ${language}`);
        
        const { translatedContent } = await translateContent(
          {
            ...params,
            input: {
              content: sectionContent,
              targetLanguage: language,
              sourceLanguage: 'en',
              tone: options?.tone
            }
          },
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
  if (typeof window === 'undefined') return 'en';
  
  const browserLang = navigator.language.split('-')[0];
  const supported = SUPPORTED_LANGUAGES.find(l => l.code === browserLang);
  
  return supported ? supported.code : 'en';
}