from __future__ import annotations

import os
import unicodedata
from functools import lru_cache
from pathlib import Path
from typing import Dict, List

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field, validator

try:
    from khnlp.romanize import Romanizer
except ImportError:  # pragma: no cover - surfaced by the health endpoint
    Romanizer = None


class RomanizeRequest(BaseModel):
    names: List[str] = Field(..., min_items=1, max_items=100)

    @validator("names")
    def validate_names(cls, names: List[str]) -> List[str]:
        normalized = [unicodedata.normalize("NFC", name).strip() for name in names]
        if any(not name or len(name) > 80 for name in normalized):
            raise ValueError("Each name must contain 1–80 characters")
        return normalized


@lru_cache(maxsize=1)
def get_romanizer():
    model_path = Path(os.getenv("ROMI_MODEL_PATH", "/app/models/model.bin"))
    if Romanizer is None:
        raise RuntimeError("khnlp is not installed")
    if not model_path.is_file():
        raise RuntimeError(f"model not found at {model_path}")
    return Romanizer(str(model_path))


app = FastAPI(title="ROMI model service", version="1.0.0", docs_url=None, redoc_url=None)


@app.get("/health")
def health() -> Dict[str, str]:
    try:
        get_romanizer()
    except Exception as exc:
        return {"status": "degraded", "detail": str(exc)}
    return {"status": "ok", "engine": "khnlp-crf"}


@app.post("/v1/romanize")
def romanize(payload: RomanizeRequest) -> Dict[str, List[Dict[str, str]]]:
    try:
        engine = get_romanizer()
        outputs = engine.romanize(payload.names)
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Romanization model is unavailable") from exc

    if isinstance(outputs, str):
        outputs = [outputs]
    return {
        "results": [
            {"khmer": khmer, "latin": latin, "engine": "khnlp-crf"}
            for khmer, latin in zip(payload.names, outputs)
        ]
    }
