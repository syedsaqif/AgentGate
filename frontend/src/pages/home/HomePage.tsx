import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { AmbientField } from "../../components/AmbientField";
import { AnimatedText } from "../../components/AnimatedText";
import { usePointerSpotlight } from "../../hooks/useReveal";
import { AccountLinks } from "../visitor/VisitorPages";
import { pipeline } from "../demo/gateTimeline";
import "./home.css";
import "./walkthrough.css";
import { MandateScale, PaymentPath, Walkthrough } from "./Walkthrough";

const destinations = [
  { name: "Presenter Stage", route: "/demo", eyebrow: "Live Payment Pipeline", title: "From AI request to bank ledger", description: "Follow BillPal’s ₹1,850 electricity payment through identity, spending limits and risk checks.", preview: "Payment journey" },
  { name: "Demo Bank", route: "/demo/bank", eyebrow: "Scoped Spending Mandates", title: "Set the terms for BillPal", description: "Choose the payee, set a per-payment limit and decide when to require approval.", preview: "Agent mandate" },
  { name: "Payment Assistant", route: "/demo/agent", eyebrow: "Natural-Language Execution", title: "Give BillPal a bill to pay", description: "See how BillPal turns a request in your own words into a payment for AgentGate to check.", preview: "BillPal conversation" },
  { name: "Payment Gate", route: "/demo/gate", eyebrow: "10-Stage Policy Engine", title: "Inspect the payment decision", description: "See which checks passed, where a request stopped and why AgentGate reached its decision.", preview: "Evaluation stages" },
] as const;

type Destination = (typeof destinations)[number];

function Preview({ destination, playing, toggle, cycle }: { destination: Destination; playing: boolean; toggle: () => void; cycle: number }) {
  return <>
    <div className="home-preview-heading"><h2>{destination.preview}</h2>
      <button className="preview-controls" type="button" aria-label={playing ? "Sample data: pause animation" : "Sample data: play animation"}
        onClick={toggle}>
        <span>Sample data</span>
        <svg viewBox="0 0 16 16" aria-hidden="true">{playing
          ? <path d="M5.5 3.5v9m5-9v9" /> : <path d="m5 3.5 7 4.5-7 4.5z" />}</svg>
      </button></div>
    <div className="preview-sequence" key={cycle}>
    {destination.route === "/demo" && <>
      <div className="home-request">
        <div><p className="home-payee">Payment request</p><strong>Electricity Board</strong></div>
        <div className="home-amount">₹1,850<span>.00</span></div>
      </div>
      <PaymentPath dimensional />
      <div className="home-ledger"><span>Bank ledger entry</span><strong>Executed</strong></div>
    </>}
    {destination.route === "/demo/bank" && <>
      <div className="home-amount">₹5,000</div><p className="home-payee">Per-payment limit</p>
      <MandateScale />
      <dl className="home-details">
        <div><dt>Agent</dt><dd>BillPal</dd></div>
        <div><dt>Allowed payee</dt><dd>Electricity Board</dd></div>
        <div><dt>Confirmation required</dt><dd>Above ₹4,000</dd></div>
      </dl>
    </>}
    {destination.route === "/demo/agent" && <div className="home-chat">
      <div><strong>You</strong><p>Pay my electricity bill of ₹1,850.</p></div>
      <div><strong>BillPal</strong><p>I’ll send the ₹1,850 request for Electricity Board to AgentGate to check it against your mandate.</p></div>
    </div>}
    {destination.route === "/demo/gate" && <ol className="home-stages">
      {pipeline.map(([key, label], index) => <li key={key} style={{ "--delay": (index * .14) + "s" } as CSSProperties} className={key === "mandate" ? "home-stage-highlight" : undefined}><span>{String(index + 1).padStart(2, "0")}</span>{label}</li>)}
    </ol>}
    </div>
  </>;
}

export function HomePage() {
  const [selected, setSelected] = useState(0);
  const preview = useRef<HTMLElement>(null);
  const [inView, setInView] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [cycle, setCycle] = useState(0);
  const spotlight = usePointerSpotlight<HTMLElement>();

  useEffect(() => {
    const panel = preview.current;
    if (!panel) return;
    if (typeof IntersectionObserver === "undefined") { setInView(true); return; }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: .1 });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!inView || !playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden) setCycle(value => value + 1);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [inView, playing, selected]);

  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const active = destinations[selected];

  function choose(index: number) {
    setSelected(index);
    setCycle(value => value + 1);
  }

  function selectByKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const count = destinations.length;
    const next = { ArrowLeft: (index + count - 1) % count, ArrowRight: (index + 1) % count, Home: 0, End: count - 1 };
    if (!Object.hasOwn(next, event.key)) return;
    event.preventDefault();
    const target = next[event.key as keyof typeof next];
    choose(target);
    buttons.current[target]?.focus();
  }

  return <main className="home-page">
    <AmbientField intensity={1.1} />
    <div className="home-wrap">
      <header className="home-header">
        <span className="home-brand">AgentGate</span>
        <AccountLinks next={active.route} />
      </header>
      <div role="tablist" aria-label="Destinations" className="home-switch"
        style={{ "--tab-index": selected, "--tab-column": selected % 2, "--tab-row": Math.floor(selected / 2) } as CSSProperties}>
          {destinations.map(({ name }, index) => <button key={name} id={`home-tab-${index}`}
            type="button" role="tab" aria-selected={selected === index} aria-controls="home-hero"
            tabIndex={index === selected ? 0 : -1} ref={node => { buttons.current[index] = node; }}
            onKeyDown={event => selectByKey(event, index)} onClick={() => choose(index)}>{name}</button>)}
      </div>
      <section id="home-hero" role="tabpanel" aria-labelledby={`home-tab-${selected}`} className="home-hero">
        <div className="home-stack">
          {destinations.map((destination, index) => {
            const isSelected = selected === index;
            return (
              <div key={destination.route} className="home-copy home-layer" aria-hidden={!isSelected} inert={!isSelected}>
                <span className="home-eyebrow"><i aria-hidden="true" />{destination.eyebrow}</span>
                <h1>{isSelected ? <AnimatedText key={`${destination.route}-${selected}`} text={destination.title} /> : destination.title}</h1>
                <p>{destination.description}</p>
                <a className="home-action" href={destination.route}>Open {destination.name} <span aria-hidden="true">&rarr;</span></a>
              </div>
            );
          })}
        </div>
        <aside ref={preview} data-running={inView && playing} className="home-preview home-stack" aria-label={active.preview}
          onPointerMove={spotlight.onPointerMove}
          onPointerLeave={spotlight.onPointerLeave}>
          {destinations.map((destination, index) =>
            <div key={destination.route} className="home-layer" aria-hidden={selected !== index} inert={selected !== index}>
              <Preview destination={destination} playing={playing} cycle={selected === index ? cycle : 0}
                toggle={() => setPlaying(value => !value)} />
            </div>
          )}
        </aside>
      </section>
      <Walkthrough />
    </div>
  </main>;
}

export default HomePage;
