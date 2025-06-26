#!/bin/bash

# Script to provision a new customer portfolio using Terraform

set -e

echo "Customer Portfolio Provisioning"
echo "=============================="
echo ""

# Get customer details
read -p "Customer ID: " customer_id
read -p "Username (lowercase, no spaces): " username
read -p "Full Name: " name
read -p "Email: " email
read -p "Custom Domain (optional): " domain

# Validate username
if [[ ! "$username" =~ ^[a-z0-9-]+$ ]]; then
    echo "Error: Username must contain only lowercase letters, numbers, and hyphens"
    exit 1
fi

# Create customer JSON
cat > terraform/saas-platform/customers-temp.json << EOF
[
  {
    "id": "$customer_id",
    "username": "$username",
    "name": "$name",
    "email": "$email"$([ -n "$domain" ] && echo ",
    \"custom_domain\": \"$domain\"" || echo "")
  }
]
EOF

echo ""
echo "Provisioning infrastructure for $name..."
echo ""

cd terraform/saas-platform

# Initialize if needed
if [ ! -d ".terraform" ]; then
    terraform init
fi

# Create the infrastructure
terraform apply -auto-approve \
  -var="customer_file=customers-temp.json" \
  -target="module.customer_portfolio[\"$customer_id\"]"

# Get the outputs
echo ""
echo "✅ Customer portfolio provisioned!"
echo ""
echo "Details:"
terraform output -json | jq ".customer_portfolios.value[\"$customer_id\"]"

# Clean up temp file
rm customers-temp.json

echo ""
echo "Next steps:"
echo "1. Send welcome email to $email"
echo "2. Customer can access their portfolio at the URL above"
echo "3. They can customize it through your platform"