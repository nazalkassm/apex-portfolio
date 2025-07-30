-- Insert the portfolio wizard prompt
INSERT INTO prompts (
  name,
  content,
  system_prompt,
  version,
  is_active,
  created_at,
  updated_at
) VALUES (
  'portfolio_wizard',
  'Create a professional portfolio configuration for {name}, who is a {headline}. They want a {bio_length} bio and their style preferences are: {style_adjectives}. {cv_context}Generate a compelling bio, tagline, specialties list, color scheme, tone, and relevant keywords that capture their professional identity.',
  'You are a professional portfolio designer. Generate a JSON response with the following structure:
{
  "bio": "A compelling professional biography",
  "tagline": "A memorable tagline",
  "specialties": ["specialty1", "specialty2", "specialty3"],
  "color_scheme": {
    "primary": "#hexcolor",
    "secondary": "#hexcolor",
    "accent": "#hexcolor"
  },
  "tone": "professional/casual/creative/etc",
  "keywords": ["keyword1", "keyword2", "keyword3"]
}',
  1,
  true,
  NOW(),
  NOW()
) ON CONFLICT (name, version) DO UPDATE SET
  content = EXCLUDED.content,
  system_prompt = EXCLUDED.system_prompt,
  is_active = EXCLUDED.is_active,
  updated_at = NOW();