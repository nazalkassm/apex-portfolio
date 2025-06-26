variable "vercel_token_encrypted" {
  description = "Encrypted Vercel API token for GitHub Actions"
  type        = string
  sensitive   = true
}

variable "openrouter_api_key_encrypted" {
  description = "Encrypted OpenRouter API key"
  type        = string
  sensitive   = true
}

variable "supabase_service_key_encrypted" {
  description = "Encrypted Supabase service key"
  type        = string
  sensitive   = true
}

variable "supabase_url" {
  description = "Supabase project URL"
  type        = string
}

# Optional variables for S3 backend
variable "terraform_state_bucket" {
  description = "S3 bucket for Terraform state"
  type        = string
  default     = "terraform-state-github-actions"
}

variable "terraform_state_region" {
  description = "AWS region for Terraform state bucket"
  type        = string
  default     = "us-east-1"
}

variable "terraform_state_dynamodb_table" {
  description = "DynamoDB table for Terraform state locking"
  type        = string
  default     = "terraform-state-lock"
}