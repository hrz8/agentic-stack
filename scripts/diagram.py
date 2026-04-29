"""
Generate the TWAI architecture diagram as docs/architecture.png.

Run from the repo root:
    uv run --with diagrams scripts/diagram.py

Requires Graphviz (`brew install graphviz`).
"""

from diagrams import Cluster, Diagram, Edge
from diagrams.aws.compute import Lambda
from diagrams.aws.database import Dynamodb
from diagrams.aws.general import InternetAlt1
from diagrams.aws.ml import Bedrock
from diagrams.aws.network import CloudFront
from diagrams.aws.security import KMS, SecretsManager
from diagrams.aws.storage import S3
from diagrams.onprem.client import User

graph_attr = {
    "splines": "ortho",   # right-angle turns
    "nodesep": "0.6",
    "ranksep": "1.2",
    "pad": "0.5",
    "bgcolor": "white",
    "fontsize": "14",
}

with Diagram(
    "TWAI Architecture",
    filename="docs/architecture",
    show=False,
    direction="LR",
    graph_attr=graph_attr,
):
    user = User("User")

    with Cluster("Edge"):
        cf = CloudFront("CloudFront")
        spa = S3("SPA Bundle")

    with Cluster("Application"):
        chat = Lambda("Chat Lambda")
        threads = Dynamodb("Thread Table")

    with Cluster("Bedrock AgentCore"):
        weather = Bedrock("Weather Agent")
        mab = Bedrock("MAB Booking Agent")
        memory = Dynamodb("AgentCore Memory")

    llm = Bedrock("Claude Sonnet 4")

    with Cluster("Security"):
        secret = SecretsManager("Secrets Manager")
        oauth = Dynamodb("OAuth Token Cache")
        kms = KMS("KMS (Prod only)")

    with Cluster("External APIs"):
        meteo = InternetAlt1("Open-Meteo")
        mabdsp = InternetAlt1("MAB DSP")

    user >> cf >> spa
    spa >> chat
    chat >> threads
    chat >> weather
    chat >> mab

    weather >> llm
    mab >> llm
    weather >> memory
    mab >> memory
    weather >> meteo
    mab >> mabdsp

    mab >> oauth
    mab >> secret
    memory >> Edge(style="dashed") >> kms
