export interface LinkCheck {
  id: number;
  check_id: string;
  url: string;
  status_code: number;
  is_valid: boolean;
  error_message?: string | null;
  response_time_ms: number;
  found_on_pages: string[];
  checked_at: string;
  created_at: string;
}

export interface LinkCheckSummary {
  id: number;
  check_id: string;
  status: 'success' | 'issues_found' | 'error';
  total_links: number;
  broken_links: number;
  pages_checked: number;
  page_errors: number;
  duration_ms: number;
  deployment_url: string;
  broken_link_urls: string[];
  error_message?: string | null;
  timestamp: string;
  created_at: string;
}

export interface RecentBrokenLink {
  url: string;
  status_code: number;
  error_message?: string | null;
  found_on_pages: string[];
  checked_at: string;
  deployment_url: string;
}

export interface LinkCheckStats {
  check_date: string;
  total_checks: number;
  total_links_checked: number;
  total_broken_links: number;
  avg_duration_ms: number;
  max_duration_ms: number;
  failed_checks: number;
}

export interface LatestLinkStatus {
  url: string;
  status_code: number;
  is_valid: boolean;
  last_checked: string;
  check_count: number;
  failure_count: number;
}