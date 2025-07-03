import { createClient } from '@supabase/supabase-js';
import axios from 'axios';

interface UserProfile {
  id: string;
  email: string;
  name: string;
  headline: string;
  bio?: string;
  style_adjectives: string[];
  tone_preferences: Record<string, any>;
  embedding: number[];
  metadata?: Record<string, any>;
}

interface NearestProfile {
  id: string;
  email: string;
  name: string;
  headline: string;
  style_adjectives: string[];
  tone_preferences: Record<string, any>;
  distance: number;
  similarity_score: number;
}

export class PersonalizationMemory {
  private supabase;
  private openrouterApiKey: string;

  constructor(
    supabaseUrl: string,
    supabaseServiceKey: string,
    openrouterApiKey: string
  ) {
    this.supabase = createClient(supabaseUrl, supabaseServiceKey);
    this.openrouterApiKey = openrouterApiKey;
  }

  /**
   * Generate embedding for text using OpenRouter's text-embedding-3-small model
   */
  private async generateEmbedding(text: string): Promise<number[]> {
    try {
      const response = await axios.post(
        'https://openrouter.ai/api/v1/embeddings',
        {
          model: 'openai/text-embedding-3-small',
          input: text,
        },
        {
          headers: {
            'Authorization': `Bearer ${this.openrouterApiKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000',
            'X-Title': 'Apex Portfolio Memory',
          },
        }
      );

      return response.data.data[0].embedding;
    } catch (error) {
      console.error('Failed to generate embedding:', error);
      throw new Error('Failed to generate embedding');
    }
  }

  /**
   * Create text representation of user profile for embedding
   */
  private createProfileText(profile: {
    name: string;
    headline: string;
    bio?: string;
    style_adjectives: string[];
    tone_preferences?: Record<string, any>;
    gpt_response?: any;
  }): string {
    const parts = [
      `Name: ${profile.name}`,
      `Headline: ${profile.headline}`,
      profile.bio ? `Bio: ${profile.bio}` : '',
      `Style: ${profile.style_adjectives.join(', ')}`,
    ];

    // Add tone preferences if available
    if (profile.tone_preferences) {
      const toneText = Object.entries(profile.tone_preferences)
        .map(([key, value]) => `${key}: ${value}`)
        .join(', ');
      parts.push(`Tone Preferences: ${toneText}`);
    }

    // Add GPT response data if available
    if (profile.gpt_response) {
      if (profile.gpt_response.bio) {
        parts.push(`Generated Bio: ${profile.gpt_response.bio}`);
      }
      if (profile.gpt_response.specialties) {
        parts.push(`Specialties: ${profile.gpt_response.specialties.join(', ')}`);
      }
      if (profile.gpt_response.keywords) {
        parts.push(`Keywords: ${profile.gpt_response.keywords.join(', ')}`);
      }
      if (profile.gpt_response.tone) {
        parts.push(`Detected Tone: ${profile.gpt_response.tone}`);
      }
    }

    return parts.filter(p => p).join('\n');
  }

  /**
   * Upsert user profile with embedding
   */
  async upsertEmbedding(
    email: string,
    profileData: {
      name: string;
      headline: string;
      bio?: string;
      style_adjectives: string[];
      tone_preferences?: Record<string, any>;
      gpt_response?: any;
      metadata?: Record<string, any>;
    }
  ): Promise<string> {
    try {
      // Create text representation for embedding
      const profileText = this.createProfileText(profileData);
      
      // Generate embedding
      const embedding = await this.generateEmbedding(profileText);

      // Extract tone preferences from GPT response if available
      const tonePreferences = profileData.tone_preferences || {};
      if (profileData.gpt_response?.tone) {
        tonePreferences.detected_tone = profileData.gpt_response.tone;
      }
      if (profileData.gpt_response?.voice_characteristics) {
        tonePreferences.voice_characteristics = profileData.gpt_response.voice_characteristics;
      }

      // Call the upsert function
      const { data, error } = await this.supabase.rpc('upsert_user_profile', {
        p_email: email,
        p_name: profileData.name,
        p_headline: profileData.headline,
        p_bio: profileData.bio || profileData.gpt_response?.bio || '',
        p_style_adjectives: profileData.style_adjectives,
        p_tone_preferences: tonePreferences,
        p_embedding: embedding,
        p_metadata: profileData.metadata || {}
      });

      if (error) {
        console.error('Failed to upsert user profile:', error);
        throw new Error('Failed to upsert user profile');
      }

      return data;
    } catch (error) {
      console.error('Error in upsertEmbedding:', error);
      throw error;
    }
  }

  /**
   * Get nearest profiles by email
   */
  async getNearest(
    email: string,
    limit: number = 5,
    threshold: number = 0.3
  ): Promise<NearestProfile[]> {
    try {
      const { data, error } = await this.supabase.rpc('get_nearest_profiles', {
        user_email: email,
        match_count: limit,
        match_threshold: threshold
      });

      if (error) {
        console.error('Failed to get nearest profiles:', error);
        throw new Error('Failed to get nearest profiles');
      }

      return data || [];
    } catch (error) {
      console.error('Error in getNearest:', error);
      throw error;
    }
  }

  /**
   * Get user profile by email
   */
  async getProfile(email: string): Promise<UserProfile | null> {
    try {
      const { data, error } = await this.supabase
        .from('user_profile')
        .select('*')
        .eq('email', email)
        .single();

      if (error) {
        if (error.code === 'PGRST116') {
          // No profile found
          return null;
        }
        throw error;
      }

      return data;
    } catch (error) {
      console.error('Error in getProfile:', error);
      throw error;
    }
  }

  /**
   * Calculate tone consistency score between two profiles
   */
  calculateToneConsistency(
    profile1: { style_adjectives: string[]; tone_preferences: Record<string, any> },
    profile2: { style_adjectives: string[]; tone_preferences: Record<string, any> }
  ): number {
    // Calculate style adjective overlap
    const style1 = new Set(profile1.style_adjectives);
    const style2 = new Set(profile2.style_adjectives);
    const styleIntersection = [...style1].filter(x => style2.has(x));
    const styleUnion = new Set([...style1, ...style2]);
    const styleJaccard = styleUnion.size > 0 ? styleIntersection.length / styleUnion.size : 0;

    // Calculate tone preference similarity
    const tone1 = profile1.tone_preferences || {};
    const tone2 = profile2.tone_preferences || {};
    const toneKeys = new Set([...Object.keys(tone1), ...Object.keys(tone2)]);
    
    let toneMatches = 0;
    let toneComparisons = 0;
    
    for (const key of toneKeys) {
      if (tone1[key] && tone2[key]) {
        toneComparisons++;
        if (tone1[key] === tone2[key]) {
          toneMatches++;
        }
      }
    }
    
    const toneSimilarity = toneComparisons > 0 ? toneMatches / toneComparisons : 0;

    // Weighted average (60% style, 40% tone)
    return 0.6 * styleJaccard + 0.4 * toneSimilarity;
  }

  /**
   * Get tone preferences from similar users
   */
  async getTonePreferencesForEmail(email: string): Promise<{
    own_profile?: UserProfile;
    similar_profiles: NearestProfile[];
    aggregated_tone: {
      style_adjectives: string[];
      tone_characteristics: Record<string, any>;
      confidence: number;
    };
  }> {
    try {
      // Get user's own profile
      const ownProfile = await this.getProfile(email);
      
      // Get similar profiles
      const similarProfiles = await this.getNearest(email, 10, 0.4);
      
      // If no similar profiles, return own profile data
      if (similarProfiles.length === 0) {
        const result: any = {
          similar_profiles: [],
          aggregated_tone: {
            style_adjectives: ownProfile?.style_adjectives || [],
            tone_characteristics: ownProfile?.tone_preferences || {},
            confidence: ownProfile ? 1.0 : 0.0
          }
        };
        if (ownProfile) result.own_profile = ownProfile;
        return result;
      }

      // Aggregate style adjectives (weighted by similarity)
      const styleFrequency = new Map<string, number>();
      let totalWeight = 0;

      for (const profile of similarProfiles) {
        const weight = profile.similarity_score;
        totalWeight += weight;
        
        for (const adj of profile.style_adjectives) {
          styleFrequency.set(adj, (styleFrequency.get(adj) || 0) + weight);
        }
      }

      // Include own profile with high weight if exists
      if (ownProfile) {
        const ownWeight = 2.0; // Give own profile 2x weight
        totalWeight += ownWeight;
        
        for (const adj of ownProfile.style_adjectives) {
          styleFrequency.set(adj, (styleFrequency.get(adj) || 0) + ownWeight);
        }
      }

      // Get top style adjectives
      const sortedStyles = Array.from(styleFrequency.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([adj]) => adj);

      // Aggregate tone characteristics
      const toneAggregation: Record<string, any> = {};
      const toneFrequency = new Map<string, Map<string, number>>();

      for (const profile of similarProfiles) {
        const weight = profile.similarity_score;
        
        for (const [key, value] of Object.entries(profile.tone_preferences || {})) {
          if (!toneFrequency.has(key)) {
            toneFrequency.set(key, new Map());
          }
          const valueStr = String(value);
          toneFrequency.get(key)!.set(valueStr, (toneFrequency.get(key)!.get(valueStr) || 0) + weight);
        }
      }

      // Include own tone preferences
      if (ownProfile?.tone_preferences) {
        const ownWeight = 2.0;
        
        for (const [key, value] of Object.entries(ownProfile.tone_preferences)) {
          if (!toneFrequency.has(key)) {
            toneFrequency.set(key, new Map());
          }
          const valueStr = String(value);
          toneFrequency.get(key)!.set(valueStr, (toneFrequency.get(key)!.get(valueStr) || 0) + ownWeight);
        }
      }

      // Select most common value for each tone characteristic
      for (const [key, valueMap] of toneFrequency.entries()) {
        const sortedValues = Array.from(valueMap.entries()).sort((a, b) => b[1] - a[1]);
        if (sortedValues.length > 0 && sortedValues[0]) {
          toneAggregation[key] = sortedValues[0][0];
        }
      }

      // Calculate confidence based on number of similar profiles and average similarity
      const avgSimilarity = similarProfiles.reduce((sum, p) => sum + p.similarity_score, 0) / similarProfiles.length;
      const confidence = Math.min(1.0, (similarProfiles.length / 5) * avgSimilarity);

      const result: any = {
        similar_profiles: similarProfiles,
        aggregated_tone: {
          style_adjectives: sortedStyles,
          tone_characteristics: toneAggregation,
          confidence
        }
      };
      if (ownProfile) result.own_profile = ownProfile;
      return result;
    } catch (error) {
      console.error('Error in getTonePreferencesForEmail:', error);
      throw error;
    }
  }
}

// Re-export the existing MemoryService for backward compatibility
export { MemoryService } from './memory';