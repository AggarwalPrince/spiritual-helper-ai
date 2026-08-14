import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReligion } from "../context/ReligionContext";
import Motif from "./Motif";
import BottomNav from "./BottomNav";

// Small rotating set so the home screen never opens to an empty state.
const DAILY_PROMPTS = [
  "What does contentment mean to you today?",
  "Where in your life are you resisting change?",
  "Who do you owe forgiveness, including yourself?",
  "What would it feel like to let go of one worry today?"
];

export default function Home() {
  const { religion } = useReligion();
  const navigate = useNavigate();
  const [input, setInput] = useState("");

  const dayIndex = new Date().getDate() % DAILY_PROMPTS.length;

  function handleSubmit(e) {
    e.preventDefault();
    if (!input.trim()) return;
    navigate("/result", { state: { problem: input.trim() } });
  }

  if (!religion) return null;

  return (
    <div className="fade-screen" style={{ minHeight: "100vh", paddingBottom: 90 }}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "24px 20px 8px",
          maxWidth: 560,
          margin: "0 auto"
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div className="glow-halo" style={{ color: "var(--accent)" }}>
            <Motif type={religion.motif} size={26} />
          </div>
          <span style={{ fontWeight: 600, fontSize: 15 }}>{religion.name}</span>
        </div>
        <button
          onClick={() => navigate("/select-religion")}
          style={{ background: "none", border: "none", color: "var(--ink-soft)", fontSize: 13, textDecoration: "underline" }}
        >
          Change
        </button>
      </header>

      <main style={{ maxWidth: 560, margin: "0 auto", padding: "24px 20px" }}>
        <h1 style={{ fontSize: "1.9rem", textAlign: "center", marginBottom: 28 }}>
          What's on your mind today?
        </h1>

        <form onSubmit={handleSubmit} style={{ marginBottom: 28 }}>
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Describe a problem, worry, or feeling..."
            rows={4}
            style={{
              width: "100%",
              padding: "16px 18px",
              borderRadius: "var(--radius)",
              border: "1px solid var(--stone-deep)",
              background: "#fff",
              fontSize: 15,
              fontFamily: "inherit",
              resize: "none",
              boxShadow: "var(--shadow)",
              outline: "none"
            }}
          />
          <button
            type="submit"
            disabled={!input.trim()}
            style={{
              marginTop: 14,
              width: "100%",
              padding: "14px",
              borderRadius: 999,
              border: "none",
              background: input.trim() ? "var(--accent)" : "var(--stone-deep)",
              color: "#fff",
              fontWeight: 600,
              fontSize: 15,
              transition: "background 180ms ease"
            }}
          >
            Seek guidance
          </button>
        </form>

        <div
          style={{
            padding: "22px 24px",
            borderRadius: "var(--radius)",
            background: "radial-gradient(circle at 15% 0%, var(--accent-soft), #fff 70%)",
            border: "1px solid var(--stone-deep)",
            boxShadow: "var(--shadow)",
            position: "relative",
            overflow: "hidden"
          }}
        >
          <div style={{ position: "absolute", top: -20, right: -20, color: "var(--accent)", opacity: 0.12 }}>
            <Motif type={religion.motif} size={110} />
          </div>
          <p style={{ fontSize: 11, textTransform: "uppercase", letterSpacing: "0.08em", color: "var(--ink-soft)", margin: "0 0 8px", position: "relative" }}>
            Today's reflection
          </p>
          <p className="display" style={{ fontSize: "1.15rem", fontStyle: "italic", margin: 0, position: "relative" }}>
            {DAILY_PROMPTS[dayIndex]}
          </p>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}
