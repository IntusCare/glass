"""The redactor: text in, spans of PHI out. It stores nothing and logs no text."""

import hmac
import logging
import os
from functools import lru_cache

from fastapi import FastAPI, Header, HTTPException
from pydantic import BaseModel

LARGE_MODEL = "en_core_web_lg"
MEDIUM_MODEL = "en_core_web_md"

# Presidio entity types that are not PHI on their own.
IGNORED_ENTITIES = {"NRP"}

log = logging.getLogger("redactor")
app = FastAPI(title="redactor", docs_url=None, redoc_url=None, openapi_url=None)


class DetectRequest(BaseModel):
    text: str


class Span(BaseModel):
    start: int
    end: int
    entity_type: str
    score: float


class DetectResponse(BaseModel):
    spans: list[Span]
    model: str


def model_name() -> str:
    return os.environ.get("REDACTOR_MODEL", LARGE_MODEL)


@lru_cache(maxsize=1)
def analyzer():
    from presidio_analyzer import AnalyzerEngine
    from presidio_analyzer.nlp_engine import NlpEngineProvider

    name = model_name()
    if name != LARGE_MODEL:
        log.warning(
            "Running %s, not %s: expect more missed names. "
            "Enable Vercel Large Functions and unset REDACTOR_MODEL to use the large model.",
            name,
            LARGE_MODEL,
        )
    engine = NlpEngineProvider(
        nlp_configuration={
            "nlp_engine_name": "spacy",
            "models": [{"lang_code": "en", "model_name": name}],
        }
    ).create_engine()
    return AnalyzerEngine(nlp_engine=engine, supported_languages=["en"])


def require_caller(authorization: str | None) -> None:
    secret = os.environ.get("REDACTOR_SECRET", "")
    presented = (authorization or "").removeprefix("Bearer ")
    if not secret or not hmac.compare_digest(presented.encode(), secret.encode()):
        raise HTTPException(status_code=401, detail="unauthorized")


@app.post("/detect")
def detect(
    body: DetectRequest, authorization: str | None = Header(default=None)
) -> DetectResponse:
    require_caller(authorization)
    results = analyzer().analyze(text=body.text, language="en")
    spans = [
        Span(start=r.start, end=r.end, entity_type=r.entity_type, score=r.score)
        for r in sorted(results, key=lambda r: (r.start, r.end))
        if r.entity_type not in IGNORED_ENTITIES
    ]
    return DetectResponse(spans=spans, model=model_name())


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "model": model_name()}
