# --- stage 1: build the React app ---------------------------------------------------------------
FROM node:20-slim AS web
WORKDIR /web
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# --- stage 2: FastAPI serves API + built frontend -----------------------------------------------
FROM python:3.12-slim
ENV PYTHONUNBUFFERED=1 PIP_NO_CACHE_DIR=1
WORKDIR /srv
COPY backend/pyproject.toml ./backend/pyproject.toml
COPY backend/app ./backend/app
RUN pip install ./backend
COPY --from=web /web/dist ./frontend/dist
ENV FRONTEND_DIST=/srv/frontend/dist
EXPOSE 8000
# Render / Railway inject $PORT. Tables are created and sample data seeded on first start.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
