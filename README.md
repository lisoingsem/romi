# ROMI.

ROMI is a private-first Khmer name romanization workspace. It supports one-name and batch conversion, editable results, device-local preferred spellings, recent history, copy, and CSV export.

The web app returns confirmed/reference spellings and never invents a fallback spelling. When the optional Python service is configured, unknown names can use the CADT/IDRI-LAB `khnlp` CRF model; approved device-local spellings always take precedence.

## Run the web app

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

## Connect the CRF model

1. Review the upstream model and repository license before redistributing it.
2. Place the official `model.bin` in `services/romanizer/models/model.bin`.
3. Build and run `services/romanizer/Dockerfile`.
4. Set `ROMI_MODEL_API_URL` for the web worker, for example `http://localhost:8000`.

The model is deliberately not committed: the current upstream GitHub repository has no detected repository license even though PyPI classifies the package as MIT. See [docs/COMPLETION_PLAN.md](docs/COMPLETION_PLAN.md) for the verified findings, production architecture, acceptance tests, and roadmap.

## Quality checks

```bash
npm run build
npm test
npm run lint
```

## Privacy

Without the model service, conversion and correction history stay in the browser. When a model service is configured, names are sent to that service for inference; production deployments should disable request-body logs and document retention policy.
