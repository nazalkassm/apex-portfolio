import { createClient } from '@supabase/supabase-js';
import axios from 'axios';

interface UserEmbedding {
  user_id: string;
  embedding: number[];
  updated_at: string;
}

interface SimilarUser {
  user_id: string;
  distance: number;
  embedding: number[];
}

export class MemoryService {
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
   * Save or update user embedding based on their profile data
   */
  async saveUserEmbedding(
    userId: string,
    profileData: {
      name: string;
      headline: string;
      bio_length: string;
      style_adjectives: string[];
      gpt_response?: any;
    }
  ): Promise<void> {
    try {
      // Create text representation of user profile for embedding
      const profileText = `
        Name: ${profileData.name}
        Headline: ${profileData.headline}
        Bio Length: ${profileData.bio_length}
        Style: ${profileData.style_adjectives.join(', ')}
        ${profileData.gpt_response?.bio ? `Bio: ${profileData.gpt_response.bio}` : ''}
        ${profileData.gpt_response?.specialties ? `Specialties: ${profileData.gpt_response.specialties.join(', ')}` : ''}
        ${profileData.gpt_response?.keywords ? `Keywords: ${profileData.gpt_response.keywords.join(', ')}` : ''}
      `.trim();

      // Generate embedding
      const embedding = await this.generateEmbedding(profileText);

      // Upsert embedding in database
      const { error } = await this.supabase
        .from('user_embeddings')
        .upsert({
          user_id: userId,
          embedding: embedding,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId);

      if (error) {
        console.error('Failed to save user embedding:', error);
        throw new Error('Failed to save user embedding');
      }
    } catch (error) {
      console.error('Error in saveUserEmbedding:', error);
      throw error;
    }
  }

  /**
   * Get similar users based on embedding distance
   */
  async getSimilarUsers(
    userId: string,
    maxDistance: number = 0.4,
    limit: number = 5
  ): Promise<SimilarUser[]> {
    try {
      // First get the current user's embedding
      const { data: currentUser, error: fetchError } = await this.supabase
        .from('user_embeddings')
        .select('embedding')
        .eq('user_id', userId)
        .single();

      if (fetchError || !currentUser) {
        throw new Error('User embedding not found');
      }

      // Query similar users using pgvector
      const { data, error } = await this.supabase.rpc('get_similar_users', {
        query_embedding: currentUser.embedding,
        match_threshold: maxDistance,
        match_count: limit,
        exclude_user_id: userId,
      });

      if (error) {
        console.error('Failed to get similar users:', error);
        throw new Error('Failed to get similar users');
      }

      return data || [];
    } catch (error) {
      console.error('Error in getSimilarUsers:', error);
      throw error;
    }
  }

  /**
   * Get similar users by profile text (without existing embedding)
   */
  async getSimilarUsersByText(
    profileText: string,
    maxDistance: number = 0.4,
    limit: number = 5
  ): Promise<SimilarUser[]> {
    try {
      // Generate embedding for the text
      const embedding = await this.generateEmbedding(profileText);

      // Query similar users using pgvector
      const { data, error } = await this.supabase.rpc('get_similar_users', {
        query_embedding: embedding,
        match_threshold: maxDistance,
        match_count: limit,
      });

      if (error) {
        console.error('Failed to get similar users:', error);
        throw new Error('Failed to get similar users');
      }

      return data || [];
    } catch (error) {
      console.error('Error in getSimilarUsersByText:', error);
      throw error;
    }
  }
}

// Create Supabase function for similarity search
export const GET_SIMILAR_USERS_FUNCTION = `
CREATE OR REPLACE FUNCTION get_similar_users(
  query_embedding vector(1536),
  match_threshold float,
  match_count int,
  exclude_user_id uuid DEFAULT NULL
)
RETURNS TABLE (
  user_id uuid,
  distance float,
  embedding vector(1536)
)
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT 
    ue.user_id,
    ue.embedding <-> query_embedding AS distance,
    ue.embedding
  FROM user_embeddings ue
  WHERE 
    ue.embedding <-> query_embedding <= match_threshold
    AND (exclude_user_id IS NULL OR ue.user_id != exclude_user_id)
  ORDER BY ue.embedding <-> query_embedding
  LIMIT match_count;
END;
$$;
`;