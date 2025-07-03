#!/bin/bash
set -euo pipefail

# Edge-Sync Script for Apex Portfolio
# Syncs production data to on-premise instances via Tailscale

# Configuration
PRODUCTION_HOST="${PRODUCTION_SUPABASE_URL:-https://api.apex-portfolio.com}"
LOCAL_DB_CONTAINER="${LOCAL_DB_CONTAINER:-apex-portfolio-db-1}"
SYNC_DIR="/data/sync"
BACKUP_RETENTION_DAYS="${BACKUP_RETENTION_DAYS:-7}"
SYNC_MODE="${SYNC_MODE:-incremental}"
TAILSCALE_PEER="${TAILSCALE_PEER:-production-apex}"

# Logging
log() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*"
}

error() {
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] ERROR: $*" >&2
    exit 1
}

# Ensure sync directory exists
mkdir -p "$SYNC_DIR"/{dumps,logs,checkpoints}

# Start Tailscale if not running
start_tailscale() {
    if ! tailscale status >/dev/null 2>&1; then
        log "Starting Tailscale..."
        tailscaled --state=/var/lib/tailscale/tailscaled.state --socket=/var/run/tailscale/tailscaled.sock &
        sleep 5
        tailscale up --authkey="${TAILSCALE_AUTHKEY}" --hostname="${TAILSCALE_HOSTNAME}"
    fi
}

# Sync database from production
sync_database() {
    local timestamp=$(date +%Y%m%d_%H%M%S)
    local dump_file="$SYNC_DIR/dumps/prod_dump_${timestamp}.sql.gz"
    local checkpoint_file="$SYNC_DIR/checkpoints/last_sync"
    
    log "Starting database sync (mode: $SYNC_MODE)..."
    
    # Check last sync time for incremental mode
    if [[ "$SYNC_MODE" == "incremental" ]] && [[ -f "$checkpoint_file" ]]; then
        local last_sync=$(cat "$checkpoint_file")
        log "Last sync: $last_sync"
        
        # Export incremental changes using pg_dump with modified-since
        PGPASSWORD="${PRODUCTION_DB_PASSWORD}" pg_dump \
            -h "${PRODUCTION_DB_HOST}" \
            -U "${PRODUCTION_DB_USER}" \
            -d "${PRODUCTION_DB_NAME}" \
            --data-only \
            --exclude-table-data='_migrations' \
            --where="updated_at > '$last_sync'" \
            | gzip > "$dump_file"
    else
        # Full sync
        log "Performing full database sync..."
        
        # Use Supabase API to export data
        curl -X POST \
            -H "apikey: ${PRODUCTION_SUPABASE_SERVICE_KEY}" \
            -H "Authorization: Bearer ${PRODUCTION_SUPABASE_SERVICE_KEY}" \
            -H "Content-Type: application/json" \
            "${PRODUCTION_SUPABASE_URL}/rest/v1/rpc/export_database" \
            -d '{"tables": ["portfolios", "templates", "usage_metrics", "user_preferences"]}' \
            | gzip > "$dump_file"
    fi
    
    # Import to local database
    log "Importing data to local database..."
    if [[ "$SYNC_MODE" == "incremental" ]]; then
        # Incremental import with upsert
        gunzip -c "$dump_file" | docker exec -i "$LOCAL_DB_CONTAINER" psql -U postgres \
            -c "SET session_replication_role = replica;" \
            -f -
    else
        # Full import (truncate and load)
        gunzip -c "$dump_file" | docker exec -i "$LOCAL_DB_CONTAINER" psql -U postgres \
            -c "TRUNCATE portfolios, templates, usage_metrics, user_preferences CASCADE;" \
            -f -
    fi
    
    # Update checkpoint
    date -u +"%Y-%m-%d %H:%M:%S" > "$checkpoint_file"
    
    log "Database sync completed"
}

# Sync files via rsync over Tailscale
sync_files() {
    log "Syncing files from production..."
    
    # Sync uploaded images and assets
    rsync -avz --delete \
        --exclude='*.tmp' \
        --exclude='cache/' \
        "rsync://${TAILSCALE_PEER}/apex-assets/" \
        "/data/assets/"
    
    # Sync vector embeddings
    rsync -avz \
        "rsync://${TAILSCALE_PEER}/apex-vectors/" \
        "/data/vectors/"
    
    log "File sync completed"
}

# Cleanup old backups
cleanup_old_backups() {
    log "Cleaning up old backups..."
    find "$SYNC_DIR/dumps" -name "prod_dump_*.sql.gz" -mtime +${BACKUP_RETENTION_DAYS} -delete
    find "$SYNC_DIR/logs" -name "sync_*.log" -mtime +${BACKUP_RETENTION_DAYS} -delete
}

# Health check
health_check() {
    # Check database connectivity
    if ! docker exec "$LOCAL_DB_CONTAINER" pg_isready -U postgres >/dev/null 2>&1; then
        error "Local database is not ready"
    fi
    
    # Check Tailscale connectivity
    if ! tailscale ping -c 1 "$TAILSCALE_PEER" >/dev/null 2>&1; then
        error "Cannot reach production via Tailscale"
    fi
    
    log "Health check passed"
}

# Main sync process
main() {
    local log_file="$SYNC_DIR/logs/sync_$(date +%Y%m%d_%H%M%S).log"
    
    # Redirect all output to log file
    exec 1> >(tee -a "$log_file")
    exec 2>&1
    
    log "=== Starting Apex Portfolio Edge Sync ==="
    log "Edge location: ${EDGE_LOCATION:-default}"
    log "Sync mode: $SYNC_MODE"
    
    # Initialize Tailscale
    start_tailscale
    
    # Run health check
    health_check
    
    # Perform sync operations
    sync_database
    sync_files
    
    # Cleanup
    cleanup_old_backups
    
    # Verify sync
    local row_count=$(docker exec "$LOCAL_DB_CONTAINER" psql -U postgres -t -c "SELECT COUNT(*) FROM portfolios;")
    log "Synced portfolios: $row_count"
    
    log "=== Edge Sync Completed Successfully ==="
}

# Run as cron job or manually
if [[ "${1:-}" == "cron" ]]; then
    # Running as cron, suppress output unless error
    main 2>&1 | grep -E "(ERROR|WARN)" || true
else
    main
fi