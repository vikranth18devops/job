.PHONY: help setup dev-backend dev-candidate dev-employer dev-admin test build docker-up docker-down docker-monitoring

help:
	@echo "HireSphere Commands:"
	@echo "  make dev-backend       Run FastAPI backend on :8000"
	@echo "  make dev-candidate     Run Candidate Portal on :5173"
	@echo "  make dev-employer      Run Employer ATS Portal on :5174"
	@echo "  make dev-admin         Run Master Admin Portal on :5175"
	@echo "  make test              Run backend pytest suite"
	@echo "  make build             Typecheck & build all 3 frontend portals"
	@echo "  make docker-up         Launch complete Docker Compose stack"
	@echo "  make docker-monitoring Launch stack with Prometheus & Grafana"

dev-backend:
	cd backend && .venv/bin/uvicorn app.main:app --reload --port 8000

dev-candidate:
	cd frontend && npm run dev:candidate

dev-employer:
	cd frontend && npm run dev:employer

dev-admin:
	cd frontend && npm run dev:admin

migrate:
	cd backend && .venv/bin/alembic upgrade head

seed:
	cd backend && .venv/bin/python -c "from app.core.database import SessionLocal; from app.core.seed import run_seed; db=SessionLocal(); run_seed(db); print('Seed complete')"

test:
	cd backend && .venv/bin/pytest tests -v

build:
	cd frontend && npm run typecheck && npm run build

docker-up:
	docker compose up --build -d

docker-monitoring:
	docker compose --profile monitoring up --build -d

docker-down:
	docker compose down
