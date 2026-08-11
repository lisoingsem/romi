"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  containsKhmer,
  escapeCsv,
  parseBatch,
  romanizeName,
  type RomanizationResult,
} from "./romanizer";
import { romanizeWithModel } from "./modelRomanizer";

type Mode = "single" | "batch";

const CORRECTIONS_KEY = "romi-corrections-v1";
const HISTORY_KEY = "romi-history-v1";
type HistoryItem = { input: string; output: string; createdAt: string };

const examples = ["សែម លីស៊ុង", "សុខ វិសាល", "សុវណ្ណ ដារ៉ា", "ចាន់ ស្រី"];

export function RomiApp() {
  const [mode, setMode] = useState<Mode>("single");
  const [input, setInput] = useState("");
  const [batchInput, setBatchInput] = useState("");
  const [corrections, setCorrections] = useState<Record<string, string>>({});
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [result, setResult] = useState<RomanizationResult>(() => romanizeName(""));
  const [editedOutput, setEditedOutput] = useState("");
  const [batchResults, setBatchResults] = useState<RomanizationResult[]>([]);
  const [isConverting, setIsConverting] = useState(false);
  const [isBatchConverting, setIsBatchConverting] = useState(false);
  const [message, setMessage] = useState("");
  const messageTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let active = true;
    try {
      const savedCorrections = JSON.parse(localStorage.getItem(CORRECTIONS_KEY) ?? "{}");
      const savedHistory = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? "[]");
      queueMicrotask(() => {
        if (!active) return;
        setCorrections(savedCorrections);
        setHistory(savedHistory);
      });
    } catch {
      // A malformed browser value should never stop the converter.
    }
    return () => { active = false; };
  }, []);

  useEffect(() => () => {
    if (messageTimer.current) clearTimeout(messageTimer.current);
  }, []);

  const inputError = input.trim() && !containsKhmer(input)
    ? "Enter a name using Khmer script."
    : "";

  const batchCount = useMemo(() => parseBatch(batchInput).length, [batchInput]);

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
    const next = [item, ...history.filter((old) => old.input !== item.input)].slice(0, 6);
    setHistory(next);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
  }

  async function convertSingle(nextInput = input, activeCorrections = corrections) {
    const nextResult = romanizeName(nextInput, activeCorrections);
    setResult(nextResult);
    setEditedOutput(nextResult.output);
    if (!nextResult.input) return;
    if (nextResult.source === "approved") {
      rememberHistory(nextResult);
      return;
    }

    setIsConverting(true);
    try {
      const output = await romanizeWithModel(nextResult.input);
      const modelResult: RomanizationResult = { ...nextResult, output, source: "model" };
      setResult(modelResult);
      setEditedOutput(output);
      rememberHistory(modelResult);
    } catch {
      notify("The trained model could not load. Please try again.");
    } finally {
      setIsConverting(false);
    }
  }

  async function convertBatch() {
    const names = parseBatch(batchInput);
    if (!names.length) return;
    setIsBatchConverting(true);
    try {
      const next = await Promise.all(names.map(async (name): Promise<RomanizationResult> => {
        const localResult = romanizeName(name, corrections);
        if (localResult.source === "approved") return localResult;
        return { ...localResult, output: await romanizeWithModel(name), source: "model" };
      }));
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
    await navigator.clipboard.writeText(text);
    notify("Copied to clipboard");
  }

  function saveCorrection() {
    const cleanOutput = editedOutput.trim().replace(/\s+/g, " ");
    if (!result.input || !cleanOutput) return;
    const next = { ...corrections, [result.input]: cleanOutput };
    const nextResult = { ...result, output: cleanOutput, source: "approved" as const };
    setCorrections(next);
    setResult(nextResult);
    localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(next));
    rememberHistory(nextResult);
    notify("Preferred spelling remembered");
  }

  function clearCorrection() {
    if (!result.input || !corrections[result.input]) return;
    const next = { ...corrections };
    delete next[result.input];
    setCorrections(next);
    localStorage.setItem(CORRECTIONS_KEY, JSON.stringify(next));
    void convertSingle(result.input, next);
    notify("Preferred spelling removed");
  }

  function downloadCsv() {
    if (!batchResults.length) return;
    const rows = [
      '"Khmer name","Latin name","Source"',
      ...batchResults.map((item) =>
        [escapeCsv(item.input), escapeCsv(item.output), escapeCsv(item.source)].join(","),
      ),
    ];
    const blob = new Blob(["\uFEFF" + rows.join("\n")], { type: "text/csv;charset=utf-8" });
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
        <a className="wordmark" href="#top" aria-label="ROMI home">ROMI<span>.</span></a>
        <div className="status-pill"><span aria-hidden="true" /> Public · no login</div>
        <a className="about-link" href="#how-it-works">How it works <span>↘</span></a>
      </header>

      <section className="hero" id="top">
        <div className="hero-copy">
          <p className="eyebrow">ខ្មែរ → Latin</p>
          <h1>Your Khmer name,<br /><em>in Latin.</em></h1>
          <p className="lede">Type a Khmer name. Get a Latin spelling instantly—without an account.</p>
          <div className="example-list" aria-label="Try an example">
            <span>Try one</span>
            {examples.map((name) => (
              <button key={name} onClick={() => chooseExample(name)} lang="km">{name}</button>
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
              aria-selected={mode === "single"}
              className={mode === "single" ? "active" : ""}
              onClick={() => setMode("single")}
            >One name</button>
            <button
              role="tab"
              aria-selected={mode === "batch"}
              className={mode === "batch" ? "active" : ""}
              onClick={() => setMode("batch")}
            >Many names <span>up to 100</span></button>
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
                  placeholder="ឧ. សែម លីស៊ុង"
                  onChange={(event) => {
                    const value = event.target.value;
                    const liveResult = romanizeName(value, corrections);
                    setInput(value);
                    setResult(liveResult);
                    setEditedOutput(liveResult.output);
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void convertSingle();
                  }}
                  aria-describedby={inputError ? "input-error" : "input-hint"}
                />
                <button className="convert-button" onClick={() => void convertSingle()} disabled={!input.trim() || Boolean(inputError) || isConverting}>
                  {isConverting ? "Converting…" : "Convert"} {!isConverting && <span aria-hidden="true">→</span>}
                </button>
              </div>
              <p className={inputError ? "input-help error" : "input-help"} id={inputError ? "input-error" : "input-hint"}>
                {inputError || "Trained CADT model · no login · runs on this device"}
              </p>

              <div className={`result-card ${result.input ? "has-result" : ""}`} aria-live="polite">
                <div className="result-heading">
                  <div>
                    <span>Latin name</span>
                    {result.input && <span className={`source-badge ${result.source}`}>{result.source === "approved" ? "Your spelling" : result.source === "model" ? "CADT model" : "Ready"}</span>}
                  </div>
                  <button className="text-button" onClick={() => copyText(editedOutput)} disabled={!editedOutput}>Copy name</button>
                </div>
                <input
                  className="latin-output"
                  value={editedOutput}
                  onChange={(event) => setEditedOutput(event.target.value)}
                  aria-label="Latin name result; edit to set your preferred spelling"
                  placeholder={result.source === "unavailable" && result.input ? "Press Convert" : "Latin spelling appears here"}
                />
                <div className="result-actions">
                  <p>{!result.input ? "Type a Khmer name, then run the trained model." : result.source === "unavailable" ? "Ready to run the trained name model—there are no predefined names or fallback rules." : "Personal spellings differ. For official use, match the person's ID or passport."}</p>
                  {result.input && (
                    <div>
                      {result.source === "approved" && <button className="quiet-button" onClick={clearCorrection}>Reset</button>}
                      <button className="save-button" onClick={saveCorrection} disabled={!editedOutput.trim()}>Save this spelling</button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="batch-panel" role="tabpanel">
              <label className="field-label" htmlFor="batch-names">One Khmer name per line <span>{batchCount}/100</span></label>
              <textarea
                id="batch-names"
                lang="km"
                value={batchInput}
                onChange={(event) => setBatchInput(event.target.value)}
                onKeyDown={(event) => {
                  if ((event.metaKey || event.ctrlKey) && event.key === "Enter") void convertBatch();
                }}
                spellCheck={false}
                placeholder={"សុខ វិសាល\nសុវណ្ណ ដារ៉ា\nចាន់ ស្រី"}
              />
              <div className="batch-toolbar">
                <p>One name per line · ⌘ + Enter</p>
                <button className="convert-button" onClick={() => void convertBatch()} disabled={!batchCount || isBatchConverting}>{isBatchConverting ? "Converting…" : "Convert all"} {!isBatchConverting && <span>→</span>}</button>
              </div>
              {batchResults.length > 0 && (
                <div className="batch-results" aria-live="polite">
                  <div className="batch-results-head">
                    <strong>{batchResults.length} results</strong>
                    <div>
                      <button className="text-button" onClick={() => copyText(batchResults.map((item) => item.output).join("\n"))}>Copy all</button>
                      <button className="text-button" onClick={downloadCsv}>Download CSV</button>
                    </div>
                  </div>
                  <div className="result-table" role="table" aria-label="Romanized names">
                    {batchResults.map((item, index) => (
                      <div className="result-row" role="row" key={`${item.input}-${index}`}>
                        <span role="cell" lang="km">{item.input}</span>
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
        <p><span>01</span> No login</p>
        <p><span>02</span> Trained CADT model</p>
        <p><span>03</span> You choose the spelling</p>
      </section>

      <section className="how" id="how-it-works">
        <div className="how-heading">
          <p className="eyebrow">Three simple steps</p>
          <h2>Type. Check.<br />Done.</h2>
        </div>
        <div className="how-grid">
          <article>
            <span>01</span>
            <h3>Enter Khmer</h3>
            <p>Type one name, paste one, or choose an example. No account or setup is needed.</p>
          </article>
          <article>
            <span>02</span>
            <h3>Check the result</h3>
            <p>Every generated result comes from the trained CADT name model—never a built-in name list or fallback rule.</p>
          </article>
          <article>
            <span>03</span>
            <h3>Save your spelling</h3>
            <p>Edit a result once and save it. ROMI will use your choice next time on this device.</p>
          </article>
        </div>
      </section>

      <section className="history-section">
        <div>
          <p className="eyebrow">Recent on this device</p>
          <h2>Your names, close by.</h2>
        </div>
        <div className="history-list">
          {history.length ? history.slice(0, 4).map((item) => (
            <button key={item.input} onClick={() => chooseExample(item.input)}>
              <span lang="km">{item.input}</span>
              <span>→</span>
              <strong>{item.output}</strong>
            </button>
          )) : <p>Convert a name and it will appear here.</p>}
        </div>
      </section>

      <footer>
        <a className="wordmark footer-mark" href="#top">ROMI<span>.</span></a>
        <p>Khmer names, made readable.</p>
        <p className="footer-note">No login · No paid AI · Device-local corrections</p>
      </footer>

      <div className={`toast ${message ? "visible" : ""}`} role="status" aria-live="polite">{message}</div>
    </main>
  );
}
