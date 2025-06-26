# Main configuration for managing multiple customer portfolios

terraform {
  required_version = ">= 1.0"
  
  backend "s3" {
    bucket         = "apex-portfolio-terraform-state"
    key            = "customers/terraform.tfstate"
    region         = "us-east-1"
    dynamodb_table = "terraform-state-lock"
    encrypt        = true
  }
}

# Load customer data from JSON file or API
locals {
  customers = jsondecode(file("${path.module}/customers.json"))
}

# Create portfolio infrastructure for each customer
module "customer_portfolio" {
  source = "../modules/customer-portfolio"
  
  for_each = { for c in local.customers : c.id => c }
  
  customer_id       = each.value.id
  customer_username = each.value.username
  customer_name     = each.value.name
  customer_email    = each.value.email
  custom_domain     = try(each.value.custom_domain, "")
  
  # Platform configuration
  supabase_org_id = var.supabase_org_id
  api_endpoint    = var.api_endpoint
  api_key         = var.api_key
}

# Output all customer portfolios
output "customer_portfolios" {
  value = {
    for id, portfolio in module.customer_portfolio : id => {
      url              = portfolio.portfolio_url
      github_repo      = portfolio.github_repo
      vercel_project   = portfolio.vercel_project_id
      supabase_project = portfolio.supabase_project_id
    }
  }
}