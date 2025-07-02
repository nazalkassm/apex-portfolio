-- Create link_checks table for storing individual link check results
CREATE TABLE IF NOT EXISTS link_checks (
  id BIGSERIAL PRIMARY KEY,
  check_id UUID NOT NULL,
  url TEXT NOT NULL,
  status_code INTEGER NOT NULL,
  is_valid BOOLEAN NOT NULL DEFAULT false,
  error_message TEXT,
  response_time_ms INTEGER NOT NULL,
  found_on_pages TEXT[] DEFAULT '{}',
  checked_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create index for querying by check_id
CREATE INDEX idx_link_checks_check_id ON link_checks(check_id);

-- Create index for querying broken links
CREATE INDEX idx_link_checks_is_valid ON link_checks(is_valid) WHERE is_valid = false;

-- Create index for querying by URL
CREATE INDEX idx_link_checks_url ON link_checks(url);

-- Create index for timestamp-based queries
CREATE INDEX idx_link_checks_checked_at ON link_checks(checked_at DESC);

-- Create link_check_summaries table for storing check run summaries
CREATE TABLE IF NOT EXISTS link_check_summaries (
  id BIGSERIAL PRIMARY KEY,
  check_id UUID NOT NULL UNIQUE,
  status TEXT NOT NULL CHECK (status IN ('success', 'issues_found', 'error')),
  total_links INTEGER NOT NULL DEFAULT 0,
  broken_links INTEGER NOT NULL DEFAULT 0,
  pages_checked INTEGER NOT NULL DEFAULT 0,
  page_errors INTEGER NOT NULL DEFAULT 0,
  duration_ms INTEGER NOT NULL,
  deployment_url TEXT NOT NULL,
  broken_link_urls TEXT[] DEFAULT '{}',
  error_message TEXT,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- Create index for querying summaries by timestamp
CREATE INDEX idx_link_check_summaries_timestamp ON link_check_summaries(timestamp DESC);

-- Create index for querying summaries by status
CREATE INDEX idx_link_check_summaries_status ON link_check_summaries(status);

-- Create a view for the most recent broken links
CREATE OR REPLACE VIEW recent_broken_links AS
SELECT 
  lc.url,
  lc.status_code,
  lc.error_message,
  lc.found_on_pages,
  lc.checked_at,
  lcs.deployment_url
FROM link_checks lc
JOIN link_check_summaries lcs ON lc.check_id = lcs.check_id
WHERE lc.is_valid = false
  AND lc.checked_at >= NOW() - INTERVAL '7 days'
ORDER BY lc.checked_at DESC;

-- Create a view for link check statistics
CREATE OR REPLACE VIEW link_check_stats AS
SELECT 
  DATE(timestamp) as check_date,
  COUNT(*) as total_checks,
  SUM(total_links) as total_links_checked,
  SUM(broken_links) as total_broken_links,
  AVG(duration_ms) as avg_duration_ms,
  MAX(duration_ms) as max_duration_ms,
  COUNT(CASE WHEN status = 'error' THEN 1 END) as failed_checks
FROM link_check_summaries
GROUP BY DATE(timestamp)
ORDER BY check_date DESC;

-- Function to get the latest link status for each unique URL
CREATE OR REPLACE FUNCTION get_latest_link_status()
RETURNS TABLE (
  url TEXT,
  status_code INTEGER,
  is_valid BOOLEAN,
  last_checked TIMESTAMP WITH TIME ZONE,
  check_count BIGINT,
  failure_count BIGINT
) AS $$
BEGIN
  RETURN QUERY
  WITH ranked_checks AS (
    SELECT 
      lc.url,
      lc.status_code,
      lc.is_valid,
      lc.checked_at,
      ROW_NUMBER() OVER (PARTITION BY lc.url ORDER BY lc.checked_at DESC) as rn
    FROM link_checks lc
  ),
  link_stats AS (
    SELECT 
      url,
      COUNT(*) as check_count,
      COUNT(CASE WHEN NOT is_valid THEN 1 END) as failure_count
    FROM link_checks
    GROUP BY url
  )
  SELECT 
    rc.url,
    rc.status_code,
    rc.is_valid,
    rc.checked_at as last_checked,
    ls.check_count,
    ls.failure_count
  FROM ranked_checks rc
  JOIN link_stats ls ON rc.url = ls.url
  WHERE rc.rn = 1
  ORDER BY ls.failure_count DESC, rc.checked_at DESC;
END;
$$ LANGUAGE plpgsql;

-- Function to clean up old link check data (keep last 30 days)
CREATE OR REPLACE FUNCTION cleanup_old_link_checks()
RETURNS void AS $$
BEGIN
  -- Delete old individual link checks
  DELETE FROM link_checks 
  WHERE checked_at < NOW() - INTERVAL '30 days';
  
  -- Delete old summaries
  DELETE FROM link_check_summaries 
  WHERE timestamp < NOW() - INTERVAL '30 days';
END;
$$ LANGUAGE plpgsql;

-- Create a scheduled job to clean up old data (requires pg_cron extension)
-- Uncomment if pg_cron is available
-- SELECT cron.schedule('cleanup-link-checks', '0 3 * * 0', 'SELECT cleanup_old_link_checks();');

-- Grant permissions (adjust based on your auth setup)
GRANT SELECT ON link_checks TO authenticated;
GRANT SELECT ON link_check_summaries TO authenticated;
GRANT SELECT ON recent_broken_links TO authenticated;
GRANT SELECT ON link_check_stats TO authenticated;

-- RLS policies (optional, uncomment if using RLS)
-- ALTER TABLE link_checks ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE link_check_summaries ENABLE ROW LEVEL SECURITY;

-- Create policy to allow authenticated users to read link checks
-- CREATE POLICY "Allow authenticated users to read link checks" ON link_checks
--   FOR SELECT TO authenticated USING (true);

-- CREATE POLICY "Allow authenticated users to read summaries" ON link_check_summaries
--   FOR SELECT TO authenticated USING (true);