#!/bin/bash

# AgentOps Webhook Configuration Script
# Sets up a webhook to monitor P95 latency and trigger rollback when > 20s for 3 minutes

set -euo pipefail

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Configuration
AGENTOPS_API_KEY="${AGENTOPS_API_KEY:-}"
AGENTOPS_API_URL="${AGENTOPS_API_URL:-https://api.agentops.ai/v1}"
WEBHOOK_URL="${WEBHOOK_URL:-}"
WEBHOOK_NAME="OpenRouter Auto-Rollback"
METRIC_NAME="request_latency_p95"
THRESHOLD_SECONDS=20
DURATION_MINUTES=3

# Validate environment variables
if [ -z "$AGENTOPS_API_KEY" ]; then
    echo -e "${RED}Error: AGENTOPS_API_KEY environment variable is not set${NC}"
    echo "Please set your AgentOps API key:"
    echo "  export AGENTOPS_API_KEY=your-api-key"
    exit 1
fi

if [ -z "$WEBHOOK_URL" ]; then
    echo -e "${RED}Error: WEBHOOK_URL environment variable is not set${NC}"
    echo "Please set your webhook URL:"
    echo "  export WEBHOOK_URL=https://your-app.com/api/rollback"
    exit 1
fi

echo -e "${YELLOW}Configuring AgentOps webhook...${NC}"
echo "  Webhook URL: $WEBHOOK_URL"
echo "  Metric: $METRIC_NAME > ${THRESHOLD_SECONDS}s"
echo "  Duration: ${DURATION_MINUTES} minutes"

# Create webhook configuration
WEBHOOK_CONFIG=$(cat <<EOF
{
  "name": "$WEBHOOK_NAME",
  "url": "$WEBHOOK_URL",
  "enabled": true,
  "events": ["alert.triggered"],
  "headers": {
    "Content-Type": "application/json",
    "X-AgentOps-Webhook": "true"
  },
  "secret": "$(openssl rand -hex 32)"
}
EOF
)

# Create alert rule configuration
ALERT_CONFIG=$(cat <<EOF
{
  "name": "High P95 Latency Alert",
  "description": "Triggers when P95 latency exceeds ${THRESHOLD_SECONDS}s for ${DURATION_MINUTES} minutes",
  "enabled": true,
  "metric": "$METRIC_NAME",
  "condition": {
    "operator": "greater_than",
    "threshold": $THRESHOLD_SECONDS,
    "duration_minutes": $DURATION_MINUTES,
    "aggregation": "p95"
  },
  "severity": "critical",
  "notification_channels": ["webhook:$WEBHOOK_NAME"]
}
EOF
)

# Function to make API calls
api_call() {
    local method=$1
    local endpoint=$2
    local data=$3
    
    response=$(curl -s -w "\n%{http_code}" -X "$method" \
        -H "Authorization: Bearer $AGENTOPS_API_KEY" \
        -H "Content-Type: application/json" \
        -d "$data" \
        "$AGENTOPS_API_URL$endpoint")
    
    http_code=$(echo "$response" | tail -1)
    body=$(echo "$response" | head -n -1)
    
    if [ "$http_code" -ge 200 ] && [ "$http_code" -lt 300 ]; then
        echo "$body"
        return 0
    else
        echo -e "${RED}API call failed with status $http_code${NC}" >&2
        echo "$body" >&2
        return 1
    fi
}

# Check if webhook already exists
echo -e "${YELLOW}Checking for existing webhook...${NC}"
existing_webhooks=$(api_call GET "/webhooks" "{}")
webhook_id=$(echo "$existing_webhooks" | jq -r ".webhooks[] | select(.name == \"$WEBHOOK_NAME\") | .id" 2>/dev/null || true)

if [ -n "$webhook_id" ]; then
    echo -e "${YELLOW}Updating existing webhook (ID: $webhook_id)...${NC}"
    webhook_response=$(api_call PUT "/webhooks/$webhook_id" "$WEBHOOK_CONFIG")
else
    echo -e "${YELLOW}Creating new webhook...${NC}"
    webhook_response=$(api_call POST "/webhooks" "$WEBHOOK_CONFIG")
    webhook_id=$(echo "$webhook_response" | jq -r '.id')
fi

if [ -z "$webhook_id" ]; then
    echo -e "${RED}Failed to create/update webhook${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Webhook configured successfully (ID: $webhook_id)${NC}"

# Check if alert rule already exists
echo -e "${YELLOW}Checking for existing alert rule...${NC}"
existing_alerts=$(api_call GET "/alerts" "{}")
alert_id=$(echo "$existing_alerts" | jq -r ".alerts[] | select(.name == \"High P95 Latency Alert\") | .id" 2>/dev/null || true)

if [ -n "$alert_id" ]; then
    echo -e "${YELLOW}Updating existing alert rule (ID: $alert_id)...${NC}"
    alert_response=$(api_call PUT "/alerts/$alert_id" "$ALERT_CONFIG")
else
    echo -e "${YELLOW}Creating new alert rule...${NC}"
    alert_response=$(api_call POST "/alerts" "$ALERT_CONFIG")
    alert_id=$(echo "$alert_response" | jq -r '.id')
fi

if [ -z "$alert_id" ]; then
    echo -e "${RED}Failed to create/update alert rule${NC}"
    exit 1
fi

echo -e "${GREEN}✓ Alert rule configured successfully (ID: $alert_id)${NC}"

# Display summary
echo -e "\n${GREEN}AgentOps webhook configuration complete!${NC}"
echo -e "  Webhook ID: $webhook_id"
echo -e "  Alert ID: $alert_id"
echo -e "  Monitoring: P95 latency > ${THRESHOLD_SECONDS}s for ${DURATION_MINUTES} minutes"
echo -e "  Action: POST to $WEBHOOK_URL"

# Test webhook (optional)
if [ "${TEST_WEBHOOK:-false}" = "true" ]; then
    echo -e "\n${YELLOW}Testing webhook...${NC}"
    test_payload=$(cat <<EOF
{
  "event": "alert.triggered",
  "alert": {
    "id": "$alert_id",
    "name": "High P95 Latency Alert",
    "metric": "$METRIC_NAME",
    "value": 25.3,
    "threshold": $THRESHOLD_SECONDS,
    "timestamp": "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
  },
  "test": true
}
EOF
)
    
    test_response=$(curl -s -w "\n%{http_code}" -X POST \
        -H "Content-Type: application/json" \
        -H "X-AgentOps-Webhook: true" \
        -d "$test_payload" \
        "$WEBHOOK_URL")
    
    test_http_code=$(echo "$test_response" | tail -1)
    test_body=$(echo "$test_response" | head -n -1)
    
    if [ "$test_http_code" -eq 200 ]; then
        echo -e "${GREEN}✓ Webhook test successful${NC}"
        echo "$test_body"
    else
        echo -e "${RED}✗ Webhook test failed with status $test_http_code${NC}"
        echo "$test_body"
    fi
fi

echo -e "\n${YELLOW}To test the webhook manually, run:${NC}"
echo "export TEST_WEBHOOK=true && $0"