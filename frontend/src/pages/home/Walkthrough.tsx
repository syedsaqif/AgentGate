import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { usePointerSpotlight, useReveal } from "../../hooks/useReveal";
import { pipeline } from "../demo/gateTimeline";

export function PaymentPath({ dimensional = false }: { dimensional?: boolean }) {
  const id = useId();
  return <div className={dimensional ? "payment-path dimensional" : "payment-path"}>
    <svg viewBox="0 0 340 104" aria-hidden="true">
      <defs>
        <linearGradient id={id + "-metal"} x1="0" y1="0" x2="1" y2=".25" gradientUnits="objectBoundingBox">
          <stop stopColor="var(--silver)" /><stop offset=".18" stopColor="var(--edge)" />
          <stop offset=".74" stopColor="var(--raised)" /><stop offset="1" stopColor="var(--silver)" />
        </linearGradient>
        <linearGradient id={id + "-active"} x2="1" y2=".3" gradientUnits="objectBoundingBox">
          <stop stopColor="var(--lime)" /><stop offset=".42" stopColor="var(--lime)" />
          <stop offset="1" stopColor="var(--positive-surface)" />
        </linearGradient>
        <linearGradient id={id + "-trail"} x1="0" y1="0" x2="1" y2="0" gradientUnits="objectBoundingBox">
          <stop offset="0%" stopColor="var(--silver)" stopOpacity="0.45" />
          <stop offset="65%" stopColor="var(--lime)" stopOpacity="0.9" />
          <stop offset="100%" stopColor="var(--lime)" stopOpacity="1" />
        </linearGradient>
      </defs>
      <path className="path-rail" d="M18 74H322" />
      {pipeline.map(([key], index) => <g key={key} transform={`translate(${70 + index * 22} 74)`} style={{ "--check-index": index } as CSSProperties}>
        {dimensional && <g className="checkpoint-plane" style={{ "--plane-angle": (index - 4) * 1.2 + "deg" } as CSSProperties}>
          <path d="M-7 -44 6 -61 6 14 -7 30Z" fill={`url(#${id}-${key === "mandate" ? "active" : "metal"})`} />
          <path className="plate-edge" d="M-7 30V-44L6 -61" />
          <path className="plate-reflection" d="M-4 -40 0 -45V12L-4 18Z" />
        </g>}
        <path className="path-check" d="M0 -4v8" />
      </g>)}
      <path className="path-ink" pathLength="1" d="M18 74H322" />
      <g className="path-packet"><path d="M16 67h4v14h-4z" /></g>
    </svg>
    <div className="path-labels"><span>BillPal</span><span>10 checkpoints</span><span>Ledger</span></div>
  </div>;
}

export function MandateScale() {
  return <div className="mandate-scale">
    <div className="mandate-track"><i /></div>
    <span>Confirm above ₹4,000</span>
  </div>;
}

const steps = [
  ["Set up a mandate", "In Demo Bank, see which bills fit BillPal’s spending limit."],
  ["Run a scenario", "Replay a routine payment or a security test in Presenter Stage."],
  ["Verify a receipt", "In Payment Gate, check that the receipt links to the bank execution entry."],
];

function Illustration({ index }: { index: number }) {
  if (index === 0) return <><span>BillPal mandate</span><strong>₹5,000</strong><small>Per-payment limit</small><MandateScale /></>;
  if (index === 1) return <><span>Payment journey</span><strong>₹1,850</strong><small>Electricity Board</small><PaymentPath /></>;
  return <><span>Bank ledger</span><div className="story-receipt"><small>Payment receipt</small><strong>₹1,850</strong><small>Electricity Board</small><div className="receipt-status">✓ Executed</div></div></>;
}

export function Walkthrough() {
  const section = useRef<HTMLElement>(null);
  const headingRef = useReveal<HTMLHeadingElement>();
  const [current, setCurrent] = useState(0);
  const [progress, setProgress] = useState(0);
  const spotlight = usePointerSpotlight<HTMLDivElement>();

  useEffect(() => {
    const root = section.current;
    if (!root) return;
    const rows = Array.from(root.querySelectorAll<HTMLElement>(".story-step"));
    let frame = 0;
    function paint() {
      frame = 0;
      if (!rows.length || window.innerWidth <= 704) return;
      const centers = rows.map(row => {
        const rect = row.getBoundingClientRect();
        return rect.top + rect.height / 2 + window.scrollY;
      });
      // Compress the scroll range when the final step is near the document footer.
      const end = Math.min(centers[centers.length - 1] - innerHeight / 2,
        document.documentElement.scrollHeight - innerHeight);
      if (end <= 0) return;
      const start = Math.max(0, Math.min(centers[0] - innerHeight / 2, end - (centers[centers.length - 1] - centers[0])));
      const fraction = Math.max(0, Math.min(1, (window.scrollY - start) / (end - start)));
      setProgress(fraction);
      setCurrent(Math.round(fraction * (rows.length - 1)));
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(paint); }
    paint();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      cancelAnimationFrame(frame);
    };
  }, []);

  const progressPct = Math.max(12, Math.round(((current / Math.max(1, steps.length - 1)) * 0.5 + progress * 0.5) * 100));

  return <section ref={section} className="home-guide home-story" aria-labelledby="home-guide-title">
    <h2 ref={headingRef} id="home-guide-title">Follow the payment</h2>
    <div className="story-layout">
      <ol style={{ "--scroll-progress": `${progressPct}%` } as CSSProperties}>{steps.map(([title, copy], index) => <li key={title} className="story-step">
        <button type="button" className="story-choice" aria-pressed={current === index} aria-controls="guide-illustration"
          onClick={() => setCurrent(index)}>{title}</button>
        <strong className="story-mobile-title">{title}</strong><p>{copy}</p>
        <div className="story-art story-inline"><Illustration index={index} /></div>
      </li>)}</ol>
      <div id="guide-illustration" className="story-stage" role="region" aria-label="Walkthrough example"
        onPointerMove={spotlight.onPointerMove} onPointerLeave={spotlight.onPointerLeave}>
        {steps.map(([title], index) => <div key={title} className="story-art" aria-hidden={index !== current} data-current={index === current}><Illustration index={index} /></div>)}
      </div>
    </div>
  </section>;
}
