"""
Architecture and pipeline diagrams as code (mingrammer/diagrams), drawn in an Excalidraw style.

    pip install diagrams playwright   # Graphviz on PATH; Chromium or rsvg-convert for PNG
    python docs/architecture/architecture.py                    # every picture
    python docs/architecture/architecture.py architecture       # only the named ones

Writes to docs/images/:
    architecture.{svg,png}        the whole platform, one landscape picture
    pipeline-serving.{svg,png}    request path: storefront -> FastAPI -> Redis / NCF
    pipeline-streaming.{svg,png}  event replay -> Kafka -> cart session consumer -> Redis
    pipeline-elt.{svg,png}        Airflow daily_lakehouse_elt_pipeline + dbt models
    pipeline-training.{svg,png}   Airflow retrain_hybrid_recommender_pipeline
    pipeline-cicd.{svg,png}       Jenkins declarative pipeline (infra/Jenkinsfile)

Everything drawn here exists in the repository; labels name the real files, keys and topics.
For the hand-drawn labels install the Virgil font (https://github.com/excalidraw/virgil),
or point VIRGIL_FONT at a Virgil.woff2 / .ttf file.
"""

from __future__ import annotations

import sys
from pathlib import Path

from diagrams import Cluster, Diagram, Edge, Node
from diagrams.custom import Custom
from diagrams.generic.storage import Storage
from diagrams.onprem.analytics import Dbt
from diagrams.onprem.ci import Jenkins
from diagrams.onprem.client import User, Users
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


# Muted tones for groups in every diagram (same family as the reference sketch)
MUTED_GROUP = {
    "blue": "#dde7e9", "green": "#e4e2d8", "yellow": "#f1dcc3", "red": "#eedad6",
    "violet": "#e7dfe3", "teal": "#dfe6e1", "grey": "#ebe8e4",
}


def group(label: str, color: str, dashed: bool = False, filled: bool = True) -> Cluster:
    return Cluster(label, graph_attr={
        "bgcolor": MUTED_GROUP[color] if filled else "transparent", "pencolor": "#4d4a45", "penwidth": "1.6",
        "style": "rounded,dashed" if dashed else "rounded",
        "fontname": FONT, "fontsize": str(GROUP_SIZE["value"]), "fontcolor": "#1e1e1e",
        "labelloc": "b", "labeljust": "c", "margin": "26",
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
           icon_scale: float = 1.0, direction: str = "LR") -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    GROUP_SIZE["value"] = text_size + 4
    EDGE_SIZE["value"] = text_size - 2
    target = OUT / name
    # diagrams sizes icon nodes as 1.4" wide x 1.9" tall (icon + label); scale both
    default_height = Node._height
    Node._height = default_height * icon_scale + (0.4 if icon_scale > 1 else 0)  # room for the label
    with Diagram(title, filename=str(target), outformat="svg", show=False, direction=direction,
                 graph_attr={**GRAPH, "fontsize": str(text_size * 2), **(graph or {})},
                 node_attr={**NODE, "fontsize": str(text_size), "width": str(1.4 * icon_scale)},
                 edge_attr={**EDGE, "fontsize": str(text_size - 1)}):
        build()
    Node._height = default_height
    sketchify(target.with_suffix(".svg"), target.with_suffix(".png"))
    print(f"Wrote {target.with_suffix('.png')}")


# ----------------------------------------------------------------------------- 1. platform
# Muted zone colours (fill, outline) in the style of hand-drawn MLOps architecture sketches
ZONE = {
    "sand": ("#f1dcc3", "#5c4a36"),
    "mauve": ("#e7dfe3", "#4f474f"),
    "sage": ("#e4e2d8", "#4d4f47"),
    "rose": ("#eedad6", "#5a4846"),
    "mist": ("#dde7e9", "#3f4a4d"),
    "frame": ("transparent", "#3a3a3a"),
}


def zone(label: str, tone: str, size: int = 28) -> Cluster:
    """Big muted area with its name at the bottom, like 'Local Environment' in the reference."""
    fill, stroke = ZONE[tone]
    return Cluster(label, graph_attr={
        "bgcolor": fill, "pencolor": stroke, "penwidth": "1.6", "style": "rounded",
        "fontname": FONT, "fontsize": str(size), "fontcolor": "#1e1e1e",
        "labelloc": "b", "labeljust": "c", "margin": "30",
    })


def box(label: str, tone: str = "mist", size: int = 30) -> Node:
    """Text-only service or step box ('Test', 'Build Image', 'Deploy')."""
    fill, stroke = ZONE[tone]
    return Node(
        label, shape="box", style="rounded,filled", fillcolor=fill, color=stroke, penwidth="1.6",
        fontname=FONT, fontsize=str(size), fontcolor="#1e1e1e", margin="0.35,0.2",
        width="2.6", height="1.0", fixedsize="false", labelloc="c", imagescale="false",
    )


def n(number: int, text: str, dashed: bool = False, **kw) -> Edge:
    """Numbered step on an orthogonal edge (xlabel: ortho routing ignores plain labels)."""
    style = {"style": "dashed"} if dashed else {}
    return Edge(xlabel=f"{number}. {text}", fontsize=str(EDGE_SIZE["value"]), color=INK,
                fontcolor="#1e1e1e", **style, **kw)


def plain(dashed: bool = False, **kw) -> Edge:
    return Edge(color=INK, **({"style": "dashed"} if dashed else {}), **kw)


WAREHOUSE = "Warehouse · dbt"


def platform() -> None:
    """Whole platform in one picture, left to right in the order data moves, CI/CD underneath."""
    with Cluster("", graph_attr={"style": "rounded", "pencolor": ZONE["frame"][1], "penwidth": "2",
                                 "bgcolor": "transparent", "margin": "40"}):
        raw = brand("online_retail.csv", "kaggle")

        # warehouse on top, lakehouse at the bottom next to the streaming zone it feeds
        with zone("Data & training · pipelines/", "sand", size=34):
            with zone(WAREHOUSE, "rose", size=30):
                pg = Postgresql("Postgres")
                dbt = Dbt("staging → marts")
            airflow = Airflow("Airflow\ndaily 01:00 · Sun 02:00")
            ncf = brand("NCF · PyTorch", "pytorch")
            fpg = brand("FP-Growth", "pandas")
            lake = brand("Parquet lakehouse", "apacheparquet")
            models = Storage("rules.json · ncf_model.pt")

        with zone("Streaming · apps/streaming", "mist", size=34):
            producer = Python("stream producer")
            kafka = Kafka("ecom.events.raw")
            consumer = Server("cart consumer")

        with zone("Serving · docker compose / Kubernetes", "sage", size=34):
            redis = Redis("Redis feature store")
            api = FastAPI("Recommendation API\nhybrid 0.6 / 0.4")
            web = React("storefront :3000")
            dashboard = brand("dashboard :8501", "streamlit")
            k8s = brand("Kubernetes · infra/k8s", "kubernetes")

        shopper = Users("shopper")

        with zone("CI/CD · infra/Jenkinsfile", "mauve", size=34):
            engineer = User("ML engineer")
            jenkins = Jenkins("Jenkins")
            test = box("Test")
            build = box("Build Image")
            deploy = box("Deploy")
            registry = Docker("registry")

    # Data & training: left to right, ending in Redis
    raw >> flow("1  ingest") >> lake
    raw >> soft("seed") >> pg
    pg >> flow() >> dbt
    airflow >> soft("2  daily ELT", lhead=f"cluster_{WAREHOUSE}") >> dbt
    airflow >> soft("3  weekly retrain") >> fpg
    airflow >> soft() >> ncf
    lake >> flow() >> fpg
    lake >> flow() >> ncf
    fpg >> flow("4  artifacts") >> models
    ncf >> flow() >> models
    models >> flow("5  sync rules, NCF top-K") >> redis

    # Streaming
    lake >> soft("6  replay events") >> producer
    producer >> flow("7  key = user_id") >> kafka >> flow("poll") >> consumer
    consumer >> flow("8  HSET cart\nTTL 1h") >> redis

    # Serving: requests come in from the right, so these edges are laid out right to left
    # (`<<` keeps that layout but draws the arrowhead at the tail: shopper -> storefront -> API -> Redis)
    redis << flow("11  O(1) lookups") << api
    api << flow("10  /cart /recommend") << web
    api << flow() << dashboard
    web << flow("9  browse, basket") << shopper
    api >> Edge(style="invis") >> k8s

    # CI/CD: one row along the bottom
    engineer >> flow("12  push") >> jenkins >> flow() >> test >> flow() >> build
    build >> flow("13  push images") >> registry >> flow() >> deploy
    deploy >> flow("14  kubectl apply", constraint="false") >> k8s
    k8s >> soft("runs api · web · consumer", constraint="false") >> api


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
        k8s = brand("production k8s", "kubernetes")

    api = FastAPI("FastAPI")

    jenkins >> flow("1  checkout\n2  lint ‖ build web") >> pytest
    pytest >> flow("3  tests\n4  model gate\n5  optional retrain") >> docker
    docker >> flow("6  build") >> trivy
    trivy >> flow("7  scan · 8  deploy") >> compose
    trivy >> flow("8  deploy") >> k8s
    compose >> flow("9  probe") >> api
    k8s >> api


if __name__ == "__main__":
    # python architecture.py [name ...]   renders only the named pictures
    pictures = {
        "architecture": lambda: render("architecture", "", platform,
                                       {"nodesep": "0.6", "ranksep": "1.0", "compound": "true"},
                                       text_size=28, icon_scale=1.4),
        "pipeline-serving": lambda: render("pipeline-serving", "Serving · one basket change", serving, text_size=18),
        "pipeline-streaming": lambda: render("pipeline-streaming", "Streaming · events into the cart store",
                                             streaming, text_size=18),
        "pipeline-elt": lambda: render("pipeline-elt", "Daily lakehouse ELT", elt, text_size=18),
        "pipeline-training": lambda: render("pipeline-training", "Weekly retrain & feature store sync",
                                            training, text_size=18),
        "pipeline-cicd": lambda: render("pipeline-cicd", "CI/CD · Jenkins", cicd, text_size=18),
    }
    for name in sys.argv[1:] or pictures:
        pictures[name]()
