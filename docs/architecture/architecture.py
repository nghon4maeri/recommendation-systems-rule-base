"""
Architecture and pipeline diagrams as code (mingrammer/diagrams), drawn in an Excalidraw style.

    pip install diagrams playwright   # Graphviz on PATH; Chromium or rsvg-convert for PNG
    python docs/architecture/architecture.py

Writes to docs/images/:
    architecture.{svg,png}        the whole platform, one landscape picture
    pipeline-serving.{svg,png}    request path: storefront -> FastAPI -> Redis / NCF
    pipeline-streaming.{svg,png}  event replay -> Kafka -> cart session consumer -> Redis
    pipeline-elt.{svg,png}        Airflow daily_lakehouse_elt_pipeline + dbt models
    pipeline-training.{svg,png}   Airflow retrain_hybrid_recommender_pipeline
    pipeline-cicd.{svg,png}       Jenkins declarative pipeline (infra/Jenkinsfile)

Everything drawn here exists in the repository; labels name the real files, keys and topics.
For the hand-drawn labels install the Virgil font (https://github.com/excalidraw/virgil).
"""

from __future__ import annotations

import sys
from pathlib import Path

from diagrams import Cluster, Diagram, Edge
from diagrams.custom import Custom
from diagrams.generic.storage import Storage
from diagrams.k8s.compute import Deploy
from diagrams.onprem.analytics import Dbt
from diagrams.onprem.ci import Jenkins
from diagrams.onprem.client import Users
from diagrams.onprem.compute import Server
from diagrams.onprem.security import Trivy
from diagrams.onprem.container import Docker
from diagrams.onprem.database import Postgresql
from diagrams.onprem.inmemory import Redis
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
MUTED = "#868e96"

GRAPH = {
    "fontname": FONT,
    "fontsize": "30",
    "fontcolor": INK,
    "bgcolor": "white",
    "pad": "0.5",
    "nodesep": "0.5",
    "ranksep": "0.9",
    "splines": "spline",
    "labelloc": "t",
    "newrank": "true",
}
NODE = {"fontname": FONT, "fontsize": "14", "fontcolor": INK}
EDGE = {"fontname": FONT, "fontsize": "13", "fontcolor": "#343a40", "color": INK, "penwidth": "1.6", "arrowsize": "0.8"}


# ----------------------------------------------------------------------------- helpers
GROUP_SIZE = {"value": 17}


def group(label: str, color: str, dashed: bool = False) -> Cluster:
    stroke, fill = PALETTE[color]
    return Cluster(label, graph_attr={
        "bgcolor": fill, "pencolor": stroke, "penwidth": "2",
        "style": "rounded,dashed" if dashed else "rounded",
        "fontname": FONT, "fontsize": str(GROUP_SIZE["value"]), "fontcolor": stroke,
        "labeljust": "l", "margin": "26",
    })


ICONS = Path(__file__).resolve().parent / "icons"


def brand(label: str, name: str) -> Custom:
    """A tool without an icon in `diagrams`: Simple Icons mark from docs/architecture/icons."""
    return Custom(label, str(ICONS / f"{name}.png"))


def flow(label: str = "", **kw) -> Edge:
    return Edge(label=label, **kw)


def soft(label: str = "", **kw) -> Edge:
    """Control, fallback or optional relation."""
    return Edge(label=label, style="dashed", color=MUTED, fontcolor=MUTED, **kw)


def render(name: str, title: str, build, graph: dict | None = None, text_size: int = 14) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    GROUP_SIZE["value"] = text_size + 4
    target = OUT / name
    with Diagram(title, filename=str(target), outformat="svg", show=False, direction="LR",
                 graph_attr={**GRAPH, "fontsize": str(text_size * 2), **(graph or {})},
                 node_attr={**NODE, "fontsize": str(text_size)},
                 edge_attr={**EDGE, "fontsize": str(text_size - 1)}):
        build()
    sketchify(target.with_suffix(".svg"), target.with_suffix(".png"))
    print(f"Wrote {target.with_suffix('.png')}")


# ----------------------------------------------------------------------------- 1. platform
def platform() -> None:
    """One icon per component, grouped by the folder that owns it."""
    users = Users("shoppers &\noperators")

    with group("apps/web · apps/dashboard", "blue"):
        web = React("React storefront\n:3000")
        dash = brand("Streamlit dashboard\n:8501", "streamlit")

    with group("apps/streaming", "yellow"):
        producer = Python("kaggle_stream_producer\nview → cart → purchase")
        kafka = Kafka("Kafka\necom.events.raw")
        consumer = Server("cart_session_consumer")

    with group("apps/api · serving", "violet"):
        api = FastAPI("FastAPI gateway\nhybrid alpha 0.6 / 0.4")

    with group("feature store", "red"):
        redis = Redis("Redis\ncarts · rules · NCF top-K")

    with group("pipelines/ · lakehouse & ELT", "green"):
        raw = brand("online_retail.csv", "kaggle")
        lake = brand("data/lakehouse\nParquet", "apacheparquet")
        pg = Postgresql("Postgres\nonline_retail")
        dbt = Dbt("dbt\nstaging → marts")
        airflow = Airflow("Airflow\ndaily ELT · weekly retrain")

    with group("pipelines/training · MLOps", "teal"):
        fpg = brand("FP-Growth\nmlxtend + pandas", "pandas")
        ncf = brand("NCF trainer\nPyTorch", "pytorch")
        models = Storage("data/models\nrules.json · ncf.pt")
        sync = Python("sync_redis_store")

    with group("infra/ · delivery", "grey"):
        jenkins = Jenkins("Jenkins\n9 stages")
        docker = Docker("docker compose")
        k8s = Deploy("Kubernetes\nKustomize + HPA")

    users >> flow("browse, add to basket") >> web
    users >> dash
    web >> flow("REST /cart /recommend") >> api
    dash >> api
    api >> flow("O(1) GET · HGETALL") >> redis
    api >> soft("fallback", constraint="false") >> models

    raw >> flow("ingest") >> lake
    raw >> soft("seed") >> pg >> dbt
    lake >> soft("replay") >> producer
    producer >> flow("key = user_id") >> kafka >> consumer >> flow("HSET cart, TTL 3600 s") >> redis

    lake >> fpg >> models
    lake >> ncf >> models
    models >> sync >> flow("pipelined SET") >> redis
    airflow >> soft("01:00 daily") >> dbt
    airflow >> soft("Sun 02:00") >> fpg

    jenkins >> flow("build images") >> docker >> flow("rollout") >> k8s
    k8s >> soft("runs", constraint="false") >> api


# ----------------------------------------------------------------------------- 2. serving
def serving() -> None:
    users = Users("shopper")

    with group("apps/web", "blue"):
        web = React("storefront")

    with group("apps/api", "violet"):
        api = FastAPI("FastAPI\nhybrid 0.6 / 0.4")

    with group("feature store", "red"):
        redis = Redis("Redis\ncarts · rules · NCF")

    with group("in-process fallback", "grey", dashed=True):
        ncf = brand("NCF model", "pytorch")
        local = Storage("rules.json")

    users >> flow("add to basket") >> web
    web >> flow("1  POST /cart/add") >> api
    web >> flow("2  GET /recommend/*") >> api
    api >> flow("3  HSET cart\n4  GET rules, NCF") >> redis
    api >> soft("cache miss") >> ncf
    api >> soft("Redis down") >> local


# ----------------------------------------------------------------------------- 3. streaming
def streaming() -> None:
    with group("source", "green"):
        data = brand("Parquet", "apacheparquet")

    with group("apps/streaming", "yellow"):
        producer = Python("stream producer")
        kafka = Kafka("Kafka\necom.events.raw")
        consumer = Server("cart consumer")

    with group("feature store", "red"):
        redis = Redis("Redis")

    export = Storage("augmented events")

    data >> flow("1  clean") >> producer
    producer >> flow("2  funnel events\n3  key = user_id") >> kafka
    producer >> soft("export") >> export
    kafka >> flow("4  poll") >> consumer
    consumer >> flow("5  views · cart · history") >> redis


# ----------------------------------------------------------------------------- 4. daily ELT
def elt() -> None:
    airflow = Airflow("Airflow  01:00")

    with group("pipelines/ · lakehouse", "green"):
        raw = brand("CSV", "kaggle")
        lake = brand("data/lakehouse\nParquet", "apacheparquet")

    with group("pipelines/dbt", "teal"):
        pg = Postgresql("Postgres")
        dbt = Dbt("dbt models")

    marts = Storage("gold marts")
    notebooks = brand("notebooks", "jupyter")

    airflow >> soft("1  validate") >> lake
    raw >> flow("ingest") >> lake
    raw >> soft("seed") >> pg
    airflow >> soft("2  dbt run") >> dbt
    pg >> flow("read") >> dbt
    lake >> soft("pandas fallback") >> marts
    dbt >> flow("3  build marts") >> marts
    airflow >> soft("4  quality gate") >> marts
    marts >> flow("5  export CSV") >> notebooks


# ----------------------------------------------------------------------------- 5. weekly retrain
def training() -> None:
    airflow = Airflow("Airflow  Sun 02:00")
    lake = brand("Parquet", "apacheparquet")

    with group("pipelines/training", "teal"):
        fpg = brand("FP-Growth", "pandas")
        ncf = brand("NCF trainer", "pytorch")
        models = Storage("data/models")
        sync = Python("sync_redis_store")

    with group("feature store", "red"):
        redis = Redis("Redis")

    api = FastAPI("FastAPI")

    airflow >> soft("1  freshness") >> lake
    lake >> flow("2  mine rules") >> fpg
    lake >> flow("3  train") >> ncf
    fpg >> flow("rules.json") >> models
    ncf >> flow("ncf_model.pt") >> models
    models >> flow("4  sync") >> sync >> flow("pipelined SET") >> redis
    airflow >> soft("5  GET /health") >> api
    api >> flow("reads", constraint="false") >> redis


# ----------------------------------------------------------------------------- 6. CI/CD
def cicd() -> None:
    jenkins = Jenkins("Jenkins")
    pytest = brand("pytest", "pytest")
    docker = Docker("images")
    trivy = Trivy("Trivy")

    with group("deploy targets", "grey"):
        compose = Docker("staging compose")
        k8s = Deploy("production k8s")

    api = FastAPI("FastAPI")

    jenkins >> flow("1  checkout\n2  lint ‖ build web") >> pytest
    pytest >> flow("3  tests\n4  model gate\n5  optional retrain") >> docker
    docker >> flow("6  build") >> trivy
    trivy >> flow("7  scan · 8  deploy") >> compose
    trivy >> flow("8  deploy") >> k8s
    compose >> flow("9  probe") >> api
    k8s >> api


if __name__ == "__main__":
    # Landscape like the original docs/architecture.png: about 1.9 : 1
    render("architecture", "Hybrid RS · architecture", platform,
           {"ratio": "0.52", "ranksep": "1.4", "nodesep": "0.35"}, text_size=18)
    render("pipeline-serving", "Serving · one basket change", serving, text_size=18)
    render("pipeline-streaming", "Streaming · events into the cart store", streaming, text_size=18)
    render("pipeline-elt", "Daily lakehouse ELT", elt, text_size=18)
    render("pipeline-training", "Weekly retrain & feature store sync", training, text_size=18)
    render("pipeline-cicd", "CI/CD · Jenkins", cicd, text_size=18)
