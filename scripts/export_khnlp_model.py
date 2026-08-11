"""Export the trusted khnlp sklearn-crfsuite model for browser inference."""

from __future__ import annotations

import json
import pickle
import sys
from collections import defaultdict
from pathlib import Path


def main() -> None:
    if len(sys.argv) != 3:
        raise SystemExit("usage: export_khnlp_model.py MODEL_BIN OUTPUT_JSON")

    model_path = Path(sys.argv[1])
    output_path = Path(sys.argv[2])

    # model.bin is a pickle; only run this exporter with the trusted CADT file.
    with model_path.open("rb") as reader:
        model = pickle.load(reader)

    labels = list(model.classes_)
    label_indexes = {label: index for index, label in enumerate(labels)}
    state = defaultdict(list)
    for (attribute, label), weight in model.state_features_.items():
        state[attribute].append([label_indexes[label], weight])

    transitions = [
        [label_indexes[source], label_indexes[target], weight]
        for (source, target), weight in model.transition_features_.items()
    ]

    payload = {
        "format": "romi-khnlp-crf-v1",
        "labels": labels,
        "state": state,
        "transitions": transitions,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )


if __name__ == "__main__":
    main()
