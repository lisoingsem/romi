# ROMI completion plan

## 1. Product definition

ROMI turns a Khmer personal name into a practical Latin spelling, lets the person correct it, and makes that approved spelling win in future conversions.

The key product principle is that romanization is a suggestion, not identity truth. Cambodian names often have multiple accepted Latin spellings. ROMI must never imply that a statistical output overrides the spelling a person uses on passports, school records, bank accounts, or other official documents.

### Primary users

- Cambodian people checking or sharing a Latin spelling of their name.
- Staff processing contact lists, school rosters, event lists, or CRM imports.
- Developers who need a small Khmer-name romanization API.

### Version-one success criteria

- A new visitor can convert one name in under ten seconds.
- A user can edit and remember their preferred full-name spelling.
- A user can convert up to 100 newline-separated names and export UTF-8 CSV.
- Khmer input, mixed spacing, empty input, and non-Khmer input produce predictable behavior.
- The product accurately states which source produced a result: user-approved,
  confirmed reference, or the optional CADT model.
- No paid LLM or third-party name API is required.

## 2. What was verified

The supplied concept was directionally correct, but three implementation constraints matter:

1. `khnlp` 0.0.3 exists on PyPI and documents Khmer name romanization.
2. Its wheel contains Python inference code but does **not** contain `model.bin`. The official repository stores the model separately at `khnlp/inference/romanize/model.bin` (743,486 bytes when checked).
3. The package pins `scikit-learn==0.23.2` and `sklearn-crfsuite==0.3.6`. That is a legacy runtime, so the model service is isolated on Python 3.8 instead of being installed into a current general-purpose backend.

The GitHub repository currently has no detected repository license or root license file. PyPI shows an MIT classifier, but its wheel metadata also reports `License: UNKNOWN`. Before the model is redistributed in a public product or container, obtain explicit confirmation from IDRI-LAB/CADT or legal counsel. For that reason this repository provides a model-ready service but does not commit the binary.

The 2017 research reports 7,658 aligned name-romanization instances and 0.99 grapheme-level precision for CRF/SVM approaches. Grapheme precision is not the same as exact full-name accuracy, so ROMI still needs a product-specific evaluation set.

## 3. Implemented now

### Web experience

- Responsive ROMI brand and landing experience.
- One-name conversion with Unicode NFC normalization and whitespace cleanup.
- Clear rejection of Latin-only input.
- Curated reference dictionary for common Cambodian name components.
- No generated browser fallback: unknown names remain blank and ask for the
  spelling shown on the person's ID or passport.
- Reference spellings and visible alternatives for names with established
  variants; for example `សៀង លក្ខិណា` → `Sieng Leakhena`, with `Seang
  Leakhena` offered as an alternative.
- Editable Latin result and one-click copy.
- Preferred full-name spellings stored on the current device.
- Recent on-device history.
- Batch conversion for up to 100 names.
- Copy-all and UTF-8 CSV export.
- Keyboard workflows: Enter for one name; Command/Ctrl + Enter for batch.
- Reduced-motion support, visible labels, status announcements, and responsive mobile layout.

### Model-ready architecture

- Same-origin `/api/romanize` proxy with validation, an eight-second timeout, and safe upstream errors.
- Optional FastAPI inference service that loads the model once and accepts one or many names.
- A Python 3.8 container isolates the model's legacy dependency pins.
- Lookup order: approved spelling → confirmed reference → connected model. If
  none exists, ROMI does not guess.
- No model binary or personal-name data committed to source control.

## 4. Production architecture

```text
Browser
  ├─ approved spelling found → return immediately
  └─ no approved spelling
       ↓
Web app /api/romanize
  ├─ model configured → Python inference service → khnlp CRF → model.bin
  └─ unavailable/error → ask for the person's official spelling

Optional later:
Authenticated correction submission → moderation queue → approved shared dictionary
```

The public web app and Python model service should deploy independently. The web app remains fast and usable when the inference service is down. The model service should have no public write endpoints, no request-body logs, strict CORS/network policy, rate limits, and health checks.

## 5. Data and correction strategy

### Current release

Corrections are exact full-name mappings stored on the user's device. This avoids accidental global overrides: one person's preferred `Sovann` must not silently replace another person's preferred `Sovan`.

### Shared dictionary phase

Do not let anonymous corrections immediately affect every user. Add:

- Signed-in correction submission.
- `pending`, `approved`, and `rejected` states.
- Reviewer identity and audit timestamps.
- Exact-name and component-level scopes.
- Source/provenance and reason fields.
- Export, rollback, and abuse-rate limits.

Suggested records:

- `corrections(id, khmer_nfc, latin, scope, status, submitted_by, reviewed_by, created_at, reviewed_at)`
- Unique approved index on `(khmer_nfc, latin, scope)`.
- Lookup index on `(khmer_nfc, status)`.

## 6. Evaluation plan

Before calling the product accurate, create a permissioned test set of at least 500 real Cambodian names. Keep training/model data separate from the product test set.

Measure:

- Exact full-name match against a person's stated Latin spelling.
- Component-level exact match.
- Character error rate.
- Top-two acceptability if future engines provide alternatives.
- Correction rate: percentage of outputs users edit.
- Coverage by name length, rare characters, spacing pattern, and province/dialect where ethical and available.
- P50/P95 inference latency and batch latency.

Review failures with Khmer language experts. Never infer accuracy from a handful of attractive examples.

### Initial acceptance set

Include at least:

- Common components: `សុខ`, `សុវណ្ណ`, `ស្រី`, `ពេជ្រ`, `វិសាល`, `ដារ៉ា`.
- One-part, two-part, and three-part names.
- Extra spaces and composed/decomposed Unicode where applicable.
- Rare consonant clusters and dependent vowels.
- Mixed Khmer/Latin input.
- Khmer punctuation and zero-width characters.
- Duplicate lines in a batch.
- Names at 1, 80, and more than 80 characters.

## 7. Security, privacy, and reliability

- Treat names as personal data even when no account exists.
- Disable proxy and inference request-body logging.
- Do not store inference requests by default.
- Publish a plain-language privacy statement before public launch.
- Rate-limit by IP/session at the edge; set lower limits on batch requests.
- Cap payload size, line count, and character count (already enforced at the app boundary).
- Keep the pickled model immutable and load only a trusted, checksum-verified file. Python pickle is code-execution capable; never accept a model upload from users.
- Run the model container as a non-root user in production and scan its legacy dependencies.
- Add uptime, latency, error-rate, and unknown-name-rate monitoring without recording raw names.

## 8. Delivery phases

### Phase 0 — completed in this repository

- Product identity and responsive converter.
- Confirmed local reference lookup with no generated fallback.
- Preferred spelling memory, history, batch, copy, and CSV.
- Model proxy and isolated FastAPI service.
- Build tests, metadata, social card, and implementation documentation.

### Phase 1 — model activation

- Obtain written license/redistribution confirmation.
- Pin the official model checksum.
- Build the Python 3.8 container in CI.
- Deploy it privately and configure `ROMI_MODEL_API_URL`.
- Run the 500-name evaluation and publish honest metrics.
- Add alternative spellings only if supported by evidence, not invented heuristics.

### Phase 2 — trusted corrections

- Add accounts and server-backed per-user correction sync.
- Build a moderated shared correction queue.
- Add correction import/export and audit history.
- Create an admin review screen for Khmer language reviewers.

### Phase 3 — production scale

- Add API keys and documented rate limits for developer access.
- Add CSV upload with column mapping and downloadable error report.
- Cache only normalized non-sensitive shared dictionary lookups.
- Introduce model/version labels and safe rollback.
- Run accessibility review, penetration test, dependency scan, backup restore test, and load test.

## 9. Explicit non-goals for version one

- Claiming an official or passport-authoritative spelling.
- Translating ordinary Khmer sentences.
- Latin-to-Khmer conversion.
- Training a new neural network before measuring the CRF baseline.
- Using an LLM for every name.
- Globally applying unreviewed anonymous corrections.

## 10. Definition of done for public launch

- Model redistribution permission documented.
- Exact model SHA-256 pinned and verified at deployment.
- Evaluation target agreed with a Khmer language expert and met.
- Mobile, keyboard, screen-reader, and major-browser checks passed.
- Privacy notice and retention policy published.
- Rate limiting and no-body logging verified.
- Monitoring and rollback tested.
- Batch CSV round-trip verified with Excel and Google Sheets.
- Support path exists for users to report an incorrect or harmful spelling.
