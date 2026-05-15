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
from diagrams.aws.security import Cognito, KMS, SecretsManager
from diagrams.aws.storage import S3
from diagrams.onprem.client import User

graph_attr = {
    "splines": "ortho",   # right-angle turns
    "nodesep": "0.5",
    "ranksep": "1.0",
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
    end_user = User("End User\n(chat)")
    operator = User("Operator\n(webconsole)")

    with Cluster("Chat Edge"):
        cf = CloudFront("CloudFront")
        spa = S3("SPA Bundle")

    with Cluster("Webconsole Edge"):
        wc_cf = CloudFront("CloudFront\n(OAC)")
        wc_edge = Lambda("BodyHash\nLambda@Edge")

    with Cluster("Auth"):
        cognito = Cognito("Cognito\n(User + Identity Pool)")

    with Cluster("Application"):
        chat = Lambda("Chat Lambda\n(Function URL)")
        threads = Dynamodb("Thread Table")

    # Webconsole — TanStack Start SSR. Tenant-agnostic chat path stays separate:
    # only this lambda touches the webconsole tables (see project memory).
    with Cluster("Webconsole"):
        wc_fn = Lambda("Webconsole Lambda\n(TanStack Start SSR,\nFunction URL — IAM)")
        wc_db = Dynamodb("Webconsole Tables\n(DynamoDB today,\nPostgres planned)")

    llm = Bedrock("Claude Sonnet 4")

    # Per-agent: Runtime + Memory + KB are deployed once per (tenant, agent).
    with Cluster("demo/weather"):
        demo_runtime = Bedrock("AgentCore Runtime")
        demo_memory = Bedrock("AgentCore Memory")
        with Cluster("Knowledge Base"):
            demo_kb = Bedrock("KB")
            demo_vec = S3("S3 Vectors\n(bucket + index)")
            demo_docs = S3("Docs Bucket")

    with Cluster("mab/booking"):
        mab_runtime = Bedrock("AgentCore Runtime")
        mab_memory = Bedrock("AgentCore Memory")
        with Cluster("Knowledge Base"):
            mab_kb = Bedrock("KB")
            mab_vec = S3("S3 Vectors\n(bucket + index)")
            mab_docs = S3("Docs Bucket")

    with Cluster("Security"):
        secret = SecretsManager("Secrets Manager")
        oauth = Dynamodb("OAuth Token Cache")
        kms = KMS("KMS (Prod only)")

    with Cluster("External APIs"):
        meteo = InternetAlt1("Open-Meteo")
        mabdsp = InternetAlt1("MAB DSP")

    # SPA delivery (browser loads static assets via CloudFront).
    end_user >> cf >> spa

    # Chat path (browser POSTs to Lambda Function URL directly; CORS-allowed).
    spa >> Edge(label="POST /chat") >> chat
    chat >> Edge(style="dashed", label="GetId / JWT verify") >> cognito
    chat >> threads
    chat >> Edge(label="InvokeAgentRuntime") >> demo_runtime
    chat >> Edge(label="InvokeAgentRuntime") >> mab_runtime

    # Webconsole path: CloudFront → Function URL (OAC SigV4). The body-hash
    # Lambda@Edge runs on viewer-request to add x-amz-content-sha256 so
    # SigV4 verification succeeds for browser POSTs.
    operator >> wc_cf
    wc_cf >> Edge(style="dashed", label="viewer request") >> wc_edge
    wc_cf >> Edge(label="OAC SigV4") >> wc_fn
    wc_fn >> Edge(style="dashed", label="OIDC / JWT verify") >> cognito
    wc_fn >> Edge(label="repository") >> wc_db

    # demo/weather agent fan-out.
    demo_runtime >> llm
    demo_runtime >> demo_memory
    demo_runtime >> Edge(label="Retrieve") >> demo_kb
    demo_kb >> demo_vec
    demo_kb >> demo_docs
    demo_runtime >> meteo

    # mab/booking agent fan-out.
    mab_runtime >> llm
    mab_runtime >> mab_memory
    mab_runtime >> Edge(label="Retrieve") >> mab_kb
    mab_kb >> mab_vec
    mab_kb >> mab_docs
    mab_runtime >> mabdsp
    mab_runtime >> oauth
    mab_runtime >> secret

    # Prod-only CMK encryption (Memory, KB, Vector bucket, Docs bucket).
    for node in (demo_memory, demo_kb, demo_vec, demo_docs,
                 mab_memory, mab_kb, mab_vec, mab_docs):
        node >> Edge(style="dashed") >> kms
