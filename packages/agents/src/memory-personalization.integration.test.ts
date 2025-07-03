import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { PersonalizationMemory } from '@apex-portfolio/shared';
import { v4 as uuidv4 } from 'uuid';

// Integration test for tone consistency with memory
describe('Personalization Memory Integration', () => {
  let supabase: any;
  let memory: PersonalizationMemory;
  const testEmails: string[] = [];

  beforeAll(() => {
    // Initialize Supabase client
    supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_KEY!
    );

    // Initialize PersonalizationMemory
    memory = new PersonalizationMemory(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_KEY!,
      process.env.OPENROUTER_API_KEY!
    );
  });

  afterAll(async () => {
    // Clean up test data
    if (testEmails.length > 0) {
      await supabase
        .from('user_profile')
        .delete()
        .in('email', testEmails);
    }
  });

  it('should achieve tone consistency score ≥ 0.85 for returning users', async () => {
    // Create test user profiles with similar styles
    const baseEmail = `test-${uuidv4()}@example.com`;
    const similarEmails = [
      `test-${uuidv4()}-1@example.com`,
      `test-${uuidv4()}-2@example.com`,
      `test-${uuidv4()}-3@example.com`,
    ];
    testEmails.push(baseEmail, ...similarEmails);

    // Common style attributes for consistency
    const commonStyleAdjectives = ['professional', 'innovative', 'approachable'];
    const commonTonePreferences = {
      formality: 'semi-formal',
      voice: 'first-person',
      energy: 'enthusiastic',
      technical_level: 'accessible'
    };

    // Step 1: Create similar user profiles
    console.log('Creating similar user profiles...');
    
    for (const email of similarEmails) {
      await memory.upsertEmbedding(email, {
        name: `Test User ${email}`,
        headline: 'Senior Software Engineer & Tech Innovation Leader',
        bio: 'Passionate about building scalable solutions and mentoring teams.',
        style_adjectives: [...commonStyleAdjectives, 'collaborative'],
        tone_preferences: commonTonePreferences,
        metadata: { test: true }
      });
    }

    // Step 2: Create the main user profile
    console.log('Creating main user profile...');
    
    await memory.upsertEmbedding(baseEmail, {
      name: 'Main Test User',
      headline: 'Software Engineering Manager & Technical Architect',
      bio: 'Leading engineering teams to build innovative products.',
      style_adjectives: [...commonStyleAdjectives, 'strategic'],
      tone_preferences: {
        ...commonTonePreferences,
        emphasis: 'leadership'
      },
      metadata: { test: true }
    });

    // Step 3: Retrieve tone preferences for the main user
    console.log('Retrieving tone preferences...');
    
    const tonePrefs = await memory.getTonePreferencesForEmail(baseEmail);
    
    // Verify we got similar profiles
    expect(tonePrefs.similar_profiles.length).toBeGreaterThan(0);
    expect(tonePrefs.aggregated_tone.confidence).toBeGreaterThan(0.5);

    // Step 4: Calculate tone consistency score
    console.log('Calculating tone consistency...');
    
    // Compare aggregated tone with original profile
    const originalProfile = {
      style_adjectives: [...commonStyleAdjectives, 'strategic'],
      tone_preferences: {
        ...commonTonePreferences,
        emphasis: 'leadership'
      }
    };

    const aggregatedProfile = {
      style_adjectives: tonePrefs.aggregated_tone.style_adjectives,
      tone_preferences: tonePrefs.aggregated_tone.tone_characteristics
    };

    const consistencyScore = memory.calculateToneConsistency(
      originalProfile,
      aggregatedProfile
    );

    console.log('Tone consistency score:', consistencyScore);
    console.log('Aggregated style:', aggregatedProfile.style_adjectives);
    console.log('Aggregated tone:', aggregatedProfile.tone_preferences);

    // Assert tone consistency score meets requirement
    expect(consistencyScore).toBeGreaterThanOrEqual(0.85);
  });

  it('should maintain style adjectives consistency across similar profiles', async () => {
    // Create a group of users with overlapping styles
    const testGroup = Array.from({ length: 5 }, () => `test-${uuidv4()}@example.com`);
    testEmails.push(...testGroup);

    const baseStyles = ['modern', 'clean', 'minimalist'];
    
    // Create profiles with variations
    for (let i = 0; i < testGroup.length; i++) {
      const variations = [
        [...baseStyles, 'elegant'],
        [...baseStyles, 'sophisticated'],
        [...baseStyles, 'refined'],
        [...baseStyles, 'elegant', 'sophisticated'],
        [...baseStyles, 'refined', 'elegant']
      ];

      await memory.upsertEmbedding(testGroup[i], {
        name: `Style Test User ${i}`,
        headline: 'Creative Professional',
        style_adjectives: variations[i],
        tone_preferences: {
          style_family: 'minimalist',
          color_preference: 'monochrome'
        },
        metadata: { test: true, group: 'style-test' }
      });
    }

    // Check that base styles appear in aggregated results
    const aggregated = await memory.getTonePreferencesForEmail(testGroup[0]);
    
    const aggregatedStyles = new Set(aggregated.aggregated_tone.style_adjectives);
    const baseStylesFound = baseStyles.filter(style => aggregatedStyles.has(style));
    
    // At least 2 out of 3 base styles should be preserved
    expect(baseStylesFound.length).toBeGreaterThanOrEqual(2);
  });

  it('should handle new users without existing profiles gracefully', async () => {
    const newUserEmail = `new-user-${uuidv4()}@example.com`;
    
    // Try to get tone preferences for non-existent user
    const result = await memory.getTonePreferencesForEmail(newUserEmail);
    
    expect(result.own_profile).toBeUndefined();
    expect(result.similar_profiles).toHaveLength(0);
    expect(result.aggregated_tone.confidence).toBe(0.0);
    expect(result.aggregated_tone.style_adjectives).toHaveLength(0);
  });

  it('should properly weight own profile preferences', async () => {
    const ownEmail = `owner-${uuidv4()}@example.com`;
    const similarEmail = `similar-${uuidv4()}@example.com`;
    testEmails.push(ownEmail, similarEmail);

    // Create a similar profile with different preferences
    await memory.upsertEmbedding(similarEmail, {
      name: 'Similar User',
      headline: 'Product Designer',
      style_adjectives: ['creative', 'bold', 'experimental'],
      tone_preferences: {
        formality: 'casual',
        approach: 'playful'
      }
    });

    // Create own profile with distinct preferences
    await memory.upsertEmbedding(ownEmail, {
      name: 'Profile Owner',
      headline: 'UX Designer',
      style_adjectives: ['thoughtful', 'user-focused', 'systematic'],
      tone_preferences: {
        formality: 'professional',
        approach: 'analytical'
      }
    });

    // Get aggregated preferences
    const result = await memory.getTonePreferencesForEmail(ownEmail);
    
    // Own style adjectives should be heavily represented
    const ownStyles = new Set(['thoughtful', 'user-focused', 'systematic']);
    const aggregatedStyles = new Set(result.aggregated_tone.style_adjectives);
    
    const ownStylesInResult = [...ownStyles].filter(style => aggregatedStyles.has(style));
    
    // At least 2 of own styles should be in top results due to higher weighting
    expect(ownStylesInResult.length).toBeGreaterThanOrEqual(2);
    
    // Own tone preferences should dominate
    expect(result.aggregated_tone.tone_characteristics.formality).toBe('professional');
  });
});

// Test helper to validate tone consistency in generated copy
export function calculateToneConsistencyScore(
  originalCopy: string,
  newCopy: string,
  styleAdjectives: string[]
): number {
  // This is a simplified scoring mechanism
  // In production, you might use more sophisticated NLP analysis
  
  // Count style adjective matches
  const lowerOriginal = originalCopy.toLowerCase();
  const lowerNew = newCopy.toLowerCase();
  
  let styleMatches = 0;
  for (const adj of styleAdjectives) {
    if (lowerOriginal.includes(adj) && lowerNew.includes(adj)) {
      styleMatches++;
    }
  }
  
  // Calculate word overlap (Jaccard similarity)
  const originalWords = new Set(lowerOriginal.match(/\b\w+\b/g) || []);
  const newWords = new Set(lowerNew.match(/\b\w+\b/g) || []);
  
  const intersection = new Set([...originalWords].filter(x => newWords.has(x)));
  const union = new Set([...originalWords, ...newWords]);
  
  const wordSimilarity = union.size > 0 ? intersection.size / union.size : 0;
  
  // Calculate sentence structure similarity (simplified)
  const originalSentences = originalCopy.split(/[.!?]+/).length;
  const newSentences = newCopy.split(/[.!?]+/).length;
  const structureSimilarity = 1 - Math.abs(originalSentences - newSentences) / Math.max(originalSentences, newSentences);
  
  // Weighted average
  const score = (
    0.4 * (styleMatches / styleAdjectives.length) +
    0.4 * wordSimilarity +
    0.2 * structureSimilarity
  );
  
  return Math.min(1.0, score);
}