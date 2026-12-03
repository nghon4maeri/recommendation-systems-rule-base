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

from diagrams import Cluster, Diagram, Edge, Node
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
EDGE_SIZE = {"value": 13}  # diagrams.Edge sets its own fontsize, so pass it per edge


def group(label: str, color: str, dashed: bool = False, filled: bool = True) -> Cluster:
    stroke, fill = PALETTE[color]
    return Cluster(label, graph_attr={
        "bgcolor": fill if filled else "transparent", "pencolor": stroke, "penwidth": "2",
        "style": "rounded,dashed" if dashed else "rounded",
        "fontname": FONT, "fontsize": str(GROUP_SIZE["value"]), "fontcolor": stroke,
        "labeljust": "l", "margin": "26",
    })


ICONS = Path(__file__).resolve().parent / "icons"


def brand(label: str, name: str) -> Custom:
    """A tool without an icon in `diagrams`: Simple Icons mark from docs/architecture/icons."""
    return Custom(label, str(ICONS / f"{name}.png"))


def flow(label: str = "", **kw) -> Edge:
    return Edge(label=label, fontsize=str(EDGE_SIZE["value"]), **kw)


def soft(label: str = "", **kw) -> Edge:
    """Control, fallback or optional relation."""
    return Edge(label=label, style="dashed", color=MUTED, fontcolor=MUTED, fontsize=str(EDGE_SIZE["value"]), **kw)


def render(name: str, title: str, build, graph: dict | None = None, text_size: int = 14,
           icon_scale: float = 1.0) -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    GROUP_SIZE["value"] = text_size + 4
    EDGE_SIZE["value"] = text_size - 2
    target = OUT / name
    # diagrams sizes icon nodes as 1.4" wide x 1.9" tall (icon + label); scale both
    default_height = Node._height
    Node._height = default_height * icon_scale + (0.4 if icon_scale > 1 else 0)  # room for the label
    with Diagram(title, filename=str(target), outformat="svg", show=False, direction="LR",
                 graph_attr={**GRAPH, "fontsize": str(text_size * 2), **(graph or {})},
                 node_attr={**NODE, "fontsize": str(text_size), "width": str(1.4 * icon_scale)},
                 edge_attr={**EDGE, "fontsize": str(text_size - 1)}):
        build()
    Node._height = default_height
    sketchify(target.with_suffix(".svg"), target.with_suffix(".png"))
    print(f"Wrote {target.with_suffix('.png')}")


# ----------------------------------------------------------------------------- 1. platform
def platform() -> None:
    """Data flows left to right: sources and training feed the feature store, which the
    API serves to the clients on the right. One icon per component.

    Edges written with `<<` keep the arrow on the request direction (client → API → Redis)
    while ranking the nodes left to right, so the picture stays wide instead of tall."""
    with group("CI/CD · infra/Jenkinsfile", "grey"):
        jenkins = Jenkins("Jenkins\n9 stages")
        pytest = brand("pytest\n18 tests", "pytest")
        docker = Docker("Docker images\napi · web")

    with group("Platform · docker compose / Kubernetes (recsys-platform)", "violet", dashed=True, filled=False):
        with group("Lakehouse & ELT · pipelines/", "green"):
            raw = brand("online_retail.csv\nUCI / Kaggle", "kaggle")
            lake = brand("data/lakehouse\nParquet", "apacheparquet")
            pg = Postgresql("Postgres")
            dbt = Dbt("dbt\nstaging → marts")

        with group("MLOps · pipelines/training", "teal"):
            airflow = Airflow("Airflow\ndaily ELT · weekly retrain")
            fpg = brand("FP-Growth\nmlxtend", "pandas")
            ncf = brand("NCF trainer\nPyTorch", "pytorch")
            models = Storage("data/models\nrules.json · ncf.pt")

        with group("Streaming · apps/streaming", "yellow"):
            producer = Python("Stream producer\nview → cart → purchase")
            kafka = Kafka("Kafka\necom.events.raw")
            consumer = Server("Cart session consumer\nTTL 3600 s")

        with group("Serving · apps/api", "red"):
            redis = Redis("Redis feature store\ncarts · rules · NCF top-K")
            api = FastAPI("FastAPI gateway :8000\nhybrid 0.6 cart / 0.4 user")

    with group("Client & presentation", "blue"):
        web = React("React storefront :3000\napps/web")
        dash = brand("Streamlit dashboard :8501\napps/dashboard", "streamlit")
        users = Users("Shoppers & operators")

    # Lakehouse & ELT
    raw >> flow("ingest") >> lake
    raw >> soft("seed") >> pg >> flow("read") >> dbt
    airflow >> soft("01:00 daily ELT") >> dbt

    # Retraining & feature store sync
    airflow >> soft("Sun 02:00 retrain") >> [fpg, ncf]
    lake >> flow("baskets") >> fpg
    lake >> flow("interactions") >> ncf
    fpg >> flow("rules.json") >> models
    ncf >> flow("ncf_model.pt") >> models
    models >> flow("sync_redis_store") >> redis

    # Streaming
    lake >> soft("replay") >> producer
    producer >> flow("key = user_id") >> kafka >> flow("events") >> consumer
    consumer >> flow("HSET cart, TTL 3600 s") >> redis

    # Serving and clients (arrows point along the request)
    redis << flow("O(1) lookups") << api
    api << flow("REST /cart /recommend") << web
    api << dash
    web << flow("browse / add to basket") << users
    dash << users

    # CI/CD above the platform
    kafka >> Edge(style="invis") >> jenkins
    jenkins >> flow("1. test gate") >> pytest >> flow("2. build") >> docker
    docker >> flow("3. deploy", constraint="false") >> api
    docker >> flow("deploy UI", constraint="false") >> web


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
    render("architecture", "Hybrid RS · real-time streaming & hybrid recommender platform", platform,
           {"nodesep": "0.3", "ranksep": "1.0"}, text_size=22, icon_scale=1.8)
    render("pipeline-serving", "Serving · one basket change", serving, text_size=18)
    render("pipeline-streaming", "Streaming · events into the cart store", streaming, text_size=18)
    render("pipeline-elt", "Daily lakehouse ELT", elt, text_size=18)
    render("pipeline-training", "Weekly retrain & feature store sync", training, text_size=18)
    render("pipeline-cicd", "CI/CD · Jenkins", cicd, text_size=18)
