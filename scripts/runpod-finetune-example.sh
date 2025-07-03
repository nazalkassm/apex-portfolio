#!/bin/bash

# RunPod REST API Fine-tuning Example
# This script demonstrates how to launch a fine-tune job on RunPod

# Configuration
RUNPOD_API_KEY="${RUNPOD_API_KEY}"
RUNPOD_ENDPOINT_ID="${RUNPOD_ENDPOINT_ID}"
DATASET_URL="https://your-storage.com/trace_dataset.json"
WEBHOOK_URL="${WEBHOOK_URL:-https://your-app.com/api/webhooks/runpod}"

# Function to trigger fine-tune job
trigger_finetune() {
  local response=$(curl -s -X POST "https://api.runpod.ai/v2/${RUNPOD_ENDPOINT_ID}/run" \
    -H "Authorization: Bearer ${RUNPOD_API_KEY}" \
    -H "Content-Type: application/json" \
    -d '{
      "input": {
        "job_type": "finetune",
        "dataset_url": "'"${DATASET_URL}"'",
        "base_model": "meta-llama/Llama-2-7b-hf",
        "training_args": {
          "num_epochs": 3,
          "batch_size": 4,
          "learning_rate": 2e-5,
          "warmup_steps": 100,
          "gradient_accumulation_steps": 8,
          "fp16": true,
          "gradient_checkpointing": true,
          "save_steps": 500,
          "eval_steps": 100,
          "logging_steps": 10,
          "output_dir": "/workspace/output",
          "save_total_limit": 3,
          "load_best_model_at_end": true,
          "metric_for_best_model": "eval_loss",
          "greater_is_better": false
        },
        "lora_config": {
          "r": 16,
          "lora_alpha": 32,
          "target_modules": ["q_proj", "v_proj", "k_proj", "o_proj"],
          "lora_dropout": 0.1,
          "bias": "none",
          "task_type": "CAUSAL_LM"
        },
        "output_bucket": "s3://apex-portfolio-models/trace-adapters",
        "callback_url": "'"${WEBHOOK_URL}"'"
      }
    }')
  
  echo "$response"
  
  # Extract job ID
  job_id=$(echo "$response" | jq -r '.id')
  echo "Job ID: $job_id"
  
  # Save job info
  echo "$response" > "runpod_job_${job_id}.json"
}

# Function to check job status
check_job_status() {
  local job_id=$1
  
  curl -s -X GET "https://api.runpod.ai/v2/${RUNPOD_ENDPOINT_ID}/status/${job_id}" \
    -H "Authorization: Bearer ${RUNPOD_API_KEY}"
}

# Function to download fine-tuned model
download_model() {
  local job_id=$1
  local output_dir="./models/trace-adapters/${job_id}"
  
  mkdir -p "$output_dir"
  
  # Get job result
  local result=$(curl -s -X GET "https://api.runpod.ai/v2/${RUNPOD_ENDPOINT_ID}/status/${job_id}" \
    -H "Authorization: Bearer ${RUNPOD_API_KEY}")
  
  local model_url=$(echo "$result" | jq -r '.output.model_url')
  
  if [ "$model_url" != "null" ]; then
    echo "Downloading model from: $model_url"
    wget -O "$output_dir/adapter_model.bin" "$model_url"
    
    # Save metadata
    echo '{
      "job_id": "'"$job_id"'",
      "base_model": "meta-llama/Llama-2-7b-hf",
      "trained_at": "'"$(date -u +%Y-%m-%dT%H:%M:%SZ)"'",
      "training_args": {
        "num_epochs": 3,
        "batch_size": 4,
        "learning_rate": 2e-5
      }
    }' > "$output_dir/metadata.json"
    
    echo "Model downloaded to: $output_dir"
  else
    echo "Model URL not available yet"
  fi
}

# Main execution
case "${1}" in
  "trigger")
    trigger_finetune
    ;;
  "status")
    if [ -z "$2" ]; then
      echo "Usage: $0 status <job_id>"
      exit 1
    fi
    check_job_status "$2"
    ;;
  "download")
    if [ -z "$2" ]; then
      echo "Usage: $0 download <job_id>"
      exit 1
    fi
    download_model "$2"
    ;;
  *)
    echo "Usage: $0 {trigger|status|download} [job_id]"
    echo ""
    echo "Examples:"
    echo "  $0 trigger                  # Start a new fine-tuning job"
    echo "  $0 status <job_id>          # Check job status"
    echo "  $0 download <job_id>        # Download completed model"
    exit 1
    ;;
esac