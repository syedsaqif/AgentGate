import { useEffect, useState, type FormEvent } from "react";
import { PaymentPath } from "../home/Walkthrough";
import { SampleWorkspace } from "./SampleWorkspace";
import "./visitor.css";

import { demoPaths, visitor, VisitorError, type State } from "./visitorApi";
export { demoPaths } from "./visitorApi";

function nextDemo() {
  const next = new URLSearchParams(window.location.search).get("next") || "";
  return demoPaths.includes(next) ? next : "/demo";
}

function authLink(path: string, next: string) {
  return path + "?next=" + encodeURIComponent(next);
}

function useSession() {
  const [state, setState] = useState<State | "loading" | "error">("loading");
  useEffect(() => {
    const controller = new AbortController();
    let expiry: number | undefined;
    let generation = 0;
    const check = async () => {
      const current = ++generation;
      try {
        const result = await visitor<{ state: State; expiresAt?: number }>("session", undefined, controller.signal);
        if (controller.signal.aborted || current !== generation) return;
        window.clearTimeout(expiry);
        setState(result.state);
        if (result.expiresAt) {
          expiry = window.setTimeout(check, Math.max(1000, result.expiresAt * 1000 - Date.now() + 500));
        }
      } catch {
        if (!controller.signal.aborted && current === generation) setState("error");
      }
    };
    void check();
    window.addEventListener("pageshow", check);
    window.addEventListener("focus", check);
    return () => { controller.abort(); window.clearTimeout(expiry); window.removeEventListener("pageshow", check); window.removeEventListener("focus", check); };
  }, []);
  return state;
}

function Logout() {
  const [error, setError] = useState(false);
  return <><button className="visitor-quiet" onClick={async () => {
    try { await visitor("logout", {}); window.location.replace("/"); } catch { setError(true); }
  }}>Log out</button>{error && <span role="alert">Log out failed. Try again.</span>}</>;
}

export function AccountLinks({ next }: { next: string }) {
  const state = useSession();
  return <nav aria-label="Account" className="account-links">{state === "unlocked"
    ? <><a href={next}>Continue to demo</a><Logout /></>
    : state === "locked" ? <><a href={authLink("/unlock", next)}>Unlock</a><Logout /></>
    : <><a href={authLink("/login", next)}>Log in</a><a className="visitor-primary" href={authLink("/signup", next)}>Sign up</a></>}
  </nav>;
}

function Brand() { return <a className="visitor-brand" href="/">AgentGate</a>; }

export function AccountPage({ path }: { path: string }) {
  const signup = path === "/signup", unlock = path === "/unlock", next = nextDemo();
  const state = useSession();
  const [visible, showPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    if (state === "unlocked") window.location.replace(next);
    if (unlock && state === "anonymous") window.location.replace(authLink("/login", next));
    if (!unlock && state === "locked") window.location.replace(authLink("/unlock", next));
  }, [state, next, unlock]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const read = (name: string) => String(fields.get(name) || "");
    if (signup && read("pin") !== read("confirm")) { setError("Enter the same PIN in both fields."); return; }
    setBusy(true); setError("");
    try {
      const result = await visitor<{ state: State }>(path.slice(1), unlock ? { pin: read("pin") } :
        { email: read("email").trim(), password: read("password"), ...(signup && { pin: read("pin") }) });
      window.location.replace(result.state === "locked" ? authLink("/unlock", next) : next);
    } catch (reason) {
      if (unlock && reason instanceof VisitorError && reason.status === 401) window.location.replace(authLink("/login", next));
      setError(reason instanceof Error ? reason.message : "Try again."); setBusy(false);
    }
  }
  const pinField = (name: string, label: string) => <label>{label}
    <input name={name} type="password" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
      minLength={6} autoComplete="off" placeholder="6 digits" required /></label>;
  return <main className="visitor-page"><header className="visitor-header"><Brand /><a href="/">Back to home</a></header>
    <div className="account-layout"><aside className="account-art" aria-label="Sample payment journey">
      <div className="account-art-copy"><p className="visitor-eyebrow">Payment journey</p><h2>From BillPal<br/>to the bank.</h2></div>
      <div className="account-ticket"><div className="ticket-top"><span>Electricity Board</span><span>Bill payment</span></div>
        <strong>₹1,850<span>.00</span></strong><PaymentPath /><div className="ticket-bottom">Bank ledger entry <b>Executed</b></div>
      </div></aside>
    <section className="auth-form"><p className="visitor-eyebrow">Customer access</p>
      <h1>{signup ? "Create an account." : unlock ? "Unlock your session." : "Welcome back."}</h1>
      <p>{signup ? "Choose a password and a personal PIN to explore AgentGate." : unlock ? "Enter your six-digit customer PIN to continue." : "Log in to continue your payment journey."}</p>
      <form onSubmit={submit}>
        {!unlock && <><label>Email address<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
        <div className="password-group"><label htmlFor="visitor-password">Password</label><span className="password-field"><input id="visitor-password" aria-describedby={signup ? "password-hint" : undefined} type={visible ? "text" : "password"} name="password"
          autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 10 : 1} maxLength={128} required />
          <button type="button" aria-label={visible ? "Hide password" : "Show password"} onClick={() => showPassword(!visible)}>{visible ? "Hide" : "Show"}</button></span>
          {signup && <small id="password-hint">Use at least 10 characters.</small>}</div></>}
        {signup && <div className="pin-pair">{pinField("pin", "Customer PIN")}{pinField("confirm", "Confirm PIN")}</div>}
        {unlock && pinField("pin", "Customer PIN")}
        {error && <p role="alert" className="visitor-error">{error}</p>}
        <button className="visitor-primary" disabled={busy}>{busy ? "Please wait…" : signup ? "Create account" : unlock ? "Unlock demo" : "Log in"}</button>
      </form>
      {unlock ? <Logout /> : <p className="auth-switch">{signup ? "Already have an account? " : "New to AgentGate? "}
        <a href={authLink(signup ? "/login" : "/signup", next)}>{signup ? "Log in" : "Sign up"}</a></p>}
    </section></div></main>;
}

export function SamplePage({ path }: { path: string }) {
  const state = useSession();
  useEffect(() => {
    if (state === "anonymous" || state === "locked")
      window.location.replace(authLink(state === "locked" ? "/unlock" : "/login", path));
  }, [state, path]);
  return <main className="visitor-page"><header className="visitor-header"><Brand />{state === "unlocked" && <Logout />}</header>
    {state === "unlocked" ? <SampleWorkspace path={path} /> : <p role="status">{state === "error" ?
      <>Could not check your session. <button onClick={() => window.location.reload()}>Try again</button></> : "Checking your session…"}</p>}
  </main>;
}
