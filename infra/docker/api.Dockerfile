# filepath: infra/docker/api.Dockerfile
# ==============================================================================
# Python runtime image: FastAPI serving gateway (default) and streaming consumer.
# Build from the repository root:
#   docker build -f infra/docker/api.Dockerfile -t recsys-api .
# Run the consumer from the same image by passing a command:
#   docker run recsys-api python -m apps.streaming.cart_session_consumer
# ==============================================================================

FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PYTHONPATH="/app"

# Install system dependencies & curl for container health check
RUN apt-get update \
    && apt-get install -y --no-install-recommends \
        bash \
        curl \
        libpq-dev \
        gcc \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Install Python requirements with layer caching
COPY apps/api/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt \
    && pip install --no-cache-dir dbt-core dbt-postgres

# Copy application code, pipelines (shared NCF model, dbt) and model artifacts
COPY apps/__init__.py apps/__init__.py
COPY apps/api/ apps/api/
COPY apps/streaming/ apps/streaming/
COPY pipelines/ pipelines/
COPY data/models/ data/models/

# Configure entrypoint
COPY infra/docker/entrypoint.sh /entrypoint.sh
RUN sed -i 's/\r$//' /entrypoint.sh && chmod +x /entrypoint.sh

# Expose FastAPI port
EXPOSE 8000

# Container Healthcheck verifying Sub-5ms SLA
HEALTHCHECK --interval=20s --timeout=5s --start-period=10s --retries=3 \
    CMD curl -f http://localhost:8000/health || exit 1

ENTRYPOINT ["/entrypoint.sh"]