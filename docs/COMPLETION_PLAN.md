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
- The product accurately states whether a result came from the trained CADT
  model or a spelling approved on the current device.
- No paid LLM or third-party name API is required.

## 2. What was verified

The supplied concept was directionally correct, but three implementation constraints matter:

1. `khnlp` 0.0.3 exists on PyPI and documents Khmer name romanization.
2. Its wheel contains Python inference code but does **not** contain `model.bin`. The official repository stores the model separately at `khnlp/inference/romanize/model.bin` (743,486 bytes when checked).
3. The package pins legacy Python dependencies. ROMI avoids shipping that
   runtime by exporting the trained CRF labels, state weights, and transition
   weights to JSON, then performing the same feature extraction and Viterbi
   decoding in TypeScript.

The GitHub repository currently has no detected repository license or root
license file. PyPI shows an MIT classifier, but its wheel metadata also reports
`License: UNKNOWN`. The exported model is included for this prototype with
source attribution and a pinned checksum. Obtain explicit redistribution
confirmation from IDRI-LAB/CADT before treating this as a commercial release.

The 2017 research reports 7,658 aligned name-romanization instances and 0.99 grapheme-level precision for CRF/SVM approaches. Grapheme precision is not the same as exact full-name accuracy, so ROMI still needs a product-specific evaluation set.

## 3. Implemented now

### Web experience

- Responsive ROMI brand and landing experience.
- One-name conversion with Unicode NFC normalization and whitespace cleanup.
- Clear rejection of Latin-only input.
- Trained CADT/IDRI-LAB CRF inference for every generated result.
- Exact TypeScript port of the upstream feature extraction and CRF Viterbi
  prediction behavior.
- No predefined Khmer-name dictionary and no rule-based fallback.
- `សៀង លក្ខិណា` → `Sieng Leakhena` directly from the trained model.
- Editable Latin result and one-click copy.
- Preferred full-name spellings stored on the current device.
- Recent on-device history.
- Batch conversion for up to 100 names.
- Copy-all and UTF-8 CSV export.
- Keyboard workflows: Enter for one name; Command/Ctrl + Enter for batch.
- Reduced-motion support, visible labels, status announcements, and responsive mobile layout.

### On-device model architecture

- A 339 KB browser-readable export of the trained CRF model.
- Lazy, cached model loading on the first conversion.
- Browser-side feature extraction and Viterbi decoding.
- Device-approved full-name spelling → trained model; there is no third path.
- No server request contains the Khmer name.

## 4. Production architecture

```text
Browser
  ├─ approved spelling found → return immediately
  └─ no approved spelling
       ↓
Load cached khnlp CRF weights (339 KB on first use)
       ↓
TypeScript feature extraction + Viterbi decoding
       ↓
Editable Latin result

Optional later:
Authenticated correction submission → moderation queue → approved shared dictionary
```

The model runs entirely in the visitor's browser. This removes model-server
latency, hosting cost, request logging, and availability dependencies. The
static model asset is cacheable and shared by single and batch conversion.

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
- Keep inference inside the browser; do not add name-bearing analytics events.
- Publish a plain-language privacy statement before public launch.
- Cap payload size, line count, and character count (already enforced at the app boundary).
- Regenerate the JSON only from the trusted checksum-pinned model. Python
  pickle is code-execution capable, so never run the exporter on user uploads.
- Monitor model-load errors and client latency without recording raw names.

## 8. Delivery phases

### Phase 0 — completed in this repository

- Product identity and responsive converter.
- Browser-side trained CRF model with no predefined name dictionary or fallback.
- Preferred spelling memory, history, batch, copy, and CSV.
- Reproducible model exporter, pinned provenance, and parity tests against the
  original Python inference output.
- Build tests, metadata, social card, and implementation documentation.

### Phase 1 — model validation

- Obtain written license/redistribution confirmation.
- Pin the official model checksum.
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
