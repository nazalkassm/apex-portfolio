output "portfolio_url" {
  description = "The Vercel URL for the portfolio"
  value       = "https://${vercel_project.customer_site.name}.vercel.app"
}

output "github_repo" {
  description = "GitHub repository URL"
  value       = github_repository.customer_portfolio.html_url
}

output "vercel_project_id" {
  description = "Vercel project ID"
  value       = vercel_project.customer_site.id
}

output "supabase_project_id" {
  description = "Supabase project ID"
  value       = supabase_project.customer_db.id
}

output "supabase_url" {
  description = "Supabase API URL"
  value       = supabase_project.customer_db.api_url
}

output "supabase_anon_key" {
  description = "Supabase anonymous key (public)"
  value       = supabase_project.customer_db.anon_key
}

output "infrastructure_cost" {
  description = "Estimated monthly cost"
  value = {
    supabase = "$0 (free tier)"
    vercel   = "$0 (hobby plan)"
    github   = "$0 (public repo)"
    total    = "$0/month"
  }
}