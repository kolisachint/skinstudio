import { useEffect, useRef, useState } from "react";
import { clock, dmy, inr, weekday } from "../core/kit";
import type { Acts, Out } from "../core/api";
import { line, type Panel, useApp, useGet, useSend } from "./client";
import { Back, called, Empty, More, Wait, waLink } from "./bits";
import { Icon } from "./icons";

// Private links for a patient: one thing at a time, a code on another way, and a list of what is still open.

type Made = Out<Acts["link.visit"]>;
/** The patient's page stands beside the app: /my/ next to /app/. A page inside another page has no address of its own to give. */
const framed = window.self !== window.top;
const address = (key: string): string => { const u = new URL("../my/", location.href.replace(/\/app$/, "/app/")); return `${u.origin === "null" ? "" : u.origin}${/\/app\/?$|\/app\/index/.test(location.pathname) ? u.pathname : "/my/"}#${key}`; };
export function Links({ from }: { from: Extract<Panel, { kind: "link" }> }) {
  const app = useApp(), { can, me } = app, q = useGet("patient", { id: from.patient }), open = useGet("links", { patient: from.patient }), [made, setMade] = useState<Made | null>(null), [list, setList] = useState(!from.visit && !from.bill), [copied, setCopied] = useState<"" | "yes" | "no">(""), [busy, run] = useSend(), once = useRef(false), p = q.data, short = called(from.name);
  const make = (name: "link.visit" | "link.bill" | "link.rx" | "link.consent", input: object) => run(async () => { const r = await app.do(name, input); if (r) { setMade(r); setCopied(""); } else setList(true); });
  // Right after booking it is clear what to send, so the link is made at once.
  useEffect(() => { if (once.current || list) return; once.current = true; void (from.visit ? make("link.visit", { id: from.visit }) : make("link.bill", { id: from.bill })); }, []);
  if (!made && !list) return <><h2>{from.visit ? "Send the visit details" : "Send the bill"}</h2><Empty>One moment…</Empty></>;
  const visits = open.data?.visits ?? [], bills = can("money") && p ? p.bills.filter((b) => !b.cancelled).slice(0, 3) : [], rx = can("rx") && p ? p.story.filter((m) => m.kind === "rx" && !m.title.includes("replaced")).slice(0, 2) : [], treat = [...new Map(visits.filter((v) => v.treatment).map((v) => [v.service, v])).values()];
  if (made) {
    const url = address(made.key), v = from.visit ? visits.find((x) => x.id === from.visit) : undefined, text = `Hello ${short}, this is ${me.settings.clinic}. ${v ? `Your visit is on ${weekday(v.date)}, ${dmy(v.date)}, ${clock(v.start)}. ` : ""}Here is your private page: ${url} It asks for a code that we tell you ourselves. It opens until ${dmy(made.ends)}.`;
    const copy = async () => { try { await navigator.clipboard.writeText(url); setCopied("yes"); } catch { setCopied("no"); } }, mobile = from.mobile || p?.mobile || "";
    return <><h2>{made.what} for {from.name}</h2>
      <div className="codebox"><span>Code</span><b>{made.code.slice(0, 3)} {made.code.slice(3)}</b></div>
      <p>Send the link. Tell {short} the code yourself, here or on the phone. Never write both in one message.</p>
      <div className="stack">
        {mobile && <a className="btn" href={waLink(mobile, text)} target="_blank" rel="noreferrer"><Icon n="calls" />Send with WhatsApp</a>}
        <button className={`btn ${mobile ? "ghost" : ""}`} onClick={copy}>{copied === "yes" ? <><Icon n="check" size={20} />Copied, without the code</> : "Copy the link"}</button>
        <p className="sr" role="status">{copied === "yes" ? "The link is copied, without the code" : ""}</p>
        {copied === "no" && <p className="warn" role="alert">Copying is not allowed here. Select this link and copy it.<span className="linktext">{url}</span></p>}
        <Back to={from.back} /></div>
      <p className="hush">The code shows only now. The page opens until {dmy(made.ends)}, and locks after 5 wrong codes.</p>
      <More say="More about this link">
        {framed && line.local ? <button className="link" onClick={() => window.parent.postMessage({ skin: "open", page: "my", key: made.key }, "*")}>See what {short} sees</button> : <a className="link" href={url} target="_blank" rel="noreferrer">See what {short} sees</a>}
        <p className="linktext">{url}</p>
        <button className="link" onClick={() => { setMade(null); setList(true); }}>Send something else</button>
      </More></>;
  }
  if (!p) return <Wait q={q}>{null}</Wait>;
  return <><h2>Private link for {from.name}</h2><p>Each link shows one thing, asks for a code, and closes after 7 days.</p>
    <div className="rows">
      {visits.map((v) => <button className="row" disabled={busy} key={`v${v.id}`} onClick={() => make("link.visit", { id: v.id })}><span><b>Visit on {dmy(v.date)}, {clock(v.start)}</b><span>{v.what}. They can confirm it or ask for another time</span></span></button>)}
      {treat.map((v) => <button className="row" disabled={busy} key={`c${v.service}`} onClick={() => make("link.consent", { patient: from.patient, service: v.service })}><span><b>Consent text, {v.what}</b><span>To read at home. They sign here, with the doctor</span></span></button>)}
      {bills.map((b) => <button className="row" disabled={busy} key={b.id} onClick={() => make("link.bill", { id: b.id })}><span><b>Bill {b.id}</b><span>{dmy(b.date)}, {inr(b.total)}{b.due > 0 ? `, ${inr(b.due)} due` : ", paid"}</span></span></button>)}
      {rx.map((m) => <button className="row" disabled={busy} key={m.key} onClick={() => make("link.rx", { id: Number(m.id) })}><span><b>Prescription, {dmy(m.date)}</b><span>{m.detail}</span></span></button>)}
      {visits.length + bills.length + rx.length === 0 && <Empty>Nothing to send yet. Book a visit first.</Empty>}
    </div><Back to={from.back} />
    {(open.data?.open.length ?? 0) > 0 && <><h3>Open links</h3><div className="rows">{open.data?.open.map((l) => <div className="row" key={l.id}><span><b>{l.what}</b><span>{l.stuck ? "Locked after 5 wrong codes" : l.opened ? `Opened ${dmy(l.opened)}, ${l.opened.slice(11)}` : "Not opened yet"}. Until {dmy(l.ends)}</span></span><button className="btn small ghost" onClick={() => void app.do("link.close", { id: l.id })}>Close it</button></div>)}</div></>}
  </>;
}
