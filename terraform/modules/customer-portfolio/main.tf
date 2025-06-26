# Module to create a complete portfolio infrastructure for a customer

terraform {
  required_providers {
    github = {
      source  = "integrations/github"
      version = "~> 6.0"
    }
    supabase = {
      source  = "supabase/supabase"
      version = "~> 1.0"
    }
    vercel = {
      source  = "vercel/vercel"
      version = "~> 1.0"
    }
  }
}

# Create GitHub repository from template
resource "github_repository" "customer_portfolio" {
  name         = "${var.customer_username}-portfolio"
  description  = "Portfolio website for ${var.customer_name}"
  visibility   = "private"
  
  template {
    owner      = var.template_owner
    repository = var.template_repo
  }
  
  # Enable features
  has_issues   = true
  has_projects = false
  has_wiki     = false
  
  # Auto-delete branches after merge
  delete_branch_on_merge = true
}

# Create Supabase project for customer data
resource "supabase_project" "customer_db" {
  name              = "${var.customer_username}-portfolio"
  organization_id   = var.supabase_org_id
  region           = var.supabase_region
  database_password = random_password.db_password.result
  
  # Use free tier by default
  plan = "free"
}

# Generate secure database password
resource "random_password" "db_password" {
  length  = 32
  special = true
}

# Create Vercel project
resource "vercel_project" "customer_site" {
  name      = "${var.customer_username}-portfolio"
  framework = "nextjs"
  
  git_repository = {
    type = "github"
    repo = github_repository.customer_portfolio.full_name
  }
  
  # Environment variables
  environment = [
    {
      target = ["production", "preview"]
      key    = "NEXT_PUBLIC_SUPABASE_URL"
      value  = supabase_project.customer_db.api_url
    },
    {
      target = ["production", "preview"]
      key    = "NEXT_PUBLIC_SUPABASE_ANON_KEY"
      value  = supabase_project.customer_db.anon_key
    },
    {
      target = ["production"]
      key    = "SUPABASE_SERVICE_KEY"
      value  = supabase_project.customer_db.service_role_key
    },
    {
      target = ["production", "preview"]
      key    = "CUSTOMER_ID"
      value  = var.customer_id
    }
  ]
  
  # Build settings
  build_command    = "pnpm build"
  output_directory = ".next"
  install_command  = "pnpm install"
}

# Add custom domain if provided
resource "vercel_project_domain" "custom" {
  count = var.custom_domain != "" ? 1 : 0
  
  project_id = vercel_project.customer_site.id
  domain     = var.custom_domain
}

# Store customer metadata in your main database
resource "null_resource" "register_customer" {
  triggers = {
    customer_id = var.customer_id
  }
  
  provisioner "local-exec" {
    command = <<-EOT
      curl -X POST ${var.api_endpoint}/customers/register \
        -H "Authorization: Bearer ${var.api_key}" \
        -H "Content-Type: application/json" \
        -d '{
          "customer_id": "${var.customer_id}",
          "github_repo": "${github_repository.customer_portfolio.full_name}",
          "vercel_project_id": "${vercel_project.customer_site.id}",
          "vercel_url": "${vercel_project.customer_site.production_domain}",
          "supabase_project_id": "${supabase_project.customer_db.id}",
          "supabase_url": "${supabase_project.customer_db.api_url}"
        }'
    EOT
  }
}