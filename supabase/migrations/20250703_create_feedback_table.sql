-- Create feedback table for TRACE-style RLHF loop
CREATE TABLE IF NOT EXISTS public.feedback (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  section_id TEXT NOT NULL,
  section_type TEXT NOT NULL CHECK (section_type IN ('portfolio', 'template', 'wizard', 'other')),
  rating TEXT NOT NULL CHECK (rating IN ('helpful', 'not-helpful')),
  user_id UUID REFERENCES auth.users(id),
  metadata JSONB DEFAULT '{}',
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for efficient querying
CREATE INDEX idx_feedback_section ON public.feedback(section_id, section_type);
CREATE INDEX idx_feedback_rating ON public.feedback(rating);
CREATE INDEX idx_feedback_created_at ON public.feedback(created_at DESC);
CREATE INDEX idx_feedback_user_id ON public.feedback(user_id);

-- Enable Row Level Security
ALTER TABLE public.feedback ENABLE ROW LEVEL SECURITY;

-- Create policies
-- Allow anyone to insert feedback
CREATE POLICY "Anyone can insert feedback" ON public.feedback
  FOR INSERT
  WITH CHECK (true);

-- Allow service role to select all feedback
CREATE POLICY "Service role can select all feedback" ON public.feedback
  FOR SELECT
  USING (auth.role() = 'service_role');

-- Allow users to view their own feedback
CREATE POLICY "Users can view own feedback" ON public.feedback
  FOR SELECT
  USING (auth.uid() = user_id);

-- Grant permissions
GRANT INSERT ON public.feedback TO anon;
GRANT INSERT ON public.feedback TO authenticated;
GRANT SELECT ON public.feedback TO service_role;

-- Add table comment
COMMENT ON TABLE public.feedback IS 'Stores user feedback for TRACE-style RLHF fine-tuning';