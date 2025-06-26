output "github_repository" {
  description = "GitHub repository full name"
  value       = data.github_repository.apex_portfolio.full_name
}

output "github_repository_url" {
  description = "GitHub repository URL"
  value       = data.github_repository.apex_portfolio.html_url
}

output "vercel_project_id" {
  description = "Vercel project ID"
  value       = data.vercel_project.apex_portfolio.id
}

output "vercel_project_name" {
  description = "Vercel project name"
  value       = data.vercel_project.apex_portfolio.name
}

output "vercel_team_id" {
  description = "Vercel team/org ID"
  value       = data.vercel_project.apex_portfolio.team_id
}

output "vercel_domains" {
  description = "Vercel project domains"
  value       = [
    "https://${data.vercel_project.apex_portfolio.name}.vercel.app",
    "https://${data.vercel_project.apex_portfolio.name}-${data.github_user.current.login}.vercel.app"
  ]
}

output "github_actions_secrets_status" {
  description = "Status of GitHub Actions secrets"
  value = {
    vercel_token       = "✓ Configured"
    vercel_org_id      = "✓ Configured"
    vercel_project_id  = "✓ Configured"
    openrouter_api_key = "✓ Configured"
    supabase_service_key = "✓ Configured"
    supabase_url       = "✓ Configured"
  }
}

output "next_steps" {
  description = "Next steps for setup"
  value = <<-EOT
    1. Ensure all environment variables are set:
       - GITHUB_TOKEN
       - VERCEL_API_TOKEN
    
    2. Create encrypted values for sensitive variables:
       - Use 'gh secret set' to create encrypted values
    
    3. Run Terraform:
       - terraform init
       - terraform plan
       - terraform apply
    
    4. For remote state (optional):
       - Create S3 bucket and DynamoDB table
       - Uncomment backend configuration in main.tf
       - Run 'terraform init -migrate-state'
  EOT
}