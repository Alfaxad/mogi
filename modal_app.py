"""Modal deployment for Mogi backend (CPU-only).

Deploy:
    modal deploy modal_app.py

Set secrets first:
    modal secret create mogi-secrets \
        MISTRAL_API_KEY=your_key \
        ELEVENLABS_API_KEY=your_key
"""

import modal

app = modal.App("mogi-backend")

mogi_image = (
    modal.Image.debian_slim(python_version="3.11")
    .pip_install(
        "fastapi>=0.115.0",
        "uvicorn[standard]>=0.30.0",
        "websockets>=13.0",
        "mistralai>=1.0.0",
        "elevenlabs>=1.0.0",
        "httpx>=0.27.0",
        "python-dotenv>=1.0.0",
        "pydantic>=2.9.0",
        "numpy>=1.26.0",
    )
    .add_local_dir("backend/src", remote_path="/root/src")
    .add_local_dir("backend/data", remote_path="/root/data")
)


@app.function(
    image=mogi_image,
    secrets=[modal.Secret.from_name("mogi-secrets")],
    scaledown_window=300,
    min_containers=1,
)
@modal.concurrent(max_inputs=100)
@modal.asgi_app()
def fastapi_app():
    import sys

    sys.path.insert(0, "/root/src")
    from mogi.server import app as mogi_app

    return mogi_app
