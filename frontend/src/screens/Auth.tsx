import { useState, type FormEvent } from "react";
import { api, ApiError, errText } from "../api";
import { useStore } from "../store";
import { Btn, Link } from "../ui";

function Field({ label, error, ...p }: React.InputHTMLAttributes<HTMLInputElement> & { label: string; error?: string }) {
  return (
    <label className="field"><span>{label}</span>
      <input {...p} aria-invalid={!!error} />
      {error && <em className="err" role="alert">{error}</em>}</label>
  );
}

export default function Auth({ mode }: { mode: "login" | "register" }) {
  const { afterAuth, go } = useStore();
  const [f, setF] = useState({ name: "", email: "", password: "", consent: false });
  const [show, setShow] = useState(false);
  const [err, setErr] = useState("");
  const [fields, setFields] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const reg = mode === "register";

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(""); setFields({}); setBusy(true);
    try { await afterAuth(reg ? await api.register(f) : await api.login({ email: f.email, password: f.password })); }
    catch (x) {
      if (x instanceof ApiError && x.code === "VALIDATION") setFields((x.body.fields as Record<string, string>) ?? {});
      setErr(errText(x));
    } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <div className="auth-art">
        <Link className="logo big" to="/"><svg width="34" height="34" viewBox="0 0 26 26" aria-hidden><rect width="26" height="26" rx="7" fill="#fff" /><path d="M6 19V8.5L13 6l7 2.5V19M13 6v13" fill="none" stroke="var(--accent)" strokeWidth="1.5" strokeLinejoin="round" /></svg>moodmap</Link>
        <div><h2>Алматы,<br />по настроению.</h2><p>Подбор мест с учётом настроения, свободного времени, бюджета и погоды.</p></div>
        <small>Каталог составлен вручную. Без рекламы и платной выдачи.</small>
      </div>
      <div className="auth-form">
        <form onSubmit={submit} noValidate>
          <h1>{reg ? "Регистрация" : "Вход"}</h1>
          <p className="muted">{reg ? "Аккаунт нужен для сохранённых мест, визитов и статистики." : "Войдите, чтобы открыть сохранённые места и статистику."}</p>
          {reg && <Field label="Имя" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" error={fields.name} />}
          <Field label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" error={fields.email} />
          <Field label="Пароль" type={show ? "text" : "password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}
            autoComplete={reg ? "new-password" : "current-password"} error={fields.password} />
          <label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Показать пароль</label>
          {reg && <label className="check consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} aria-invalid={!!fields.consent} />
            <span>Я принимаю <Link to="/terms" target="_blank">условия использования</Link> и даю согласие на обработку персональных данных согласно <Link to="/privacy" target="_blank">политике конфиденциальности</Link></span></label>}
          {fields.consent && <em className="err" role="alert">{fields.consent}</em>}
          {err && !Object.keys(fields).length && <p className="err" role="alert">{err}</p>}
          <Btn type="submit" disabled={busy || (reg && !f.consent)}>{busy ? "Подождите…" : reg ? "Создать аккаунт" : "Войти"}</Btn>
          <p className="muted center">{reg ? "Уже есть аккаунт? " : "Нет аккаунта? "}<Link to={reg ? "/login" : "/register"}>{reg ? "Войти" : "Создать"}</Link></p>
          <p className="center"><button type="button" className="text-link" onClick={() => go("/")}>Продолжить без аккаунта</button></p>
        </form>
      </div>
    </div>
  );
}
