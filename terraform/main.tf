terraform {
  required_version = ">= 1.0"

  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.0"
    }
    vercel = {
      source  = "vercel/vercel"
      version = "~> 1.0"
    }
  }

  # Backend configuration for remote state in S3
  # Uncomment and configure when ready to use remote state
  # backend "s3" {
  #   bucket = "terraform-state-github-actions"
  #   key    = "apex-portfolio/terraform.tfstate"
  #   region = "us-east-1"
  #   
  #   # Enable state locking with DynamoDB
  #   dynamodb_table = "terraform-state-lock"
  #   encrypt        = true
  # }
}

# Provider configurations using environment variables
provider "github" {
  # Expects GITHUB_TOKEN environment variable
}

provider "vercel" {
  # Expects VERCEL_API_TOKEN environment variable
}

# Data source for current GitHub user
data "github_user" "current" {
  username = ""
}

# Data source for existing GitHub repository
data "github_repository" "apex_portfolio" {
  full_name = "${data.github_user.current.login}/apex-portfolio"
}

# Get existing Vercel project (since it's already created)
data "vercel_project" "apex_portfolio" {
  name = "apex-portfolio"
}

# Resource to manage GitHub repository settings
resource "github_repository" "apex_portfolio_settings" {
  name = data.github_repository.apex_portfolio.name
  
  has_issues         = true
  has_projects       = true
  has_wiki           = false
  allow_merge_commit = true
  allow_squash_merge = true
  allow_rebase_merge = true
  delete_branch_on_merge = true
  
  vulnerability_alerts = true
  
  lifecycle {
    prevent_destroy = true
  }
}

# GitHub Actions secrets
resource "github_actions_secret" "vercel_token" {
  repository      = data.github_repository.apex_portfolio.name
  secret_name     = "VERCEL_TOKEN"
  encrypted_value = var.vercel_token_encrypted
}

resource "github_actions_secret" "vercel_org_id" {
  repository      = data.github_repository.apex_portfolio.name
  secret_name     = "VERCEL_ORG_ID"
  plaintext_value = data.vercel_project.apex_portfolio.team_id
}

resource "github_actions_secret" "vercel_project_id" {
  repository      = data.github_repository.apex_portfolio.name
  secret_name     = "VERCEL_PROJECT_ID"
  plaintext_value = data.vercel_project.apex_portfolio.id
}

resource "github_actions_secret" "openrouter_api_key" {
  repository      = data.github_repository.apex_portfolio.name
  secret_name     = "OPENROUTER_API_KEY"
  encrypted_value = var.openrouter_api_key_encrypted
}

resource "github_actions_secret" "supabase_service_key" {
  repository      = data.github_repository.apex_portfolio.name
  secret_name     = "SUPABASE_SERVICE_KEY"
  encrypted_value = var.supabase_service_key_encrypted
}

resource "github_actions_secret" "next_public_supabase_url" {
  repository      = data.github_repository.apex_portfolio.name
  secret_name     = "NEXT_PUBLIC_SUPABASE_URL"
  plaintext_value = var.supabase_url
}