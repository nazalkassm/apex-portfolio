.PHONY: up down logs status backup restore db-init db-reset db-test clean

# Start all services
up:
	docker-compose up -d
	@echo "Services starting... Check status with 'make status'"

# Stop all services
down:
	docker-compose down

# View logs
logs:
	@if [ -z "$(service)" ]; then \
		docker-compose logs -f --tail=100; \
	else \
		docker-compose logs -f --tail=100 $(service); \
	fi

# Check service status
status:
	@echo "Service Status:"
	@docker-compose ps
	@echo "\nHealth Checks:"
	@curl -s http://localhost:3000/api/health || echo "Web: Not responding"
	@curl -s http://localhost:11434/api/tags || echo "Ollama: Not responding"
	@curl -s http://localhost:8000/health || echo "Worker: Not responding"

# Initialize database
db-init:
	docker-compose exec db psql -U postgres -f /docker-entrypoint-initdb.d/01-setup.sql
	@for file in /docker-entrypoint-initdb.d/migrations/*.sql; do \
		docker-compose exec db psql -U postgres -f $$file; \
	done

# Reset database
db-reset:
	docker-compose exec db psql -U postgres -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;"
	$(MAKE) db-init

# Test database connection
db-test:
	docker-compose exec db psql -U postgres -c "SELECT version();"
	docker-compose exec db psql -U postgres -c "SELECT * FROM pg_extension WHERE extname = 'vector';"

# Backup data
backup:
	@mkdir -p backups
	@BACKUP_FILE="backups/backup-$$(date +%Y-%m-%d-%H%M%S).tar.gz"
	@echo "Creating backup: $$BACKUP_FILE"
	@docker-compose exec db pg_dump -U postgres | gzip > $$BACKUP_FILE
	@docker run --rm -v apex-portfolio_ollama_data:/data -v $$(pwd)/backups:/backup alpine tar czf /backup/ollama-$$(date +%Y-%m-%d-%H%M%S).tar.gz -C /data .
	@echo "Backup completed: $$BACKUP_FILE"

# Restore from backup
restore:
	@if [ -z "$(BACKUP_FILE)" ]; then \
		echo "Usage: make restore BACKUP_FILE=backups/backup-YYYY-MM-DD.tar.gz"; \
		exit 1; \
	fi
	@echo "Restoring from: $(BACKUP_FILE)"
	@gunzip -c $(BACKUP_FILE) | docker-compose exec -T db psql -U postgres

# Clean volumes and containers
clean:
	docker-compose down -v
	@echo "All volumes and containers removed"

# Development helpers
dev:
	docker-compose up -d db ollama redis
	cd apps/web && pnpm dev

# Pull latest images
pull:
	docker-compose pull

# Build images
build:
	docker-compose build --no-cache

# Enter service shell
shell:
	@if [ -z "$(service)" ]; then \
		echo "Usage: make shell service=web"; \
		exit 1; \
	fi
	docker-compose exec $(service) sh

# Run tests
test:
	docker-compose exec worker pnpm test
	docker-compose exec web pnpm test

# Show resource usage
resources:
	@docker stats --no-stream
	@echo "\nDisk usage:"
	@docker system df