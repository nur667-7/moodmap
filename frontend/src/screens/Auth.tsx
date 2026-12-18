import { useState, type FormEvent } from "react";
import { api, ApiError, errText } from "../api";
import { useStore } from "../store";
import { Btn, Link } from "../ui";
import { plural, t } from "../i18n";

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
        <div><h2>{t("Алматы,")}<br />{t("по настроению.")}</h2><p>{t("Подбор мест с учётом настроения, свободного времени, бюджета и погоды.")}</p></div>
        <small>{t("Каталог составлен вручную. Без рекламы и платной выдачи.")}</small>
      </div>
      <div className="auth-form">
        <form onSubmit={submit} noValidate>
          <h1>{reg ? t("Регистрация") : t("Вход")}</h1>
          <p className="muted">{reg ? t("Аккаунт нужен для сохранённых мест, визитов и статистики.") : t("Войдите, чтобы открыть сохранённые места и статистику.")}</p>
          {reg && <Field label={t("Имя")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" error={fields.name} />}
          <Field label="Email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" error={fields.email} />
          <Field label={t("Пароль")} type={show ? "text" : "password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })}
            autoComplete={reg ? "new-password" : "current-password"} error={fields.password} />
          <div className="pw-row"><label className="check"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />{t("Показать пароль")}</label>
            {!reg && <Link to="/forgot">{t("Забыли пароль?")}</Link>}</div>
          {reg && <label className="check consent"><input type="checkbox" required checked={f.consent} onChange={(e) => setF({ ...f, consent: e.target.checked })} aria-invalid={!!fields.consent} />
            <span>{t("Я принимаю")} <Link to="/terms" target="_blank">{t("условия использования")}</Link> {t("и даю согласие на обработку персональных данных согласно")} <Link to="/privacy" target="_blank">{t("политике конфиденциальности")}</Link></span></label>}
          {fields.consent && <em className="err" role="alert">{fields.consent}</em>}
          {err && !Object.keys(fields).length && <p className="err" role="alert">{err}</p>}
          <Btn type="submit" disabled={busy || (reg && !f.consent)}>{busy ? t("Подождите…") : reg ? t("Создать аккаунт") : t("Войти")}</Btn>
          <p className="muted center">{reg ? t("Уже есть аккаунт? ") : t("Нет аккаунта? ")}<Link to={reg ? "/login" : "/register"}>{reg ? t("Войти") : t("Создать")}</Link></p>
          <p className="center"><button type="button" className="text-link" onClick={() => go("/")}>{t("Продолжить без аккаунта")}</button></p>
        </form>
      </div>
    </div>
  );
}

/** Запрос ссылки для сброса пароля. Ответ одинаковый для любого email: не раскрываем, зарегистрирован ли адрес. */
export function Forgot() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api.forgot(email); setSent(true); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <div className="auth single">
      <div className="auth-form">
        {sent ? (
          <div className="form-box"><h1>{t("Проверьте почту")}</h1>
            <p className="muted">{t("Если адрес")} {email} {t("зарегистрирован, мы отправили на него ссылку для смены пароля. Ссылка действует 30 минут.")}</p>
            <p><Link to="/login">{t("Вернуться ко входу")}</Link></p></div>
        ) : (
          <form className="form-box" onSubmit={submit} noValidate>
            <h1>{t("Восстановление пароля")}</h1>
            <p className="muted">{t("Укажите email, с которым вы регистрировались.")}</p>
            <Field label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
            {err && <p className="err" role="alert">{err}</p>}
            <Btn type="submit" disabled={busy || !email.includes("@")}>{busy ? t("Отправляем…") : t("Получить ссылку")}</Btn>
            <p className="muted center"><Link to="/login">{t("Вернуться ко входу")}</Link></p>
          </form>)}
      </div>
    </div>
  );
}

export function Reset() {
  const { go, toast } = useStore();
  const token = new URLSearchParams(location.search).get("token") ?? "";
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr("");
    try { await api.reset(token, pw); toast(t("Пароль изменён. Войдите с новым паролем")); go("/login"); }
    catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <div className="auth single">
      <div className="auth-form">
        <form className="form-box" onSubmit={submit} noValidate>
          <h1>{t("Новый пароль")}</h1>
          {!token ? <p className="err">{t("В ссылке нет кода восстановления.")} <Link to="/forgot">{t("Запросите новую ссылку")}</Link>.</p> : (<>
            <Field label={t("Новый пароль")} type="password" value={pw} onChange={(e) => setPw(e.target.value)} autoComplete="new-password" />
            <small className="muted">{t("Не короче 8 символов.")}</small>
            {err && <p className="err" role="alert">{err}</p>}
            <Btn type="submit" disabled={busy || pw.length < 8}>{busy ? t("Сохраняем…") : t("Сохранить пароль")}</Btn></>)}
        </form>
      </div>
    </div>
  );
}
