"""
Architecture diagrams as code (mingrammer/diagrams), rendered in an Excalidraw style.

    pip install diagrams          # plus Graphviz on PATH, rsvg-convert for PNG export
    python docs/architecture/architecture.py

Writes to docs/images/:
    architecture.svg / .png             what the code runs today
    architecture-proposed.svg / .png    the proposed next step (new parts dashed, in red)

For the hand-drawn look install the Virgil font (Excalidraw's typeface,
https://github.com/excalidraw/virgil); without it a cursive fallback is used.
"""

from __future__ import annotations

import sys
from pathlib import Path

from diagrams import Cluster, Diagram, Edge
from diagrams.aws.storage import S3
from diagrams.generic.storage import Storage
from diagrams.k8s.compute import Deploy
from diagrams.onprem.analytics import Dbt
from diagrams.onprem.ci import Jenkins
from diagrams.onprem.client import Users
from diagrams.onprem.container import Docker
from diagrams.onprem.database import Duckdb, Postgresql
from diagrams.onprem.inmemory import Redis
from diagrams.onprem.mlops import Mlflow
from diagrams.onprem.monitoring import Grafana, Prometheus
from diagrams.onprem.queue import Kafka
from diagrams.onprem.workflow import Airflow
from diagrams.programming.framework import FastAPI, React
from diagrams.programming.language import Python

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sketch import LAYOUT_FONT, PALETTE, sketchify  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "docs" / "images"
FONT = LAYOUT_FONT
INK = "#1e1e1e"

GRAPH = {
    "fontname": FONT,
    "fontsize": "30",
    "fontcolor": INK,
    "bgcolor": "white",
    "pad": "0.6",
    "nodesep": "0.45",
    "ranksep": "0.9",
    "newrank": "true",
    "splines": "spline",
    "labelloc": "t",
}
NODE = {"fontname": FONT, "fontsize": "14", "fontcolor": INK}
EDGE = {"fontname": FONT, "fontsize": "13", "fontcolor": "#343a40", "color": INK, "penwidth": "1.6", "arrowsize": "0.8"}


def group(label: str, color: str, dashed: bool = False) -> Cluster:
    stroke, fill = PALETTE[color]
    attrs = {
        "bgcolor": fill,
        "pencolor": stroke,
        "penwidth": "2",
        "style": "rounded,dashed" if dashed else "rounded",
        "fontname": FONT,
        "fontsize": "17",
        "fontcolor": stroke,
        "labeljust": "l",
        "margin": "26",
    }
    return Cluster(label, graph_attr=attrs)


def flow(label: str = "", **kw) -> Edge:
    return Edge(label=label, **kw)


def soft(label: str = "") -> Edge:
    """Control or fallback relation: dashed and grey."""
    return Edge(label=label, style="dashed", color="#868e96", fontcolor="#868e96")


def new(label: str = "") -> Edge:
    """Proposed relation."""
    return Edge(label=label, style="dashed", color=PALETTE["red"][0], fontcolor=PALETTE["red"][0], penwidth="2")


def render(name: str, title: str, build) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    target = OUT / name
    with Diagram(title, filename=str(target), outformat="svg", show=False, direction="LR",
                 graph_attr=GRAPH, node_attr=NODE, edge_attr=EDGE):
        build()
    sketchify(target.with_suffix(".svg"), target.with_suffix(".png"))
    print(f"Wrote {target.with_suffix('.svg')} and .png")


# --------------------------------------------------------------------------------------
# 1. What the repository runs today
# --------------------------------------------------------------------------------------
def current() -> None:
    shoppers = Users("shoppers &\noperators")

    with group("apps/web · apps/dashboard", "blue"):
        web = React("React storefront\n:3000")
        dash = Python("Streamlit\ndashboard :8501")

    with group("apps/api  ·  serving", "violet"):
        api = FastAPI("FastAPI gateway\nHybridRecommender\nalpha 0.6 cart / 0.4 user")

    with group("feature store", "red"):
        redis = Redis("Redis\ncart:session:* TTL 3600s\nrules:fpgrowth:*  ncf:user:*")

    with group("apps/streaming", "yellow"):
        producer = Python("kaggle_stream_producer\nview → cart → purchase")
        kafka = Kafka("Kafka\necom.events.raw")
        consumer = Python("cart_session_consumer")

    with group("pipelines/  ·  batch & training", "green"):
        raw = Storage("online_retail.csv\nUCI / Kaggle")
        ingest = Python("ingestion\nclean → Parquet")
        lake = Storage("data/lakehouse\nParquet")
        with group("pipelines/dbt", "teal"):
            pg = Postgresql("Postgres\nonline_retail")
            dbt = Dbt("staging + marts")
        fpg = Python("FP-Growth\nmlxtend")
        ncf = Python("NCF trainer\nPyTorch, neg 2:1")
        models = Storage("data/models\nrules.json · ncf.pt")
        sync = Python("sync_redis_store")
        airflow = Airflow("Airflow\ndaily ELT · weekly retrain")

    with group("infra/  ·  delivery", "grey"):
        jenkins = Jenkins("Jenkins\nlint · pytest · build")
        docker = Docker("docker compose")
        k8s = Deploy("Kubernetes\nKustomize + HPA")

    shoppers >> flow("browse") >> web
    shoppers >> dash
    web >> flow("REST  /cart  /recommend") >> api
    dash >> api
    api >> flow("O(1) GET · HGETALL") >> redis
    api >> soft("fallback when Redis is down") >> models

    lake >> soft("replay") >> producer
    producer >> flow("key = user_id") >> kafka >> consumer
    consumer >> flow("HSET cart, purchase history") >> redis

    raw >> ingest >> lake
    raw >> soft("init_data.sh") >> pg >> dbt
    lake >> fpg >> models
    lake >> ncf >> models
    models >> sync >> flow("pipelined SET") >> redis
    airflow >> soft("daily ELT") >> dbt
    airflow >> soft("weekly retrain") >> [fpg, ncf]

    jenkins >> flow("images") >> docker
    jenkins >> flow("rollout") >> k8s


# --------------------------------------------------------------------------------------
# 2. Proposed: close the event loop, make the lakehouse real, version the models
# --------------------------------------------------------------------------------------
def proposed() -> None:
    shoppers = Users("shoppers")

    with group("apps/web", "blue"):
        web = React("React storefront")

    with group("apps/api  ·  serving", "violet"):
        api = FastAPI("FastAPI gateway\nloads model @prod alias")

    with group("feature store", "red"):
        redis = Redis("Redis\nrules:v{n}:*  ncf:v{n}:*\natomic version swap")

    with group("streaming", "yellow"):
        kafka = Kafka("Kafka\necom.events.raw")
        consumer = Python("cart_session_consumer")

    with group("new: object lakehouse", "red", dashed=True):
        connect = Kafka("Kafka Connect\nS3 sink")
        minio = S3("MinIO\nbronze Parquet\n/event_date=")
        duck = Duckdb("DuckDB")
        dbt = Dbt("dbt silver + gold\n+ quality tests")

    with group("pipelines/  ·  training", "green"):
        airflow = Airflow("Airflow\npartition sensor")
        fpg = Python("FP-Growth")
        ncf = Python("NCF trainer")
        sync = Python("sync_redis_store")

    with group("new: model registry", "red", dashed=True):
        mlflow = Mlflow("MLflow\nruns · metrics\nprod alias")

    with group("new: observability", "red", dashed=True):
        prom = Prometheus("Prometheus\n/metrics, consumer lag")
        grafana = Grafana("Grafana\np99 latency SLO")

    shoppers >> web >> flow("REST") >> api
    api >> flow("O(1) reads") >> redis
    api >> new("cart, checkout events\n(today the UI never reaches Kafka)") >> kafka

    kafka >> consumer >> flow("HSET cart") >> redis
    kafka >> new("micro-batches") >> connect >> new() >> minio

    minio >> new("read Parquet") >> duck >> new() >> dbt
    airflow >> soft("new partition") >> dbt
    dbt >> flow("gold marts") >> fpg
    dbt >> ncf
    fpg >> new("register runs") >> mlflow
    ncf >> new() >> mlflow
    mlflow >> new("promote → sync") >> sync >> flow("rules:v{n+1}") >> redis
    mlflow >> new("NCF @prod") >> api

    api >> new("scrape") >> prom
    consumer >> new() >> prom
    prom >> grafana


if __name__ == "__main__":
    render("architecture", "Hybrid RS · architecture today", current)
    render("architecture-proposed", "Hybrid RS · proposed next step", proposed)
