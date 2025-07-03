# Offline / On-Premise Deployment Guide

This guide explains how to deploy the Apex Portfolio system completely offline using Docker Compose.

## Prerequisites

- Docker Engine 20.10+ with Docker Compose
- 32GB RAM minimum (for running Mixtral-8x22B)
- 100GB disk space
- (Optional) NVIDIA GPU for faster inference

## Quick Start

```bash
# Clone the repository
git clone https://github.com/nazalkassm/apex-portfolio.git
cd apex-portfolio

# Start all services
make up

# Check service health
make status

# View logs
make logs

# Stop all services
make down
```

## Architecture

The offline package includes:

- **Web**: Next.js application (port 3000)
- **Database**: PostgreSQL with pgvector extension (port 54321)
- **Ollama**: Local LLM inference with Mixtral-8x22B (port 11434)
- **Worker**: LangGraph agent worker (port 8000)
- **Redis**: Queue and caching (port 6379)
- **Edge-Sync**: Tailscale-based data synchronization from production

## Initial Setup

1. **Pull the LLM model** (first time only):
   ```bash
   docker-compose run --rm ollama-pull
   ```
   This downloads Mixtral-8x22B (~88GB).

2. **Initialize the database**:
   ```bash
   make db-init
   ```

3. **Access the application**:
   Open http://localhost:3000 in your browser.

## Configuration

### Environment Variables

Create a `.env.local` file:

```env
# Offline mode - no external API calls
OFFLINE_MODE=true
OLLAMA_BASE_URL=http://localhost:11434
DATABASE_URL=postgresql://postgres:postgres@localhost:54321/postgres
```

### Resource Limits

Adjust in `docker-compose.yml`:

```yaml
services:
  ollama:
    deploy:
      resources:
        limits:
          memory: 24G
          cpus: '8'
```

## Troubleshooting

### Model Loading Issues

If Mixtral won't load:
```bash
# Check available memory
docker exec apex-portfolio-ollama-1 nvidia-smi

# Try smaller model
docker exec apex-portfolio-ollama-1 ollama pull mixtral:8x7b
```

### Database Connection

```bash
# Reset database
make db-reset

# Check migrations
docker exec apex-portfolio-db-1 psql -U postgres -c "\dt"
```

### Performance Tuning

For production deployments:

1. **Enable GPU acceleration**:
   ```yaml
   ollama:
     deploy:
       resources:
         reservations:
           devices:
             - driver: nvidia
               capabilities: [gpu]
   ```

2. **Increase worker processes**:
   ```yaml
   worker:
     environment:
       - WORKER_PROCESSES=4
   ```

## Backup & Restore

### Backup
```bash
make backup
```

### Restore
```bash
make restore BACKUP_FILE=backup-2024-01-15.tar.gz
```

## Platform-Specific Notes

### macOS
- Docker Desktop required
- Allocate at least 16GB RAM in Docker preferences

### Ubuntu
```bash
# Install Docker
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Add user to docker group
sudo usermod -aG docker $USER
```

### Windows
- Use WSL2 backend
- Enable virtualization in BIOS

## Security Considerations

1. **Change default passwords** in production
2. **Use Docker secrets** for sensitive data
3. **Enable firewall** rules for exposed ports
4. **Regular security updates**: `docker-compose pull`

## Edge Sync Configuration

The Edge-Sync service enables automatic synchronization of production data to your on-premise instance.

### Setting up Edge Sync

1. **Configure Tailscale**:
   ```bash
   # Create .env.edge file with your credentials
   TAILSCALE_AUTHKEY=tskey-auth-xxxxx
   EDGE_LOCATION=office-1
   PRODUCTION_SUPABASE_URL=https://your-prod.supabase.co
   PRODUCTION_SUPABASE_SERVICE_KEY=your-service-key
   ```

2. **Enable sync service**:
   ```bash
   docker-compose --env-file .env.edge up -d edge-sync
   ```

3. **Configure sync schedule**:
   ```env
   # Sync every night at 2 AM
   SYNC_SCHEDULE=0 2 * * *
   
   # Sync mode: 'full' or 'incremental'
   SYNC_MODE=incremental
   ```

### Manual Sync

Run a manual sync anytime:
```bash
docker-compose exec edge-sync /usr/local/bin/sync.sh
```

### Monitoring Sync

```bash
# View sync logs
docker-compose logs -f edge-sync

# Check last sync status
docker-compose exec edge-sync cat /data/sync/checkpoints/last_sync

# List recent backups
docker-compose exec edge-sync ls -la /data/sync/dumps/
```

### Sync Modes

- **Full Sync**: Complete database snapshot (default for first sync)
- **Incremental Sync**: Only changes since last sync (faster, less bandwidth)

### Troubleshooting Edge Sync

1. **Tailscale connection issues**:
   ```bash
   docker-compose exec edge-sync tailscale status
   docker-compose exec edge-sync tailscale ping production-apex
   ```

2. **Database sync failures**:
   ```bash
   # Check sync logs
   docker-compose exec edge-sync tail -f /data/sync/logs/sync_*.log
   
   # Verify database connectivity
   docker-compose exec edge-sync pg_isready -h db -U postgres
   ```

3. **Force full resync**:
   ```bash
   docker-compose exec edge-sync rm /data/sync/checkpoints/last_sync
   docker-compose exec edge-sync /usr/local/bin/sync.sh
   ```

## Support

For issues with the offline deployment:
1. Check logs: `make logs service=worker`
2. Verify model loaded: `curl http://localhost:11434/api/tags`
3. Test database: `make db-test`
4. Edge sync status: `docker-compose logs edge-sync`