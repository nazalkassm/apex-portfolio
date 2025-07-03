import { tool } from '@langchain/core/tools';
import { z } from 'zod';
import { MemoryService } from '@apex-portfolio/shared';

// Initialize memory service
const memoryService = new MemoryService(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_KEY!,
  process.env.OPENROUTER_API_KEY!
);

export const getSimilarUsersMemoryTool = tool(
  async ({ userId, maxDistance = 0.4, limit = 5 }) => {
    try {
      const similarUsers = await memoryService.getSimilarUsers(
        userId,
        maxDistance,
        limit
      );

      return {
        success: true,
        similarUsers: similarUsers.map(user => ({
          userId: user.user_id,
          distance: user.distance,
          // Don't return the full embedding to save tokens
        })),
        message: `Found ${similarUsers.length} similar users`
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        similarUsers: []
      };
    }
  },
  {
    name: 'get_similar_users_memory',
    description: 'Get similar users based on profile embeddings for personalization',
    schema: z.object({
      userId: z.string().describe('The user ID to find similar users for'),
      maxDistance: z.number().optional().describe('Maximum distance threshold (0-1, default 0.4)'),
      limit: z.number().optional().describe('Maximum number of similar users to return (default 5)')
    })
  }
);

export const getSimilarUsersByTextMemoryTool = tool(
  async ({ profileText, maxDistance = 0.4, limit = 5 }) => {
    try {
      const similarUsers = await memoryService.getSimilarUsersByText(
        profileText,
        maxDistance,
        limit
      );

      return {
        success: true,
        similarUsers: similarUsers.map(user => ({
          userId: user.user_id,
          distance: user.distance,
        })),
        message: `Found ${similarUsers.length} similar users based on profile text`
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        similarUsers: []
      };
    }
  },
  {
    name: 'get_similar_users_by_text_memory',
    description: 'Get similar users based on profile text for personalization',
    schema: z.object({
      profileText: z.string().describe('The profile text to find similar users for'),
      maxDistance: z.number().optional().describe('Maximum distance threshold (0-1, default 0.4)'),
      limit: z.number().optional().describe('Maximum number of similar users to return (default 5)')
    })
  }
);

// Tool to query similar profiles and get their data from wizard_inputs
export const getSimilarProfilesDataTool = tool(
  async ({ userId, maxDistance = 0.4, limit = 5 }) => {
    try {
      const similarUsers = await memoryService.getSimilarUsers(
        userId,
        maxDistance,
        limit
      );

      if (similarUsers.length === 0) {
        return {
          success: true,
          profiles: [],
          message: 'No similar profiles found'
        };
      }

      // Get profile data for similar users from wizard_inputs
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.SUPABASE_SERVICE_KEY!
      );

      const userIds = similarUsers.map(u => u.user_id);
      const { data: profiles, error } = await supabase
        .from('wizard_inputs')
        .select('job_id, name, headline, bio_length, style_adjectives, gpt_response')
        .in('job_id', userIds)
        .order('created_at', { ascending: false });

      if (error) {
        throw new Error(`Failed to fetch profile data: ${error.message}`);
      }

      // Combine with distance information
      const profilesWithDistance = profiles?.map(profile => {
        const similarity = similarUsers.find(u => u.user_id === profile.job_id);
        return {
          ...profile,
          distance: similarity?.distance || 0,
          similarity_score: similarity ? (1 - similarity.distance) : 0
        };
      }) || [];

      return {
        success: true,
        profiles: profilesWithDistance,
        message: `Found ${profilesWithDistance.length} similar profiles with data`
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        profiles: []
      };
    }
  },
  {
    name: 'get_similar_profiles_data',
    description: 'Get similar user profiles with their full data for personalization insights',
    schema: z.object({
      userId: z.string().describe('The user ID to find similar profiles for'),
      maxDistance: z.number().optional().describe('Maximum distance threshold (0-1, default 0.4)'),
      limit: z.number().optional().describe('Maximum number of similar profiles to return (default 5)')
    })
  }
);