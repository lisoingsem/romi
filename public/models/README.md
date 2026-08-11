# ROMI browser model

`khnlp-romanizer.json` is a browser-readable export of the public CADT / IDRI-LAB
Khmer NLP Tools name-romanization CRF model. It contains trained CRF labels and
weights, not a dictionary of predefined personal names.

- Source: https://github.com/IDRI-LAB/Khmer-NLP-Tools
- Package: `khnlp` 0.0.3
- Source `model.bin` SHA-256:
  `22bc845d8eb86e0d7d9ab4e3cb6a9608d6894f32ee868e03aa2ab617d02b42f4`
- Exporter: `scripts/export_khnlp_model.py`

The package metadata classifies the project as MIT while also reporting its
license field as unknown. Confirm redistribution terms with CADT / IDRI-LAB
before using the exported weights outside this prototype.
