# Customer information
variable "customer_id" {
  description = "Unique customer ID"
  type        = string
}

variable "customer_username" {
  description = "Customer's username (used for resource naming)"
  type        = string
  
  validation {
    condition     = can(regex("^[a-z0-9-]+$", var.customer_username))
    error_message = "Username must contain only lowercase letters, numbers, and hyphens"
  }
}

variable "customer_name" {
  description = "Customer's display name"
  type        = string
}

variable "customer_email" {
  description = "Customer's email"
  type        = string
}

# Template repository
variable "template_owner" {
  description = "Owner of the template repository"
  type        = string
  default     = "nazalkassm"
}

variable "template_repo" {
  description = "Template repository name"
  type        = string
  default     = "portfolio-template"
}

# Supabase configuration
variable "supabase_org_id" {
  description = "Supabase organization ID"
  type        = string
}

variable "supabase_region" {
  description = "Supabase region"
  type        = string
  default     = "us-east-1"
}

# Optional custom domain
variable "custom_domain" {
  description = "Custom domain for the portfolio"
  type        = string
  default     = ""
}

# API configuration for callback
variable "api_endpoint" {
  description = "Your SaaS API endpoint"
  type        = string
}

variable "api_key" {
  description = "API key for callbacks"
  type        = string
  sensitive   = true
}