"use client";
import { useState } from "react";
import { useParams } from "next/navigation";
import { surveyAverage } from "@/lib/survey-score";

const CATS: [string, string, string][] = [
  ["service", "Service", "How we treated you, start to finish"],
  ["value", "Value", "Was it worth what you paid?"],
  ["cleanliness", "Cleanliness", "Tub, trailer and kit on arrival"],
  ["delivery", "Delivery & pickup", "On time, placed well, easy handoff"],
  ["communication", "Communication", "Quick, clear answers when you needed us"],
  ["accuracy", "As described", "Did it match the photos and promise?"],
];
const GOOGLE_REVIEW_URL = process.env.NEXT_PUBLIC_GOOGLE_REVIEW_URL || "";

function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} style={{ display: "flex", gap: 4 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} aria-pressed={value===n} onClick={() => onChange(n)}
          style={{ fontSize: 34, lineHeight: 1, background: "none", border: "none", cursor: "pointer", padding: 2, color: n <= value ? "#C97C3D" : "#D8D0BE" }}>
          ★
        </button>
      ))}
    </div>
  );
}

function StaticStars({ value, label }: { value?: number; label: string }) {
  const n = value ?? 0;
  return (
    <span role="img" aria-label={`${label}: ${n} of 5 stars`} style={{ fontSize: 22, lineHeight: 1, letterSpacing: 2, whiteSpace: "nowrap" }}>
      {[1, 2, 3, 4, 5].map((i) => (
        <span key={i} style={{ color: i <= n ? "#C97C3D" : "#D8D0BE" }}>★</span>
      ))}
      <span style={{ fontSize: 13, color: "#5B5147", marginLeft: 6, letterSpacing: 0 }}>{n ? `${n}/5` : "skipped"}</span>
    </span>
  );
}

export default function SurveyPage() {
  const { token } = useParams<{ token: string }>();
  const [scores, setScores] = useState<Record<string, number>>({});
  const [recommend, setRecommend] = useState("");
  const [highlight, setHighlight] = useState("");
  const [improve, setImprove] = useState("");
  const [quoteOk, setQuoteOk] = useState(false);
  const [photoOk, setPhotoOk] = useState(false);
  const [state, setState] = useState<"form" | "sending" | "done" | "error">("form");
  const set = (k: string) => (n: number) => setScores((s) => {
    const next = { ...s };
    if (k !== "overall" && s[k] === n) delete next[k]; else next[k] = n;
    return next;
  });
  const skip = (k: string) => setScores((s) => { const next = { ...s }; delete next[k]; return next; });

  async function submit() {
    setState("sending");
    const res = await fetch("/api/survey", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token, scores, recommend, highlight, improve, quoteOk, photoOk }),
    }).catch(() => null);
    setState(res?.ok ? "done" : "error");
  }

  const wrap: React.CSSProperties = { minHeight: "100vh", background: "#EFEBE1", padding: "32px 16px", fontFamily: "'Work Sans', Arial, sans-serif" };
  const card: React.CSSProperties = { maxWidth: 560, margin: "0 auto", background: "#fff", borderRadius: 12, overflow: "hidden", border: "1px solid #e4dfd1" };
  const body: React.CSSProperties = { padding: "28px 26px", color: "#1E1712" };

  if (state === "done") return (
    <div style={wrap}><div style={card}>
      <div style={{ background: "#221812", padding: "18px 26px", textAlign: "center" }}><img src="/logo-white.png" alt="Cedar Soak Co." width={170} style={{ display: "block", height: "auto", margin: "0 auto" }} /></div>
      <div style={body}>
        <h1 style={{ fontFamily: "Georgia,serif", fontSize: 24, textAlign: "center" }}>Thank you.</h1>
        {(() => { const { average, answered, tier } = surveyAverage(scores); return average !== null ? <p style={{ textAlign: "center", color: "#5B5147" }}>{tier} · {average.toFixed(1)}/5 average across {answered} answered</p> : null; })()}
        <div style={{ margin: "18px 0" }}>
          {[["overall", "Overall"], ...CATS.map(([k, label]) => [k, label] as [string, string])].map(([k, label]) => (
            <div key={k} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, padding: "9px 0", borderBottom: "1px solid #EFE9DB" }}>
              <span style={{ fontWeight: k === "overall" ? 700 : 500 }}>{label}</span>
              <StaticStars label={label} value={scores[k]} />
            </div>
          ))}
        </div>
        <p>Your feedback goes straight to Nick &amp; Sarah. We read every word.</p>
        {GOOGLE_REVIEW_URL && <p>Enjoyed it? A Google review helps a small local business more than you know: <a href={GOOGLE_REVIEW_URL} style={{ color: "#C97C3D", fontWeight: 600 }}>Leave a Google review</a></p>}
        <p>— Nick &amp; Sarah, Cedar Soak Co.</p>
      </div></div></div>
  );

  return (
    <div style={wrap}><div style={card}>
      <div style={{ background: "#221812", padding: "18px 26px", textAlign: "center" }}><img src="/logo-white.png" alt="Cedar Soak Co." width={170} style={{ display: "block", height: "auto", margin: "0 auto" }} /></div>
      <div style={body}>
        <h1 style={{ fontFamily: "Georgia,serif", fontSize: 24, marginTop: 0, textAlign: "center" }}>How was your soak?</h1>
        <p style={{ color: "#5B5147", textAlign: "center" }}>60 seconds, honest stars. Good, bad, or in between — it all helps.</p>
        <h2 style={{ fontSize: 16 }}>Overall</h2>
        <Stars label="Overall" value={scores.overall ?? 0} onChange={set("overall")} />
        {CATS.map(([k, label, hint]) => (
          <div key={k} style={{ marginTop: 18 }}>
            <div style={{ fontWeight: 600 }}>{label}</div>
            <div style={{ color: "#5B5147", fontSize: 13 }}>{hint} · optional</div>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <Stars label={label} value={scores[k] ?? 0} onChange={set(k)} />
              {scores[k] ? <button type="button" onClick={() => skip(k)} style={{ background: "none", border: "none", color: "#8A7D6B", cursor: "pointer", fontSize: 13, textDecoration: "underline", padding: 4 }}>Skip</button> : <span style={{ color: "#8A7D6B", fontSize: 13 }}>skipped</span>}
            </div>
          </div>
        ))}
        <h2 style={{ fontSize: 16, marginTop: 26 }}>Would you book again or recommend us?</h2>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {["Definitely", "Probably", "Maybe", "Probably not"].map((o) => (
            <button key={o} type="button" onClick={() => setRecommend(o)}
              style={{ padding: "9px 16px", borderRadius: 100, cursor: "pointer", border: "1px solid #C97C3D", background: recommend === o ? "#C97C3D" : "#fff", color: recommend === o ? "#221812" : "#1E1712", fontWeight: 600 }}>{o}</button>
          ))}
        </div>
        <h2 style={{ fontSize: 16, marginTop: 26 }}>What was the best part?</h2>
        <textarea value={highlight} onChange={(e) => setHighlight(e.target.value)} rows={3} style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #d8d0be", boxSizing: "border-box" }} />
        <h2 style={{ fontSize: 16, marginTop: 18 }}>What could we do better?</h2>
        <textarea value={improve} onChange={(e) => setImprove(e.target.value)} rows={3} style={{ width: "100%", padding: 10, borderRadius: 8, border: "1px solid #d8d0be", boxSizing: "border-box" }} />
        <label style={{ display: "block", marginTop: 18 }}><input type="checkbox" checked={quoteOk} onChange={(e) => setQuoteOk(e.target.checked)} /> You may quote my words (first name only) on your site or socials.</label>
        <label style={{ display: "block", marginTop: 8 }}><input type="checkbox" checked={photoOk} onChange={(e) => setPhotoOk(e.target.checked)} /> You may share photos I send you of our soak.</label>
        {state === "error" && <p style={{ color: "#a33" }}>Something hiccuped — please try again, or text us at 937-604-6399.</p>}
        <button type="button" disabled={!scores.overall || state === "sending"} onClick={submit}
          style={{ marginTop: 24, background: "#C97C3D", color: "#221812", border: "none", fontWeight: 700, padding: "13px 28px", borderRadius: 100, fontSize: 15, cursor: "pointer", opacity: scores.overall ? 1 : 0.5 }}>
          {state === "sending" ? "Sending…" : "Send feedback"}
        </button>
      </div></div></div>
  );
}
