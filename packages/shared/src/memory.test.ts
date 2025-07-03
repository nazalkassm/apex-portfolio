import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import { MemoryService } from './memory';

// Test environment variables
const TEST_SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://test.supabase.co';
const TEST_SUPABASE_KEY = process.env.SUPABASE_SERVICE_KEY || 'test-key';
const TEST_OPENROUTER_KEY = process.env.OPENROUTER_API_KEY || 'test-key';

describe('MemoryService', () => {
  let memoryService: MemoryService;
  let supabase: any;
  let testUserId1: string;
  let testUserId2: string;

  beforeAll(async () => {
    // Initialize services
    memoryService = new MemoryService(
      TEST_SUPABASE_URL,
      TEST_SUPABASE_KEY,
      TEST_OPENROUTER_KEY
    );

    supabase = createClient(TEST_SUPABASE_URL, TEST_SUPABASE_KEY);

    // Generate test user IDs
    testUserId1 = crypto.randomUUID();
    testUserId2 = crypto.randomUUID();

    // Clean up any existing test data
    await supabase
      .from('user_embeddings')
      .delete()
      .in('user_id', [testUserId1, testUserId2]);
  });

  afterAll(async () => {
    // Clean up test data
    await supabase
      .from('user_embeddings')
      .delete()
      .in('user_id', [testUserId1, testUserId2]);
  });

  describe('saveUserEmbedding', () => {
    it('should save user embedding for a new profile', async () => {
      const profileData = {
        name: 'Test User 1',
        headline: 'Senior Full Stack Developer',
        bio_length: 'medium' as const,
        style_adjectives: ['modern', 'professional'],
        gpt_response: {
          bio: 'Experienced developer with a passion for clean code',
          specialties: ['React', 'Node.js', 'TypeScript'],
          keywords: ['full stack', 'web development', 'software engineer']
        }
      };

      // Save embedding
      await memoryService.saveUserEmbedding(testUserId1, profileData);

      // Verify it was saved
      const { data, error } = await supabase
        .from('user_embeddings')
        .select('user_id, embedding')
        .eq('user_id', testUserId1)
        .single();

      expect(error).toBeNull();
      expect(data).toBeDefined();
      expect(data.user_id).toBe(testUserId1);
      expect(Array.isArray(data.embedding)).toBe(true);
      expect(data.embedding.length).toBe(1536);
    });

    it('should update existing user embedding', async () => {
      const initialProfile = {
        name: 'Test User 2',
        headline: 'Junior Developer',
        bio_length: 'short' as const,
        style_adjectives: ['simple'],
      };

      const updatedProfile = {
        name: 'Test User 2',
        headline: 'Senior Developer',
        bio_length: 'long' as const,
        style_adjectives: ['professional', 'innovative'],
      };

      // Save initial embedding
      await memoryService.saveUserEmbedding(testUserId2, initialProfile);

      // Update embedding
      await memoryService.saveUserEmbedding(testUserId2, updatedProfile);

      // Verify only one record exists
      const { data, error } = await supabase
        .from('user_embeddings')
        .select('user_id')
        .eq('user_id', testUserId2);

      expect(error).toBeNull();
      expect(data.length).toBe(1);
    });
  });

  describe('getSimilarUsers', () => {
    beforeAll(async () => {
      // Seed two test users with different profiles
      const user1Profile = {
        name: 'Alice Developer',
        headline: 'React Specialist | Frontend Expert',
        bio_length: 'medium' as const,
        style_adjectives: ['modern', 'minimalist', 'creative'],
      };

      const user2Profile = {
        name: 'Bob Engineer',
        headline: 'React Developer | UI/UX Enthusiast',
        bio_length: 'medium' as const,
        style_adjectives: ['modern', 'clean', 'innovative'],
      };

      await memoryService.saveUserEmbedding(testUserId1, user1Profile);
      await memoryService.saveUserEmbedding(testUserId2, user2Profile);
    });

    it('should find similar users within distance threshold', async () => {
      const similarUsers = await memoryService.getSimilarUsers(
        testUserId1,
        0.4,
        5
      );

      // Since both users have React/Frontend in their profiles, they should be similar
      expect(Array.isArray(similarUsers)).toBe(true);
      
      // Check if testUserId2 is in the results
      const foundUser2 = similarUsers.find(u => u.user_id === testUserId2);
      if (foundUser2) {
        expect(foundUser2.distance).toBeLessThanOrEqual(0.4);
        expect(foundUser2.distance).toBeGreaterThan(0);
      }
    });

    it('should not include the querying user in results', async () => {
      const similarUsers = await memoryService.getSimilarUsers(
        testUserId1,
        0.4,
        5
      );

      // testUserId1 should not be in its own similar users
      const foundSelf = similarUsers.find(u => u.user_id === testUserId1);
      expect(foundSelf).toBeUndefined();
    });

    it('should respect the limit parameter', async () => {
      const similarUsers = await memoryService.getSimilarUsers(
        testUserId1,
        1.0, // High threshold to include all
        1    // Limit to 1 result
      );

      expect(similarUsers.length).toBeLessThanOrEqual(1);
    });
  });

  describe('getSimilarUsersByText', () => {
    it('should find similar users based on text profile', async () => {
      const profileText = 'React Developer specializing in modern web applications';
      
      const similarUsers = await memoryService.getSimilarUsersByText(
        profileText,
        0.5,
        5
      );

      expect(Array.isArray(similarUsers)).toBe(true);
      
      // Should find users with React/web development profiles
      similarUsers.forEach(user => {
        expect(user.distance).toBeLessThanOrEqual(0.5);
        expect(user.user_id).toBeDefined();
      });
    });

    it('should return empty array when no similar users exist', async () => {
      const profileText = 'Underwater basket weaving expert specializing in ancient techniques';
      
      const similarUsers = await memoryService.getSimilarUsersByText(
        profileText,
        0.1, // Very strict threshold
        5
      );

      expect(Array.isArray(similarUsers)).toBe(true);
      expect(similarUsers.length).toBe(0);
    });
  });
});