import { useEffect, useState, type FormEvent } from "react";
import { api, errText } from "../api";
import { FAQ } from "../faq";
import { t } from "../i18n";
import { useStore } from "../store";
import { Btn, Segmented } from "../ui";

const TOPICS = [["QUESTION", "Вопрос"], ["IDEA", "Предложение"], ["BUG", "Ошибка в работе"], ["PLACE", "Данные о месте"], ["OTHER", "Другое"]] as const;

/** Помощь: ответы на частые вопросы и форма обратной связи. */
export default function Help() {
  const { user, toast } = useStore();
  const [topic, setTopic] = useState<string>("QUESTION");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  useEffect(() => { if (location.hash === "#feedback") document.getElementById("feedback")?.scrollIntoView(); }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api.feedback(topic, message, user ? undefined : email); setSent(true); setMessage(""); }
    catch (x) { toast(errText(x)); } finally { setBusy(false); }
  };

  return (
    <div className="page narrow">
      <header className="page-head"><p className="eyebrow">{t("Помощь")}</p><h1>{t("Вопросы и ответы")}</h1></header>
      <section className="l-faq">
        {FAQ.map(([q, a]) => <details key={q}><summary>{t(q)}</summary><p>{t(a)}</p></details>)}
      </section>
      <section id="feedback" className="panel feedback">
        <h2>{t("Обратная связь")}</h2>
        {sent ? (
          <div><p><b>{t("Спасибо, сообщение получено.")}</b></p>
            <p className="muted">{user || email ? t("Если потребуется ответ, мы напишем на указанный email.") : t("Мы прочитаем его в ближайшее время.")}</p>
            <Btn kind="ghost" onClick={() => setSent(false)}>{t("Отправить ещё")}</Btn></div>
        ) : (
          <form onSubmit={submit}>
            <span className="lbl">{t("Тема")}</span>
            <Segmented label={t("Тема")} value={topic} onChange={setTopic} options={TOPICS.map(([v, l]) => ({ v: v as string, t: t(l) }))} />
            <label className="field"><span>{t("Сообщение")}</span>
              <textarea rows={5} minLength={10} maxLength={2000} required value={message} onChange={(e) => setMessage(e.target.value)}
                placeholder={t("Опишите вопрос или предложение")} /></label>
            {!user && <label className="field"><span>{t("Email для ответа (необязательно)")}</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" /></label>}
            <p className="muted small">{t("Email используется только для ответа на это сообщение.")}</p>
            <Btn type="submit" disabled={busy || message.trim().length < 10}>{busy ? t("Отправляем…") : t("Отправить")}</Btn>
          </form>)}
      </section>
    </div>
  );
}
