"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  containsKhmer,
  escapeCsvField,
  lookupApprovedSpelling,
  normalizeKhmerName,
  parseBatchNames,
  safeGetStorage,
  safeSetStorage,
  type RomanizationResult,
} from "./romanizer";
import { romanizeWithModel } from "./modelRomanizer";

type Mode = "single" | "batch";

const CORRECTIONS_KEY = "romi-corrections-v1";
const HISTORY_KEY = "romi-history-v1";

type HistoryItem = { input: string; output: string; createdAt: string };

const examples = ["សែម លីស័ង", "សុខ វិសាល", "សុវណ្ណ ដារ៉ា", "ចាន់ ស្រី"];

export function RomiApp() {
  const [mode, setMode] = useState<Mode>("single");
  const [input, setInput] = useState("");
  const [batchInput, setBatchInput] = useState("");
  const [corrections, setCorrections] = useState<Record<string, string>>(() =>
    safeGetStorage(CORRECTIONS_KEY, {})
  );
  const [history, setHistory] = useState<HistoryItem[]>(() =>
    safeGetStorage(HISTORY_KEY, [])
  );
  const [result, setResult] = useState<RomanizationResult>(() =>
    lookupApprovedSpelling("")
  );
  const [editedOutput, setEditedOutput] = useState("");
  const [batchResults, setBatchResults] = useState<RomanizationResult[]>([]);
  const [isConverting, setIsConverting] = useState(false);
  const [isBatchConverting, setIsBatchConverting] = useState(false);
  const [message, setMessage] = useState("");

  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cleanup timers on unmount
  useEffect(
    () => () => {
      if (messageTimer.current) clearTimeout(messageTimer.current);
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    },
    []
  );

  const inputError =
    input.trim() && !containsKhmer(input)
      ? "Enter a name using Khmer script."
      : "";

  const batchCount = useMemo(
    () => parseBatchNames(batchInput).length,
    [batchInput]
  );

  function notify(text: string) {
    setMessage(text);
    if (messageTimer.current) clearTimeout(messageTimer.current);
    messageTimer.current = setTimeout(() => setMessage(""), 2400);
  }

  function rememberHistory(nextResult: RomanizationResult) {
    if (!nextResult.input || !nextResult.output) return;
    const item = {
      input: nextResult.input,
      output: nextResult.output,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...history.filter((old) => old.input !== item.input)].slice(
      0,
      6
    );
    setHistory(next);
    safeSetStorage(HISTORY_KEY, next);
  }

  async function convertSingle(
    rawTargetInput = input,
    activeCorrections = corrections
  ) {
    const cleanInput = normalizeKhmerName(rawTargetInput);
    if (!cleanInput) {
      setResult({ input: "", output: "", source: "unavailable" });
      setEditedOutput("");
      return;
    }

    const nextResult = lookupApprovedSpelling(cleanInput, activeCorrections);
    setResult(nextResult);

    if (nextResult.source === "approved") {
      setEditedOutput(nextResult.output);
      rememberHistory(nextResult);
      return;
    }

    setIsConverting(true);
    try {
      const output = await romanizeWithModel(cleanInput);
      const modelResult: RomanizationResult = {
        input: cleanInput,
        output,
        source: "model",
      };
      setResult(modelResult);
      setEditedOutput(output);
      rememberHistory(modelResult);
    } catch {
      notify("The trained model could not load. Please try again.");
    } finally {
      setIsConverting(false);
    }
  }

  function handleInputChange(value: string) {
    setInput(value);

    const clean = normalizeKhmerName(value);
    if (!clean) {
      setResult({ input: "", output: "", source: "unavailable" });
      setEditedOutput("");
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      return;
    }

    // Check immediate local user override
    const approved = lookupApprovedSpelling(clean, corrections);
    if (approved.source === "approved") {
      setResult(approved);
      setEditedOutput(approved.output);
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
      return;
    }

    // Prepare pending result state
    setResult({ input: clean, output: "", source: "unavailable" });

    // Schedule debounced background model conversion
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    if (containsKhmer(value)) {
      debounceTimer.current = setTimeout(() => {
        void convertSingle(value, corrections);
      }, 350);
    }
  }

  async function convertBatch() {
    const names = parseBatchNames(batchInput);
    if (!names.length) return;
    setIsBatchConverting(true);
    try {
      const next = await Promise.all(
        names.map(async (name): Promise<RomanizationResult> => {
          const localResult = lookupApprovedSpelling(name, corrections);
          if (localResult.source === "approved") return localResult;
          return {
            input: name,
            output: await romanizeWithModel(name),
            source: "model",
          };
        })
      );
      setBatchResults(next);
      notify(`${next.length} ${next.length === 1 ? "name" : "names"} converted`);
    } catch {
      notify("The trained model could not load. Please try again.");
    } finally {
      setIsBatchConverting(false);
    }
  }

  async function copyText(text: string) {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied to clipboard");
    } catch {
      notify("Copying to clipboard failed");
    }
  }

  function saveCorrection() {
    const cleanInput = normalizeKhmerName(input);
    const cleanOutput = editedOutput.trim().replace(/\s+/g, " ");
    if (!cleanInput || !cleanOutput) return;

    const nextCorrections = { ...corrections, [cleanInput]: cleanOutput };
    const nextResult: RomanizationResult = {
      input: cleanInput,
      output: cleanOutput,
      source: "approved",
    };

    setCorrections(nextCorrections);
    setResult(nextResult);
    safeSetStorage(CORRECTIONS_KEY, nextCorrections);
    rememberHistory(nextResult);
    notify("Preferred spelling remembered");
  }

  function clearCorrection() {
    const cleanInput = normalizeKhmerName(input);
    if (!cleanInput || !corrections[cleanInput]) return;

    const nextCorrections = { ...corrections };
    delete nextCorrections[cleanInput];

    setCorrections(nextCorrections);
    safeSetStorage(CORRECTIONS_KEY, nextCorrections);
    void convertSingle(cleanInput, nextCorrections);
    notify("Preferred spelling removed");
  }

  function downloadCsv() {
    if (!batchResults.length) return;
    const rows = [
      '"Khmer name","Latin name","Source"',
      ...batchResults.map((item) =>
        [
          escapeCsvField(item.input),
          escapeCsvField(item.output),
          escapeCsvField(item.source),
        ].join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "romi-names.csv";
    anchor.click();
    URL.revokeObjectURL(url);
    notify("CSV downloaded");
  }

  function chooseExample(name: string) {
    setMode("single");
    setInput(name);
    void convertSingle(name);
  }

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="ROMI home">
          ROMI<span>.</span>
        </a>
        <div className="status-pill">
          <span aria-hidden="true" /> Public · no login
        </div>
        <a className="about-link" href="#how-it-works">
          How it works <span>↘</span>
        </a>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">ខ្មែរ → Latin</p>
          <h1>
            Your Khmer name,
            <br />
            <em>in Latin.</em>
          </h1>
          <p className="lede">
            Type a Khmer name. Get a Latin spelling instantly—without an account.
          </p>
          <div className="example-list" aria-label="Try an example">
            <span>Try one</span>
            {examples.map((name) => (
              <button
                key={name}
                onClick={() => chooseExample(name)}
                lang="km"
                type="button"
              >
                {name}
              </button>
            ))}
          </div>
        </div>

        <section className="converter" aria-labelledby="converter-title">
          <div className="converter-topline">
            <div>
              <p className="kicker">Khmer → Latin</p>
              <h2 id="converter-title">Type your name.</h2>
            </div>
            <span className="step-number">01</span>
          </div>

          <div className="tabs" role="tablist" aria-label="Conversion mode">
            <button
              role="tab"
              type="button"
              aria-selected={mode === "single"}
              className={mode === "single" ? "active" : ""}
              onClick={() => setMode("single")}
            >
              One name
            </button>
            <button
              role="tab"
              type="button"
              aria-selected={mode === "batch"}
              className={mode === "batch" ? "active" : ""}
              onClick={() => setMode("batch")}
            >
              Many names <span>up to 100</span>
            </button>
          </div>

          {mode === "single" ? (
            <div className="single-panel" role="tabpanel">
              <label className="field-label" htmlFor="khmer-name">
                Khmer name · ឈ្មោះខ្មែរ <span>{Array.from(input).length}/80</span>
              </label>
              <div className={`input-shell ${inputError ? "has-error" : ""}`}>
                <input
                  id="khmer-name"
                  lang="km"
                  value={input}
                  maxLength={80}
                  spellCheck={false}
                  autoComplete="off"
                  placeholder="ឧ. សែម លីស័ង"
                  onChange={(event) => handleInputChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void convertSingle();
                  }}
                  aria-describedby={
                    inputError ? "input-error" : "input-hint"
                  }
                />
                <button
                  type="button"
                  className="convert-button"
                  onClick={() => void convertSingle()}
                  disabled={!input.trim() || Boolean(inputError) || isConverting}
                >
                  {isConverting ? "Converting…" : "Convert"}{" "}
                  {!isConverting && <span aria-hidden="true">→</span>}
                </button>
              </div>
              <p
                className={inputError ? "input-help error" : "input-help"}
                id={inputError ? "input-error" : "input-hint"}
              >
                {inputError ||
                  "Trained CADT model · no login · runs on this device"}
              </p>

              <div
                className={`result-card ${result.input ? "has-result" : ""}`}
                aria-live="polite"
              >
                <div className="result-heading">
                  <div>
                    <span>Latin name</span>
                    {result.input && (
                      <span className={`source-badge ${result.source}`}>
                        {result.source === "approved"
                          ? "Your spelling"
                          : result.source === "model"
                          ? "CADT model"
                          : "Ready"}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="text-button"
                    onClick={() => copyText(editedOutput)}
                    disabled={!editedOutput}
                  >
                    Copy name
                  </button>
                </div>
                <input
                  className="latin-output"
                  value={editedOutput}
                  onChange={(event) => setEditedOutput(event.target.value)}
                  aria-label="Latin name result; edit to set your preferred spelling"
                  placeholder={
                    result.source === "unavailable" && result.input
                      ? "Press Convert"
                      : "Latin spelling appears here"
                  }
                />
                <div className="result-actions">
                  <p>
                    {!result.input
                      ? "Type a Khmer name, then run the trained model."
                      : result.source === "unavailable"
                      ? "Ready to run the trained name model—there are no predefined names or fallback rules."
                      : "Personal spellings differ. For official use, match the person's ID or passport."}
                  </p>
                  {result.input && (
                    <div>
                      {result.source === "approved" && (
                        <button
                          type="button"
                          className="quiet-button"
                          onClick={clearCorrection}
                        >
                          Reset
                        </button>
                      )}
                      <button
                        type="button"
                        className="save-button"
                        onClick={saveCorrection}
                        disabled={!editedOutput.trim()}
                      >
                        Save this spelling
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="batch-panel" role="tabpanel">
              <label className="field-label" htmlFor="batch-names">
                One Khmer name per line <span>{batchCount}/100</span>
              </label>
              <textarea
                id="batch-names"
                lang="km"
                value={batchInput}
                onChange={(event) => setBatchInput(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                    void convertBatch();
                  }
                }}
                spellCheck={false}
                placeholder={"សុខ វិសាល\nសុវណ្ណ ដារ៉ា\nចាន់ ស្រី"}
              />
              <div className="batch-toolbar">
                <p>One name per line · ⌘ + Enter</p>
                <button
                  type="button"
                  className="convert-button"
                  onClick={() => void convertBatch()}
                  disabled={!batchCount || isBatchConverting}
                >
                  {isBatchConverting ? "Converting…" : "Convert all"}{" "}
                  {!isBatchConverting && <span>→</span>}
                </button>
              </div>
              {batchResults.length > 0 && (
                <div className="batch-results" aria-live="polite">
                  <div className="batch-results-head">
                    <strong>{batchResults.length} results</strong>
                    <div>
                      <button
                        type="button"
                        className="text-button"
                        onClick={() =>
                          copyText(
                            batchResults.map((item) => item.output).join("\n")
                          )
                        }
                      >
                        Copy all
                      </button>
                      <button
                        type="button"
                        className="text-button"
                        onClick={downloadCsv}
                      >
                        Download CSV
                      </button>
                    </div>
                  </div>
                  <div
                    className="result-table"
                    role="table"
                    aria-label="Romanized names"
                  >
                    {batchResults.map((item, index) => (
                      <div
                        className="result-row"
                        role="row"
                        key={`${item.input}-${index}`}
                      >
                        <span role="cell" lang="km">
                          {item.input}
                        </span>
                        <span aria-hidden="true">→</span>
                        <strong role="cell">{item.output}</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </section>

      <section className="proof-strip" aria-label="Product principles">
        <p>
          <span>01</span> No login
        </p>
        <p>
          <span>02</span> Trained CADT model
        </p>
        <p>
          <span>03</span> You choose the spelling
        </p>
      </section>

      <section className="how" id="how-it-works">
        <div className="how-heading">
          <p className="eyebrow">Three simple steps</p>
          <h2>
            Type. Check.
            <br />
            Done.
          </h2>
        </div>
        <div className="how-grid">
          <article>
            <span>01</span>
            <h3>Enter Khmer</h3>
            <p>
              Type one name, paste one, or choose an example. No account or setup
              is needed.
            </p>
          </article>
          <article>
            <span>02</span>
            <h3>Check the result</h3>
            <p>
              Every generated result comes from the trained CADT name
              model—never a built-in name list or fallback rule.
            </p>
          </article>
          <article>
            <span>03</span>
            <h3>Save your spelling</h3>
            <p>
              Edit a result once and save it. ROMI will use your choice next time
              on this device.
            </p>
          </article>
        </div>
      </section>

      <section className="history-section">
        <div>
          <p className="eyebrow">Recent on this device</p>
          <h2>Your names, close by.</h2>
        </div>
        <div className="history-list">
          {history.length ? (
            history.slice(0, 4).map((item) => (
              <button
                key={item.input}
                type="button"
                onClick={() => chooseExample(item.input)}
              >
                <span lang="km">{item.input}</span>
                <span>→</span>
                <strong>{item.output}</strong>
              </button>
            ))
          ) : (
            <p>Convert a name and it will appear here.</p>
          )}
        </div>
      </section>

      <footer>
        <a className="wordmark footer-mark" href="#top">
          ROMI<span>.</span>
        </a>
        <p>Khmer names, made readable.</p>
        <p className="footer-note">
          No login · No paid AI · Device-local corrections
        </p>
      </footer>

      <div
        className={`toast ${message ? "visible" : ""}`}
        role="status"
        aria-live="polite"
      >
        {message}
      </div>
    </main>
  );
}
