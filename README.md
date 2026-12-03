# Enterprise Real-Time Streaming Data Platform & Hybrid Recommender System

<p align="center">
  <img src="https://img.shields.io/badge/React-19.2-61DAFB?style=for-the-badge&logo=react&logoColor=black"/>
  <img src="https://img.shields.io/badge/TypeScript-6.0-3178C6?style=for-the-badge&logo=typescript&logoColor=white"/>
  <img src="https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white"/>
  <img src="https://img.shields.io/badge/FastAPI-0.115-009688?style=for-the-badge&logo=fastapi&logoColor=white"/>
  <img src="https://img.shields.io/badge/Redis-Feature%20Store-DC382D?style=for-the-badge&logo=redis&logoColor=white"/>
  <img src="https://img.shields.io/badge/Apache%20Kafka-3.6-231F20?style=for-the-badge&logo=apachekafka&logoColor=white"/>
  <img src="https://img.shields.io/badge/PyTorch-NCF%20(CUDA)-EE4C2C?style=for-the-badge&logo=pytorch&logoColor=white"/>
  <img src="https://img.shields.io/badge/Jenkins-Declarative%20CI%2FCD-D24939?style=for-the-badge&logo=jenkins&logoColor=white"/>
  <img src="https://img.shields.io/badge/pytest-17%20Passed-0A9EDC?style=for-the-badge&logo=pytest&logoColor=white"/>
  <img src="https://img.shields.io/badge/Docker%20Compose-Ready-2496ED?style=for-the-badge&logo=docker&logoColor=white"/>
</p>


---

## 1. Executive Summary & Overview

This project is an **Enterprise-Grade Real-Time Streaming Data Platform & MLOps Hybrid Recommendation System** designed for high-throughput e-commerce environments. It addresses **Cart Abandonment, Cross-Selling, and Personalized Discovery** by unifying **Association Rule Mining (FP-Growth)** and **Deep Learning (PyTorch Neural Collaborative Filtering - NCF)** under a sub-5ms low-latency serving architecture.

### Architectural Evolution
Originally developed as a local batch proof-of-concept running on static CSV files and dbt PostgreSQL, the platform has been re-architected into a **Cloud-Native, Event-Driven Lambda/Lakehouse Architecture**:
- **100% Real-World Data**: Ingests **1,067,371 transactions** from the Kaggle UCI Online Retail II dataset, partitioning clean events into Apache Parquet lakehouse storage.
- **Reverse Funnel Augmentation**: Reconstructs customer browsing paths (`view` $\rightarrow$ `add_to_cart` $\rightarrow$ `purchase`) with metadata (`session_id`, `device_type`), streaming at **20,480 events/second** into **Apache Kafka**.
- **Real-Time Sliding Cart Window**: Stream consumer tracks active shopping carts in **Redis Hashes** with a 3600-second TTL.
- **Sub-5ms Inference Gateway**: **FastAPI** queries Redis in $O(1)$ time complexity for co-purchase rules and precomputed user embeddings, backed by a resilient in-memory fallback.
- **Continuous Orchestration & MLOps**: **Apache Airflow** schedules daily Lakehouse ELT with data quality gates and triggers weekly model retraining with MLflow versioning.

---

## 2. High-Level System Architecture

<p align="center">
  <img src="docs/images/architecture.png" alt="Hybrid RS architecture" width="100%"/>
</p>

### Pipelines

Each pipeline inside the platform, drawn on its own. Numbers on the arrows are the order of the steps.

**Serving: one basket change.** The storefront posts the item to `/cart/add` (Redis hash `cart:session:{id}`, TTL 3600 s), then calls `/recommend/cart`, `/recommend/user` and `/recommend/hybrid` in parallel. Cart suggestions sum FP-Growth rule confidences per basket item; user suggestions come from `ncf:user:{id}` or an on-the-fly NCF pass; hybrid blends them 0.6 / 0.4. Without Redis the API serves from `rules.json` and in-memory carts.

<p align="center"><img src="docs/images/pipeline-serving.png" alt="Serving pipeline" width="80%"/></p>

**Streaming: events into the cart store.** `kaggle_stream_producer` replays real invoices as `view → add_to_cart → purchase` funnels (plus 0–3 abandoned items) to `ecom.events.raw`, keyed by `user_id`. `cart_session_consumer` writes recent views (last 20, 7 days), live carts (TTL 3600 s) and purchase history (last 50) to Redis.

<p align="center"><img src="docs/images/pipeline-streaming.png" alt="Streaming pipeline" width="100%"/></p>

**Daily lakehouse ELT** (`daily_lakehouse_elt_pipeline`, 01:00). Validate the raw data, run dbt staging (pandas fallback when dbt or Postgres is unavailable), build the `transaction_fpgrowth` and `user_item_dl` marts, gate on data quality (≥ 1000 baskets, no nulls, no single-item baskets) and export CSVs for the notebooks.

<p align="center"><img src="docs/images/pipeline-elt.png" alt="Daily ELT pipeline" width="80%"/></p>

**Weekly retrain & feature store sync** (`retrain_hybrid_recommender_pipeline`, Sunday 02:00). Check the lakehouse, mine FP-Growth rules (support 0.01, confidence 0.20, lift 1.0) and train NCF (64-d embeddings, 2:1 negative sampling) in parallel, sync both to Redis with pipelined `SET`, then probe `/health`.

<p align="center"><img src="docs/images/pipeline-training.png" alt="Weekly retrain pipeline" width="100%"/></p>

**CI/CD** (`infra/Jenkinsfile`). Checkout, lint Python and build the web app in parallel, run pytest, gate on the model artifacts, optionally retrain, build images, scan with Trivy, deploy to docker compose (staging) or Kubernetes (production), then probe `/health`.

<p align="center"><img src="docs/images/pipeline-cicd.png" alt="CI/CD pipeline" width="100%"/></p>

### 🔄 End-to-End Data Flow

The distributed pipeline operates across 5 decoupled tiers:

1. **Client & Presentation Layer (React 19 + TypeScript + Tailwind CSS)**:
   - The **giftware storefront** (`:3000` / `:5173`) shows a live *packing slip*: the basket plus ranked additions in three tabs, *Blended* (hybrid), *Bought together* (FP-Growth, with rule score and lift) and *For this customer* (NCF).
   - Every basket change is sent to `POST /cart/add`, which writes the Redis cart hash (3600-second TTL) that the FP-Growth lookup reads.
   - Products, prices and order counts come from the dataset (`apps/web/scripts/build_catalog.py`); when the API is down the page falls back to the exported rules and NCF picks and says so.
   - An **event log** sheet lists what the page sent and how long each recommendation took.


2. **Real-Time Event Streaming & Serving (Sub-5ms)**:
   - High-velocity clickstream events (`view`, `add_to_cart`, `purchase`) are ingested into **Apache Kafka** topic `ecom.events.raw`, keyed by `user_id` for deterministic partition ordering.
   - The **Cart Session Consumer** microservice consumes stream records and maintains live carts inside **Redis** (`cart:session:{session_id}`) with an automatic sliding session TTL.
   - The FastAPI backend performs atomic $O(1)$ key lookups against Redis to fetch active cart rules (`rules:fpgrowth:{item}`) and user embeddings (`ncf:user:{user_id}`).

3. **Data Lakehouse Storage (Medallion Architecture)**:
   - **Kafka Connect** writes micro-batched JSON events to **MinIO Object Storage** (S3-compatible) in compressed Apache Parquet format (**Bronze Layer**).
   - Serves as the Single Source of Truth (SSOT) for offline analytical processing and audit logging.

4. **Continuous MLOps & Orchestration**:
   - **Apache Airflow** runs automated workflows:
     - `daily_lakehouse_elt_pipeline`: Executes **dbt** / **Spark** transformations to clean staging logs, construct Gold Marts (`transaction_fpgrowth` and `user_item_dl`), and enforce Data Quality Gates.
     - `retrain_hybrid_recommender_pipeline`: Mines association rules via **FP-Growth** (386 rules mined in 2.90s) and trains the **PyTorch NCF** neural network on GPU/CUDA, logging checkpoints to **MLflow** and syncing $O(1)$ lookup dictionaries into Redis.

5. **Cloud-Native Deployment**:
   - Packaged with **Kubernetes manifests** and **Kustomize**, including Strimzi Kafka cluster operator, Redis StatefulSet, Airflow deployments, and Horizontal Pod Autoscaling (HPA) for FastAPI.

---

## 3. Performance & Benchmark Metrics

All API endpoints and training routines were benchmarked on a local production-grade test suite:

```text
========================================================================================
>> API SERVING BENCHMARKS (FastAPI TestClient & Redis Feature Store)
========================================================================================
- GET  /health                        -> Status: 200 OK | Latency: 3.56 ms (Healthy)
- POST /cart/add                      -> Status: 200 OK | Latency: 1.69 ms
- GET  /cart/{session_id}             -> Status: 200 OK | Latency: 1.25 ms
- GET  /recommend/cart/{session_id}   -> Status: 200 OK | Latency: 2.28 ms (Triggers FP-Growth co-purchase)
- GET  /recommend/user/17841          -> Status: 200 OK | Latency: 14.36 ms (PyTorch NCF Inference)
- POST /recommend/hybrid              -> Status: 200 OK | Latency: 3.57 ms (Dual-signal fusion)

========================================================================================
>> DATA PIPELINE & MODEL TRAINING BENCHMARKS
========================================================================================
- Kafka Stream Replayer Throughput   : 20,480 events / second (6,763 events in 0.33s)
- FP-Growth Association Rule Mining   : 33,897 baskets scanned -> 386 rules generated in 2.90s
- PyTorch NCF Training (CUDA)        : 1,481,040 samples (493K positive + 2:1 neg samples) in 36.05s
- Lakehouse Parquet Compression Ratio: 90.46 MB CSV -> 5.17 MB Parquet (17.5x compression)
```

---

## 4. Repository Structure

```text
recommendation-systems-rule-base/
├── apps/                      # Runtime services
│   ├── api/                   # FastAPI serving gateway (main, config, schemas, recommender)
│   ├── streaming/             # Kafka producer (funnel augmentation) + cart session consumer
│   ├── web/                   # React 19 + TypeScript storefront
│   └── dashboard/             # Streamlit operator dashboard
├── pipelines/                 # Offline / batch workloads
│   ├── ingestion/             # Kaggle ingestion, mock data generator, dbt mart export
│   ├── training/              # Shared NCF model, FP-Growth & NCF training, Redis sync
│   ├── dbt/                   # dbt staging + gold marts
│   └── airflow/dags/          # Daily ELT & weekly retrain DAGs
├── infra/                     # Deployment
│   ├── docker/                # Dockerfiles, docker-compose (full stack + Airflow), Postgres init
│   ├── k8s/                   # Kustomize manifests (api, dashboard, kafka, redis, airflow)
│   └── Jenkinsfile            # CI/CD pipeline
├── data/                      # Datasets, lakehouse parquet, model artifacts (data/models/)
├── docs/                      # Deep-dive docs, architecture diagram source & images
├── notebooks/                 # Exploration notebooks
├── tests/                     # pytest suite
└── requirements.txt           # Python dependencies for local development
```

---

## 5. Technology Stack

| Domain | Technologies | Purpose in Platform |
| :--- | :--- | :--- |
| **Event Streaming** | Apache Kafka, Kafka Connect | Ingests live user interaction events (`view`, `cart`, `buy`) with partition ordering. |
| **Low-Latency Feature Store** | Redis | In-memory storage for active carts ($TTL = 3600s$), FP-Growth rules, and user embeddings. |
| **API Serving Gateway** | FastAPI, Uvicorn, Pydantic | Sub-5ms REST endpoints for live cart recommendations, health checks, and fallback serving. |
| **Deep Learning & Mining** | PyTorch, mlxtend | Trains NCF neural recommendation model on GPU/CUDA and mines co-purchase association rules. |
| **Data Lakehouse** | MinIO, Apache Parquet | S3-compatible object storage preserving raw transaction logs in partitioned columnar format. |
| **Data Transformations** | dbt (Data Build Tool), DuckDB | SQL-based transformations creating staging views and curated marts (`transaction_fpgrowth`). |
| **Workflow Orchestration** | Apache Airflow | Schedules daily Lakehouse ELT and weekly retraining pipelines with health checks. |
| **MLOps & Registry** | MLflow | Tracks model hyperparameters, metrics (BCE loss), and artifact checkpoints. |
| **Container & Cloud-Native** | Docker Compose, Kubernetes, Kustomize | Portable local dev environment and production-ready K8s manifests with HPA. |
| **Frontend UI** | React 19, Motion, Animate UI, Streamlit | Storefront with live recommendations (`apps/web`) and an operator dashboard (`apps/dashboard`). |

---

## 6. Quickstart Guide

### Prerequisites
- Python 3.10+ (Recommended: Python 3.11)
- Git
- Docker & Docker Compose (Optional for local development; system has automated In-Memory Fallbacks)

### Step 1: Clone Repository & Install Dependencies
```bash
git clone https://github.com/your-username/recommendation-systems-rule-base.git
cd recommendation-systems-rule-base

# Create virtual environment
python -m venv .venv
source .venv/bin/activate  # On Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt
```

### Step 2: Download Real Data & Build Lakehouse Parquet
Download the real Kaggle dataset (`mashlyn/online-retail-ii-uci`) or use the bundled fallback data:
```bash
# Downloads from Kaggle or processes data/online_retail.csv, generating data/lakehouse/real_transactions.parquet
python -m pipelines.ingestion.ingest_kaggle_data --source local
```

### Step 3: Run with Docker Compose (Full Stack)
Start the complete infrastructure (Zookeeper, Kafka, Kafka-UI, Redis, MinIO, PostgreSQL, Backend API, Cart Consumer):
```bash
docker compose -f infra/docker/docker-compose.yml up -d
```
- **FastAPI Documentation**: [http://localhost:8000/docs](http://localhost:8000/docs)
- **Streamlit Web UI**: [http://localhost:8501](http://localhost:8501)
- **Kafka UI**: [http://localhost:8085](http://localhost:8085)
- **MinIO Console**: [http://localhost:9001](http://localhost:9001) (`minioadmin` / `minioadmin`)

### Step 4: Run in Standalone Mode (No Docker Required)
The platform includes an **In-Memory Fallback Engine**, allowing immediate testing on any machine without starting Docker:

1. **Start Backend API Gateway**:
   ```bash
   uvicorn apps.api.main:app --host 0.0.0.0 --port 8000 --reload
   ```

2. **Start Streamlit Dashboard**:
   ```bash
   streamlit run apps/dashboard/app.py
   ```

3. **Replay Real-Time Events (Simulation)**:
   ```bash
   # Replays 50 real transactions as a live clickstream at 20,000+ events/sec
   python -m apps.streaming.kaggle_stream_producer --max-invoices 50
   ```

---

## 7. MLOps & Model Retraining

### 1. Mine Association Rules with FP-Growth
```bash
python -m pipelines.training.train_fpgrowth \
  --data-path data/lakehouse/real_transactions.parquet \
  --min-support 0.01 \
  --min-confidence 0.20 \
  --min-lift 1.0
```
*Output*: Generates [data/models/fpgrowth_rules.json](data/models/fpgrowth_rules.json) containing 386 rules formatted for $O(1)$ key lookup.

### 2. Retrain PyTorch NCF Deep Learning Model
```bash
python -m pipelines.training.train_ncf \
  --data-path data/lakehouse/real_transactions.parquet \
  --epochs 3 \
  --batch-size 2048 \
  --emb-size 64 \
  --output-model data/models/ncf_model.pt
```

### 3. Synchronize Artifacts to Redis Feature Store
```bash
python -m pipelines.training.sync_redis_store \
  --redis-host localhost \
  --redis-port 6379 \
  --max-ncf-users 2000
```

---

## 8. Apache Airflow Orchestration

To run the automated DAGs, start the dedicated Airflow stack:
```bash
docker compose -f infra/docker/docker-compose.airflow.yml up -d
```
Access the Airflow UI at [http://localhost:8080](http://localhost:8080) (`admin` / `admin`).

1. **`daily_lakehouse_elt_pipeline`**:
   - `extract_and_validate_raw` $\rightarrow$ `run_dbt_staging_transformations` $\rightarrow$ `run_dbt_marts_transformations` $\rightarrow$ `validate_data_quality` $\rightarrow$ `export_gold_marts_for_ml`.
2. **`retrain_hybrid_recommender_pipeline`**:
   - `check_lakehouse_freshness` $\rightarrow$ [`mine_fpgrowth_rules`, `retrain_ncf_model`] $\rightarrow$ `sync_to_redis_feature_store` $\rightarrow$ `verify_serving_health`.

---

## 9. API Reference

### Health Check
```http
GET /health
```
```json
{
  "status": "healthy",
  "redis_connected": true,
  "ncf_model_loaded": true,
  "timestamp": 1791738624.22
}
```

### Add Item to Active Session Cart
```http
POST /cart/add
Content-Type: application/json

{
  "session_id": "sess_user_99",
  "user_id": 17841,
  "item_id": "22423",
  "item_name": "regency cakestand 3 tier",
  "price": 12.75,
  "quantity": 1
}
```

### Get Real-Time Cart Recommendations (FP-Growth)
```http
GET /recommend/cart/{session_id}?top_k=3
```
```json
{
  "session_id": "sess_user_99",
  "cart_items": ["regency cakestand 3 tier"],
  "recommendations": [
    {
      "item_name": "green regency teacup and saucer",
      "score": 0.8125,
      "type": "fp_growth_copurchase",
      "lift": 5.42,
      "triggered_by": "regency cakestand 3 tier"
    }
  ]
}
```

### Get Personalized User Recommendations (PyTorch NCF)
```http
GET /recommend/user/17841?top_k=3
```
```json
{
  "user_id": 17841,
  "recommendations": [
    {
      "item_name": "white hanging heart t-light holder",
      "score": 0.9262,
      "type": "ncf_personalized",
      "lift": null,
      "triggered_by": null
    }
  ]
}
```

### Hybrid Recommendations (Cart Signals + User Profile)
```http
POST /recommend/hybrid
Content-Type: application/json

{
  "user_id": 17841,
  "session_id": "sess_user_99",
  "top_k": 5
}
```

---

## 10. Modern React + TypeScript Storefront

The storefront (React 19, TypeScript, Tailwind CSS v4, Motion with Animate UI primitives) is styled as a UK giftware stockroom: warm paper neutrals, one postbox-red accent, Instrument Sans with IBM Plex Mono, product prints drawn in code and stock-code tags. Regenerate its catalogue data after retraining with `python apps/web/scripts/build_catalog.py`.

```bash
# Navigate to frontend directory
cd apps/web

# Install dependencies
npm install

# Start development server on port 5173
npm run dev

# Or build production static assets
npm run build
```

### Using the storefront

| | |
|---|---|
| ![Storefront](docs/images/ui-storefront.png) | ![Bought together](docs/images/ui-bought-together.png) |
| **Home.** The packing slip shows the basket and ranked additions; the header shows API status, the customer and the basket | **Bought together.** FP-Growth suggestions for the current basket, with the triggering item, rule score and lift |
| ![For this customer](docs/images/ui-for-customer.png) | ![Catalogue](docs/images/ui-catalogue.png) |
| **For this customer.** NCF picks for the selected customer; switch customers in the header to see them change | **Catalogue.** Best sellers with real stock codes, median prices and order counts; filter by category or search |
| ![Basket](docs/images/ui-basket.png) | ![Event log](docs/images/ui-event-log.png) |
| **Basket.** Change quantities, clear or place the order; each change re-ranks the slip | **Event log.** Every call the page made to the API and how long the recommendation took |

<p align="center"><img src="docs/images/ui-mobile.png" alt="Storefront on a phone" width="30%"/></p>

Production multi-stage Docker container is also ready:
```bash
docker build -t recsys-frontend:latest -f infra/docker/web.Dockerfile .
```

---

## 11. Automated Test Suite (pytest)

The platform features an automated test suite verifying API contracts, Redis feature caching, ML inference, and streaming consumption:

```bash
# Run all tests with pytest
python -m pytest tests/ -v

# Run with JUnit XML generation for CI reporting
python -m pytest tests/ --junitxml=test-reports/junit-results.xml
```

### Test Coverage Highlights:
- **`tests/test_api.py`**: Validates FastAPI serving endpoints (`/health`, `/cart/add`, `/cart/{id}`, `/recommend/cart/{id}`, `/recommend/user/{id}`, `/recommend/hybrid`), payload validation, and custom latency response headers (`x-response-time-ms`).
- **`tests/test_fpgrowth_mlops.py`**: Verifies FP-Growth association rule generation, support/confidence metric thresholds, and bulk pipeline synchronization into the Redis feature store.
- **`tests/test_ncf_model.py`**: Verifies PyTorch Neural Collaborative Filtering forward-pass tensor shapes, sigmoid-bounded prediction outputs, top-K candidate sorting, and model checkpoint integrity.
- **`tests/test_streaming_consumer.py`**: Tests Kafka JSON clickstream schema compliance, atomic session cart accumulation with 3600-second TTLs, and cart clearing upon checkout.

---

## 12. Jenkins Declarative CI/CD Pipeline

The project includes an enterprise-grade `infra/Jenkinsfile` orchestrating the complete MLOps and microservices delivery lifecycle:

```
[1. Diagnostic & Setup] ➔ [2. Parallel Linting] ➔ [3. Automated Testing (pytest)]
          ➔ [4. ML Artifact & Model Gate] ➔ [5. Optional Model Retrain]
          ➔ [6. Docker Multi-Build] ➔ [7. Security Audit (Trivy)]
          ➔ [8. Deployment Rollout] ➔ [9. Latency SLA Verification (< 5ms)]
```

### Pipeline Capabilities:
1. **Quality Gates**: Enforces Python `flake8` and TypeScript `tsc` checks.
2. **Automated Testing**: Executes 17 unit & integration tests and publishes JUnit XML test reports.
3. **MLOps Validation**: Verifies `data/models/ncf_model.pt` weights and `fpgrowth_rules.json` rule counts before promoting to staging.
4. **Conditional Retraining**: Supports automated re-mining and retraining directly via parameterized pipeline execution (`RETRAIN_MODELS=true`).
5. **Multi-Container Packaging**: Builds and tags Docker images for Backend, Cart Session Consumer, and Nginx-hosted Frontend.
6. **Continuous Deployment**: Rolling restart to Kubernetes (`kubectl`) or Docker Compose staging with post-deployment sub-5ms latency verification.

---

## 13. Kubernetes Deployment

To deploy the entire platform onto an existing Kubernetes cluster:
```bash
# Apply entire stack via Kustomize
kubectl apply -k infra/k8s/

# Verify running pods
kubectl get pods -n recsys-platform
```

---

## 14. Diagrams-as-Code

All diagrams are code ([mingrammer/diagrams](https://github.com/mingrammer/diagrams)) redrawn in Excalidraw style with [rough.js](https://roughjs.com) (the library Excalidraw draws with): Virgil font, hachure-filled groups, hand-drawn outlines and open arrowheads. Each component is one icon.
```bash
pip install diagrams playwright   # Graphviz on PATH; Chromium or rsvg-convert for PNG
python docs/architecture/architecture.py
```
It writes `docs/images/architecture.{svg,png}` and one `docs/images/pipeline-*.{svg,png}` per pipeline. Install the [Virgil font](https://github.com/excalidraw/virgil) for the hand-drawn labels; the script embeds it in the SVG.

---

## 15. Comprehensive Technical Documentation Index

Detailed architectural and engineering documentation is organized into dedicated deep-dive guides:

| Document | Key Topics Covered |
| :--- | :--- |
| **[01. System Architecture](docs/01_system_architecture.md)** | Phân tầng kiến trúc, luồng dữ liệu hai chiều (Online Serving vs. Offline Batch), SLA < 5ms |
| **[02. Tech Stack Deep Dive](docs/02_tech_stack_deep_dive.md)** | Phân tích sâu 12 công nghệ: Để làm gì? Dùng như thế nào? Pipeline ra sao? Tại sao dùng? |
| **[03. Data Pipeline & Streaming](docs/03_data_pipeline_and_streaming.md)** | Kaggle 805k transactions, nội suy phễu mua sắm, Kafka producer 20k events/s, Sliding TTL 3600s |
| **[04. MLOps & Recommender Models](docs/04_mlops_and_recommender_models.md)** | Toán học FP-Growth (Lift/Confidence), kiến trúc mạng PyTorch NCF (GMF + MLP), thuật toán Hybrid Ensemble |
| **[05. Testing & CI/CD Pipeline](docs/05_testing_and_cicd_pipeline.md)** | Bộ kiểm thử pytest 17/17 tests passed, MockRedis in-memory, Jenkins Declarative Pipeline 9 stages |
| **[06. Deployment & Operations](docs/06_deployment_and_operations_guide.md)** | Hướng dẫn triển khai Docker Compose, Kubernetes HPA, giám sát độ trễ Redis và Kafka lag |

---

## 16. License & Acknowledgements

- **License**: MIT License
- **Dataset**: [Kaggle UCI Online Retail II](https://www.kaggle.com/datasets/mashlyn/online-retail-ii-uci)
- Developed by the Data Engineering & MLOps Architecture Team.