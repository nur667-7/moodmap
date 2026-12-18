import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, errText, type Reviews as ReviewsData } from "../api";
import { useStore } from "../store";
import { Btn, Segmented } from "../ui";
import { num1 } from "../util";
import { plural, t } from "../i18n";

const REPORT_TYPES: [string, string][] = [
  ["HOURS", "Неверные часы работы"], ["CLOSED", "Место закрыто навсегда"], ["LOCATION", "Неверный адрес или точка на карте"],
  ["PRICE", "Неверная цена"], ["PHOTO", "Фото не соответствует месту"], ["INFO", "Неверное описание"], ["OTHER", "Другое"],
];

/** Окно «Сообщить о неточности» (о месте или о конкретном отзыве). */
export function ReportDialog({ slug, reviewId, open, onClose }: { slug: string; reviewId?: number; open: boolean; onClose: () => void }) {
  const { toast } = useStore();
  const ref = useRef<HTMLDialogElement>(null);
  const [type, setType] = useState(reviewId ? "REVIEW" : "HOURS");
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { const d = ref.current; if (!d) return; if (open && !d.open) d.showModal(); if (!open && d.open) d.close(); }, [open]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api.report(slug, reviewId ? "REVIEW" : type, comment, reviewId); toast(t("Спасибо, сообщение отправлено")); setComment(""); onClose(); }
    catch (x) { toast(errText(x)); } finally { setBusy(false); }
  };
  return (
    <dialog ref={ref} className="dialog" onClose={onClose} onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <form className="dlg-body" onSubmit={submit}>
        <div className="dlg-head"><h2>{reviewId ? t("Пожаловаться на отзыв") : t("Сообщить о неточности")}</h2></div>
        {!reviewId && (
          <label className="field"><span>{t("Что не так")}</span>
            <select value={type} onChange={(e) => setType(e.target.value)}>
              {REPORT_TYPES.map(([v, label]) => <option key={v} value={v}>{t(label)}</option>)}
            </select></label>)}
        <label className="field"><span>{reviewId ? t("Причина") : t("Как правильно (необязательно)")}</span>
          <textarea rows={4} maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)}
            placeholder={reviewId ? t("Например: оскорбления, реклама, не о месте") : t("Например: по понедельникам закрыто")} /></label>
        <p className="muted small">{t("Сообщения проверяет редакция. Ваш email не передаётся.")}</p>
        <div className="two"><Btn type="submit" disabled={busy}>{t("Отправить")}</Btn><Btn type="button" kind="ghost" onClick={onClose}>{t("Отмена")}</Btn></div>
      </form>
    </dialog>
  );
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString(document.documentElement.lang || "ru", { day: "numeric", month: "long", year: "numeric" });

/** Отзывы: оставить может только тот, кто отметил визит в этом месте. */
export function ReviewsBlock({ slug }: { slug: string }) {
  const { user, go, toast } = useStore();
  const [data, setData] = useState<ReviewsData | null>(null);
  const [rating, setRating] = useState(5);
  const [text, setText] = useState("");
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reportId, setReportId] = useState<number | null>(null);
  const load = () => api.reviews(slug).then(setData).catch(() => setData(null));
  useEffect(() => { load(); }, [slug, user?.id]); // eslint-disable-line
  const mine = data?.items.find((r) => r.mine);

  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true);
    try { await api.saveReview(slug, rating, text); toast(t("Отзыв опубликован")); setEditing(false); await load(); }
    catch (x) { toast(errText(x)); } finally { setBusy(false); }
  };
  const remove = async () => { await api.deleteReview(slug).catch(() => {}); toast(t("Отзыв удалён")); setText(""); await load(); };
  const edit = () => { if (mine) { setRating(mine.rating); setText(mine.text); } setEditing(true); };

  return (
    <section className="reviews" aria-labelledby="reviews-h">
      <div className="section-head"><h2 id="reviews-h">{t("Отзывы посетителей")}</h2>
        {data && data.count > 0 && <span className="rev-sum"><b>{num1(data.average)}</b> {t("из 5")} · {data.count} {plural(data.count, ["отзыв", "отзыва", "отзывов"])}</span>}</div>
      {data?.items.map((r) => (
        <article key={r.id} className="review">
          <header><b>{r.author}</b><span className="score" aria-label={t("Оценка {n} из 5", { n: r.rating })}>{r.rating}/5</span><small>{fmtDate(r.date)}</small></header>
          <p>{r.text}</p>
          <div className="rev-actions">
            {r.mine ? <><button className="text-link small" onClick={edit}>{t("Изменить")}</button><button className="text-link small" onClick={remove}>{t("Удалить")}</button></>
              : <button className="text-link small" onClick={() => setReportId(r.id)}>{t("Пожаловаться")}</button>}
          </div>
        </article>))}
      {data && data.count === 0 && <p className="muted">{t("Отзывов пока нет.")}</p>}
      {!user ? <p className="muted small"><button className="text-link small" onClick={() => go("/login")}>{t("Войдите")}</button>{t(", чтобы оставить отзыв после посещения.")}</p>
        : !data?.canReview ? <p className="muted small">{t("Отзыв можно оставить после отметки визита в этом месте.")}</p>
        : (!mine || editing) ? (
          <form className="rev-form" onSubmit={submit}>
            <label className="lbl" id="rate-l">{t("Ваша оценка")}</label>
            <Segmented label={t("Оценка")} value={rating} onChange={setRating} options={[1, 2, 3, 4, 5].map((v) => ({ v, t: String(v) }))} />
            <label className="field"><span>{t("Отзыв")}</span>
              <textarea rows={4} minLength={10} maxLength={1000} required value={text} onChange={(e) => setText(e.target.value)}
                placeholder={t("Что понравилось, что стоит учесть другим посетителям")} /></label>
            <small className="muted">{text.length}{t("/1000, минимум 10 символов")}</small>
            <div className="two"><Btn type="submit" disabled={busy || text.trim().length < 10}>{mine ? t("Сохранить") : t("Опубликовать")}</Btn>
              {editing && <Btn type="button" kind="ghost" onClick={() => setEditing(false)}>{t("Отмена")}</Btn>}</div>
          </form>) : null}
      <ReportDialog slug={slug} reviewId={reportId ?? undefined} open={reportId !== null} onClose={() => setReportId(null)} />
    </section>
  );
}
