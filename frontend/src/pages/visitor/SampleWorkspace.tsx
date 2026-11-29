import { useEffect, useState, type CSSProperties } from "react";
import { AnimatedText } from "../../components/AnimatedText";
import { usePointerSpotlight } from "../../hooks/useReveal";
import { gateLabel } from "../demo/gateLabels";
import { demoPaths, demoNames, visitor, VisitorError } from "./visitorApi";

type Sample = { amount: number; receiptLinked: boolean; decision: string; checks: { name: string; stage: string; status: string }[] };
const scenarios = [["allow", "Routine electricity bill"], ["approval", "Customer approval"], ["breaker", "Blocked payment"]];
const money = (amount: number) => "₹" + amount.toLocaleString("en-IN");
const results: Record<string, string> = { ALLOW: "Payment approved", ESCALATE: "Customer approval requested", DENY: "Payment blocked" };

export function SampleWorkspace({ path }: { path: string }) {
  const index = demoPaths.indexOf(path);
  const [scenario, select] = useState("allow");
  const [sample, setSample] = useState<Sample>();
  const [error, setError] = useState("");
  const [limit, setLimit] = useState(5000);
  const [position, advance] = useState(0);
  const [running, play] = useState(false);
  const [attempt, retry] = useState(0);
  const spotlight = usePointerSpotlight<HTMLElement>();

  useEffect(() => {
    const controller = new AbortController();
    setSample(undefined); advance(0); play(false); setError("");
    visitor<Sample>("samples/" + scenario, undefined, controller.signal).then(setSample).catch(reason => {
      if (controller.signal.aborted) return;
      if (reason instanceof VisitorError && [401, 403].includes(reason.status)) {
        window.location.replace((reason.status === 401 ? "/login" : "/unlock") + "?next=" + encodeURIComponent(path));
      } else setError("Could not load the recording.");
    });
    return () => controller.abort();
  }, [scenario, path, attempt]);

  const stages = [...new Set(sample?.checks.filter(check => check.status !== "skip").map(check => check.stage))];
  useEffect(() => {
    if (!running || position >= stages.length) return;
    const timer = window.setTimeout(() => advance(position + 1), 320);
    return () => window.clearTimeout(timer);
  }, [position, running, stages.length]);
  const finished = !!sample && position >= stages.length;
  const outcome = sample ? results[sample.decision] : "";
  const payee = scenario === "breaker" ? "Unlisted merchant" : "Electricity Board";
  return <section className="sample-wrap"><nav className="sample-nav" aria-label="Sample demos">
    {demoPaths.map((url, i) => <a key={url} href={url} aria-current={i === index ? "page" : undefined}>{demoNames[i]}</a>)}
  </nav><div className="sample-layout"><div className="sample-intro"><h1><AnimatedText key={path} text={demoNames[index]} /></h1>
      <p>{["Replay a payment and follow BillPal through the gate.", "Adjust a sample spending limit and see how it affects a bill.",
        "Send a sample bill to BillPal and see the recorded response.", "Inspect the checks behind a recorded payment decision."][index]}</p>
      <label>Sample scenario<select value={scenario} onChange={e => select(e.target.value)}>
        {scenarios.map(([key, name]) => <option key={key} value={key}>{name}</option>)}</select></label>
    </div><article className="sample-card" onPointerMove={spotlight.onPointerMove} onPointerLeave={spotlight.onPointerLeave}>{error ? <p role="alert">{error} <button onClick={() => retry(attempt + 1)}>Retry</button></p>
    : !sample ? <p role="status">Loading sample…</p> : <>
      <div className="ticket-top"><span>{payee}</span><span>Recorded demo · BillPal</span></div><h2>{money(sample.amount)}</h2>
      {index === 1 ? <><label>Per-payment limit <output>{money(limit)}</output>
        <input type="range" min="500" max="50000" step="250" value={limit} onChange={e => setLimit(Number(e.target.value))} /></label>
        <p role="status" className="sample-status">{sample.amount > limit ? "This bill exceeds your sample limit." : "This bill fits within your sample limit."}</p></>
      : index === 3 ? <><p className="sample-outcome">{outcome}</p>{sample.receiptLinked && <details><summary>Verify recorded receipt</summary><p>The receipt references the hash of the preceding bank execution entry.</p></details>}<ol className="sample-checks">{sample.checks.map((item, i) =>
        <li key={i} style={{ "--check-i": i } as CSSProperties}><span>{gateLabel(item.name)}</span><small data-status={item.status}>{item.status}</small></li>)}</ol></>
      : <>{index === 2 && <blockquote>Pay {payee} {money(sample.amount)}.</blockquote>}
        <button className="visitor-primary" disabled={running && !finished} onClick={() => { advance(0); play(true); }}>
          {running && !finished ? "Replaying…" : finished ? "Replay again" : index === 0 ? "Run scenario" : "Send to BillPal"}</button>
        {running && <><progress value={position} max={stages.length} aria-label="Recorded payment progress" />
          <p role="status" className="sample-status">{finished ? (index === 2 ? "BillPal · " : "") + outcome : gateLabel(stages[position] || "decision")}</p></>}
      </>}
    </>}</article></div></section>;
}
