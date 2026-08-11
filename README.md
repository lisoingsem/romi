# ROMI.

ROMI is a private-first Khmer name romanization workspace. It supports one-name and batch conversion, editable results, device-local preferred spellings, recent history, copy, and CSV export.

Every generated result comes from the trained CADT/IDRI-LAB `khnlp` CRF model. The model weights and an exact TypeScript Viterbi decoder run inside the browser, so there is no predefined name dictionary, fallback rule table, Python server, paid API, or name upload. Device-local preferred spellings still take precedence.

## Run the web app

Requirements: Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

## Browser model

The browser-readable model is stored at `public/models/khnlp-romanizer.json`. Re-export a trusted upstream `model.bin` with:

```bash
python scripts/export_khnlp_model.py /path/to/model.bin public/models/khnlp-romanizer.json
```

See `public/models/README.md` and [docs/COMPLETION_PLAN.md](docs/COMPLETION_PLAN.md) for provenance, checksum, license caveat, evaluation guidance, and roadmap.

## Quality checks

```bash
npm run build
npm test
npm run lint
```

## Privacy

Model inference, preferred spellings, and history stay in the browser. Khmer names are not sent to a model API.
