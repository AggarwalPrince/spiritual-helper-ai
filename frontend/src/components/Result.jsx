import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useReligion } from "../context/ReligionContext";
import { saveJournalEntry } from "../utils/storage";
import Loader from "./Loader";
import Motif from "./Motif";

const API_BASE = import.meta.env.VITE_API_BASE || "";

export default function Result() {
  const location = useLocation();
  const navigate = useNavigate();
  const { religion, religionKey } = useReligion();

  const problem = location.state?.problem;
  const religionOverride = location.state?.religionOverride; // used right after switching tradition
  const preloaded = location.state?.preloaded; // opening a past journal entry, skip re-fetching

  const [status, setStatus] = useState(preloaded ? "done" : "loading");
  const [data, setData] = useState(preloaded || null);
  const [saved, setSaved] = useState(Boolean(preloaded));

  const activeReligionKey = religionOverride || religionKey;

  useEffect(() => {
    if (!problem) {
      navigate("/home", { replace: true });
      return;
    }
    if (preloaded) return; // already have the saved result, nothing to fetch

    let cancelled = false;
    setStatus("loading");
    setSaved(false);

    fetch(`${API_BASE}/api/guidance`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ problem, religion: activeReligionKey })
    })
      .then((res) => res.json().then((body) => ({ ok: res.ok, body })))
      .then(({ ok, body }) => {
        if (cancelled) return;
        if (!ok) {
          setStatus("error");
          return;
        }
        setData(body);
        setStatus("done");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [problem, activeReligionKey, preloaded]);

  function handleSave() {
    if (!data) return;
    saveJournalEntry({ problem, religionKey: activeReligionKey, religionName: data.religion, result: data, date: new Date().toISOString() });
    setSaved(true);
  }

  function handleNewQuestion() {
    navigate("/home");
  }

  function handleOtherReligion() {
    navigate("/select-religion", { state: { rerouteQuestion: problem } });
  }

  if (!problem) return null;

  return (
    <div className="fade-screen" style={{ minHeight: "100vh", paddingBottom: 60 }}>
      <header style={{ maxWidth: 560, margin: "0 auto", padding: "22px 20px 0" }}>
        <button onClick={() => navigate(-1)} style={{ background: "none", border: "none", color: "var(--ink-soft)", fontSize: 14 }}>
          ← Back
        </button>
      </header>

      <main style={{ maxWidth: 560, margin: "0 auto", padding: "10px 20px" }}>
        {status === "loading" && <Loader motif={religion?.motif} />}

        {status === "error" && (
          <div style={{ textAlign: "center", padding: "60px 20px" }}>
            <p style={{ color: "var(--ink-soft)", marginBottom: 18 }}>
              Something went wrong reaching for guidance. Please try again.
            </p>
            <button
              onClick={handleNewQuestion}
              style={{ padding: "12px 28px", borderRadius: 999, border: "none", background: "var(--ink)", color: "#fff" }}
            >
              Try again
            </button>
          </div>
        )}

        {status === "done" && data && (
          <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--accent)" }}>
              <div className="glow-halo">
                <Motif type={religion?.motif} size={22} />
              </div>
              <span style={{ fontSize: 13, fontWeight: 600, color: "var(--ink-soft)" }}>{data.religion}</span>
            </div>

            {/* Original verse block */}
            <section
              style={{
                padding: "26px 26px",
                borderRadius: "var(--radius)",
                background: "radial-gradient(circle at 90% 0%, var(--accent-soft), #fff 65%)",
                border: "1px solid var(--stone-deep)",
                boxShadow: "var(--shadow)",
                position: "relative",
                overflow: "hidden"
              }}
            >
              <div style={{ position: "absolute", bottom: -24, left: -24, color: "var(--accent)", opacity: 0.08 }}>
                <Motif type={religion?.motif} size={120} />
              </div>
              <p className="scripture-original" style={{ margin: "0 0 14px", position: "relative" }}>{data.verse?.original_script}</p>
              {data.verse?.transliteration && (
                <p style={{ fontStyle: "italic", color: "var(--ink-soft)", fontSize: 14, margin: "0 0 14px" }}>
                  {data.verse.transliteration}
                </p>
              )}
              <div style={{ borderTop: "1px solid rgba(0,0,0,0.08)", paddingTop: 14, display: "flex", flexDirection: "column", gap: 10 }}>
                <div>
                  <p style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-soft)", margin: "0 0 2px" }}>Hindi</p>
                  <p style={{ margin: 0, fontSize: 15 }}>{data.verse?.hindi_translation}</p>
                </div>
                <div>
                  <p style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.06em", color: "var(--ink-soft)", margin: "0 0 2px" }}>English</p>
                  <p style={{ margin: 0, fontSize: 15 }}>{data.verse?.english_translation}</p>
                </div>
              </div>
              <div style={{ marginTop: 14, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                {data.verse?.chapter && data.verse?.verse_number && (
                  <span
                    style={{
                      fontSize: 12,
                      fontWeight: 700,
                      color: "var(--accent)",
                      background: "var(--accent-soft)",
                      padding: "3px 10px",
                      borderRadius: 999
                    }}
                  >
                    Ch {data.verse.chapter} · Verse {data.verse.verse_number}
                  </span>
                )}
                <p style={{ margin: 0, fontSize: 12.5, color: "var(--ink-soft)" }}>{data.verse?.reference}</p>
              </div>
            </section>

            {/* Context */}
            {data.context && (
              <p style={{ fontSize: 14.5, color: "var(--ink-soft)", lineHeight: 1.6, margin: 0 }}>{data.context}</p>
            )}

            {/* Application */}
            <section style={{ padding: "20px 22px", borderRadius: "var(--radius)", background: "#fff", boxShadow: "var(--shadow)" }}>
              <p style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--accent)", fontWeight: 700, margin: "0 0 10px" }}>
                Applying this to your life
              </p>
              {data.application?.reframe && (
                <p className="display" style={{ fontStyle: "italic", fontSize: "1.1rem", margin: "0 0 14px" }}>
                  {data.application.reframe}
                </p>
              )}
              {Array.isArray(data.application?.action_steps) && (
                <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 }}>
                  {data.application.action_steps.map((step, i) => (
                    <li key={i} style={{ fontSize: 14.5, lineHeight: 1.5 }}>{step}</li>
                  ))}
                </ul>
              )}
            </section>

            {data.disclaimer && (
              <p style={{ fontSize: 12, color: "var(--ink-soft)", fontStyle: "italic", textAlign: "center" }}>{data.disclaimer}</p>
            )}

            {/* Actions */}
            <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 6 }}>
              <button
                onClick={handleSave}
                disabled={saved}
                style={{
                  padding: "13px",
                  borderRadius: 999,
                  border: "1px solid var(--accent)",
                  background: saved ? "var(--accent-soft)" : "#fff",
                  color: "var(--accent)",
                  fontWeight: 600
                }}
              >
                {saved ? "Saved to journal" : "Save to journal"}
              </button>
              <div style={{ display: "flex", gap: 10 }}>
                <button
                  onClick={handleOtherReligion}
                  style={{ flex: 1, padding: "13px", borderRadius: 999, border: "1px solid var(--stone-deep)", background: "#fff", fontWeight: 600, fontSize: 13.5 }}
                >
                  Ask in another religion
                </button>
                <button
                  onClick={handleNewQuestion}
                  style={{ flex: 1, padding: "13px", borderRadius: 999, border: "none", background: "var(--ink)", color: "#fff", fontWeight: 600, fontSize: 13.5 }}
                >
                  New question
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
