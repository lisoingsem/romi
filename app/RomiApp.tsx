"use client";

import { useEffect, useRef, useState } from "react";
import {
  containsKhmer,
  lookupApprovedSpelling,
  normalizeKhmerName,
  safeGetStorage,
  safeSetStorage,
  type RomanizationResult,
} from "./romanizer";



const CORRECTIONS_KEY = "romi-corrections-v1";
const HISTORY_KEY = "romi-history-v1";

type HistoryItem = { input: string; output: string; createdAt: string };

const examples = ["សែម លីស័ង", "សុខ វិសាល", "សុវណ្ណ ដារ៉ា", "ចាន់ ស្រី"];

export function RomiApp() {
  const [input, setInput] = useState("");
  const [corrections, setCorrections] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [hasMounted, setHasMounted] = useState(false);
  const [result, setResult] = useState<RomanizationResult>(() =>
    lookupApprovedSpelling("")
  );
  const [editedOutput, setEditedOutput] = useState("");
  const [isConverting, setIsConverting] = useState(false);
  const [message, setMessage] = useState("");

  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load localStorage after hydration to avoid SSR mismatch
  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setCorrections(safeGetStorage(CORRECTIONS_KEY, {}));
      setHistory(safeGetStorage(HISTORY_KEY, []));
      setHasMounted(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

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
      const response = await fetch(`/api/romanize?text=${encodeURIComponent(cleanInput)}`);
      if (response.ok) {
        const data = (await response.json()) as { output?: string; options?: string[] };
        const modelResult: RomanizationResult = {
          input: cleanInput,
          output: data.output || "",
          source: "model",
          options: data.options || [],
        };
        setResult(modelResult);
        setEditedOutput(data.output || "");
        rememberHistory(modelResult);
      }
    } catch {
      notify("Romanization service unavailable.");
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
      }, 650);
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

  function chooseExample(name: string) {
    setInput(name);
    void convertSingle(name);
  }

  return (
    <main>
      <header className="site-header">
        <a className="wordmark" href="#top" aria-label="ROMI home">
          ROMI<span>.</span>
        </a>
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
          </div>

          <div className="single-panel">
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
              {inputError && (
                <p className="input-help error" id="input-error">
                  {inputError}
                </p>
              )}

              <div
                className={`result-card ${result.input ? "has-result" : ""}`}
                aria-live="polite"
              >
                <div className="result-heading">
                  <div>
                    <span>Latin name</span>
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
                  placeholder="Latin spelling appears here"
                />
                {result.options && result.options.length > 1 && (
                  <div className="alternatives-strip" aria-label="Suggested spellings">
                    <span className="alt-label">Suggested spellings:</span>
                    {result.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        className={`alt-chip ${editedOutput === opt ? "active" : ""}`}
                        onClick={() => setEditedOutput(opt)}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                )}
                <div className="result-actions">
                  <p>
                    {!result.input
                      ? "Type a Khmer name to convert."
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
        </section>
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
              Every generated result comes from the trained FST name
              transformer model—never a built-in name list or fallback rule.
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
          {hasMounted && history.length ? (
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
          Powered by khmer-latin-name-transformer by{" "}
          <a
            href="https://github.com/seanghay"
            target="_blank"
            rel="noopener noreferrer"
            className="credit-link"
          >
            @seanghay
          </a>{" "}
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
