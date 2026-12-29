import { motion } from "motion/react";
import { useState } from "react";
import { initials } from "../core/kit";
import { ROLE, type Role } from "../core/words";
import { line, type Refused, useApp, useSend } from "./client";
import { Chips, Field, Form } from "./bits";
import { show, viewNow } from "./view";

// The door: signing in, the first start of an empty clinic, and a person's own settings.

export interface State { me: boolean; setup: boolean; clinic: string; demo: { logins: { login: string; name: string }[]; password: string } | null }
export function Door({ s, why, done }: { s: State; why: string; done: () => void }) {
  const [login, setLogin] = useState(""), [password, setPass] = useState(""), [say, setSay] = useState(why), [busy, run] = useSend();
  const enter = (l: string, p: string) => run(async () => { try { await line.send("/api/login", { login: l, password: p }); done(); } catch (e) { setSay((e as Refused).message); setPass(""); } });
  if (s.setup) return <First s={s} done={done} />;
  return (
    <div className="sign"><motion.section className="signin" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
      <h1 className="brand">{s.clinic}</h1>
      {say && <p className="warn" role="alert">{say}</p>}
      {s.demo && <><p><b className="demoword">DEMO DATA</b> Every person, number and price is invented. Choose who you want to be.{line.local && " Everything stays in this browser."}</p>
        <div className="picks">{s.demo.logins.map((u, i) => <motion.button key={u.login} disabled={busy} initial={{ x: -20, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ delay: i * 0.05 }} onClick={() => enter(u.login, s.demo?.password ?? "")}><span className={`face tone-${["coral", "aqua", "sand", "leaf", "pink"][i]}`}>{initials(u.name)}</span><b>{ROLE[u.login as Role]}</b><span>{u.name}</span></motion.button>)}</div>
        <div className="sizes"><span>Show it on a</span><Size /></div></>}
      {!s.demo && <Form busy={busy} go="Sign in" send={() => enter(login, password)}><Field label="Login name" value={login} set={setLogin} autoComplete="username" autoFocus /><Field label="Password" type="password" value={password} set={setPass} autoComplete="current-password" /></Form>}
    </motion.section></div>
  );
}
function First({ s, done }: { s: State; done: () => void }) {
  const [f, setF] = useState({ code: "", clinic: s.clinic, name: "", login: "", password: "" }), [say, setSay] = useState(""), [busy, run] = useSend(), t = (k: keyof typeof f) => (v: string) => setF({ ...f, [k]: v });
  return <div className="sign"><section className="signin"><h1 className="brand">Set up the clinic</h1><p>This is the first start. The server printed a setup code when it started. Only the owner should have it.</p>{say && <p className="warn" role="alert">{say}</p>}
    <Form busy={busy} go="Start the clinic" send={() => run(async () => { try { await line.send("/api/setup", f); done(); } catch (e) { setSay((e as Refused).message); } })}><Field label="Setup code" value={f.code} set={t("code")} /><Field label="Clinic name" value={f.clinic} set={t("clinic")} /><Field label="Your name" value={f.name} set={t("name")} /><Field label="Login name" value={f.login} set={t("login")} autoComplete="username" /><Field label="Password, at least 10 characters" type="password" value={f.password} set={t("password")} autoComplete="new-password" /></Form></section></div>;
}
export const theme = { get: (): string => { try { return localStorage.getItem("theme") ?? "auto"; } catch { return "auto"; } }, set(v: string) { try { localStorage.setItem("theme", v); } catch { /* the choice lasts until the page closes */ } theme.apply(v); }, apply(v: string) {
  // The page around the demo may have set light or dark. "Like the device" leaves that alone.
  if (v !== "auto") { document.documentElement.dataset["theme"] = v; theme.mine = true; }
  else if (theme.mine) { delete document.documentElement.dataset["theme"]; theme.mine = false; }
}, mine: false };
/** The app in the size of a phone or of a desktop, on any device. */
function Size() {
  return <Chips from={[["phone", "Phone"], ["desktop", "Desktop"]] as const} value={viewNow()} set={(v) => { if (v !== viewNow()) show(v); }} label="Screen size" />;
}
const small = Math.min(screen.width, screen.height) < 600;
export function You() {
  const app = useApp(), { me } = app, [t, setT] = useState(theme.get()), [old, setOld] = useState(""), [fresh, setFresh] = useState(""), [busy, run] = useSend();
  return <><h2>{me.name}</h2><p>{me.job}, signs in as “{me.login}”</p>
    {me.mustChange && <p className="warn">Choose your own password now.</p>}
    <h3>Motion</h3><Chips from={[["full", "Full"], ["calm", "Calm"], ["still", "Still"]] as const} value={me.motion} set={(v) => void app.do("me.motion", { motion: v })} label="Motion" />
    <p className="hush">{me.motion === "full" ? "People move to their next place, equipment moves while it starts, and pages arrive once." : me.motion === "calm" ? "Only people and numbers that change move. Nothing moves for decoration." : "Nothing moves. Changes show at once."}</p>
    <h3>Light or dark</h3><Chips from={[["auto", "Like the device"], ["light", "Light"], ["dark", "Dark"]] as const} value={t as "auto"} set={(v) => { theme.set(v); setT(v); }} label="Theme" />
    {(me.settings.demo || small) && <><h3>Screen size</h3><Size /></>}
    {!me.settings.demo && <Form title="Change your password" busy={busy} go="Change it" send={() => run(async () => { if (await app.do("me.password", { old, fresh })) { setOld(""); setFresh(""); } })}><Field label="Old password" type="password" autoComplete="current-password" value={old} set={setOld} /><Field label="New password, at least 10 characters" type="password" autoComplete="new-password" value={fresh} set={setFresh} /></Form>}
    {me.settings.demo && me.role === "owner" && <button className="btn ghost" onClick={async () => { if (await app.post("/api/demo")) app.leave(); }}>Start the demo again</button>}
    <button className="btn" onClick={async () => { await line.send("/api/logout", {}); app.leave(); }}>Sign out</button></>;
}
