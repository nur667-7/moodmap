import { useEffect, useState } from "react";
import { api, errText, type AdminReport, type AdminReview, type AdminStats, type FeedbackItem } from "../api";
import { useStore } from "../store";
import { Btn, Empty, Link } from "../ui";
import { plural, t } from "../i18n";

const TYPE: Record<string, string> = { HOURS: "Часы работы", CLOSED: "Закрыто", LOCATION: "Адрес/точка", PRICE: "Цена", PHOTO: "Фото", INFO: "Описание", REVIEW: "Отзыв", OTHER: "Другое" };

/** Панель администратора: посещаемость без персональных данных, сообщения о неточностях, модерация отзывов. */
export default function Admin() {
  const { user, toast } = useStore();
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [reports, setReports] = useState<AdminReport[]>([]);
  const [reviews, setReviews] = useState<AdminReview[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [err, setErr] = useState("");
  const load = () => Promise.all([api.adminStats().then(setStats), api.adminReports().then(setReports), api.adminReviews().then(setReviews), api.adminFeedback().then(setFeedback)])
    .catch((e) => setErr(errText(e)));
  useEffect(() => { if (user?.admin) load(); }, [user?.admin]); // eslint-disable-line

  if (!user?.admin) return <div className="page narrow"><Empty icon="lock" title={t("Нет доступа")} text={t("Раздел доступен только администраторам.")} /></div>;
  const max = Math.max(1, ...(stats?.traffic.byDay.map((d) => d.views) ?? [1]));
  const open = reports.filter((r) => r.status === "OPEN");

  return (
    <div className="page">
      <header className="page-head"><p className="eyebrow">{t("Администрирование")}</p><h1>{t("Панель управления")}</h1></header>
      {err && <p className="note danger">{err}</p>}
      {stats && (<>
        <div className="kpis wide">
          <div><b>{stats.traffic.total}</b><small>{t("просмотров за 30 дней")}</small></div>
          <div><b>{stats.users}</b><small>{t("пользователей")}</small></div>
          <div><b>{stats.reviews}</b><small>{t("опубликованных отзывов")}</small></div>
          <div><b>{stats.openReports + stats.openFeedback}</b><small>{t("открытых сообщений")}</small></div>
        </div>
        <div className="profile-grid">
          <section className="panel"><h2>{t("Просмотры по дням")}</h2>
            <div className="bars tall" role="img" aria-label={t("Просмотры страниц за 30 дней")}>
              {stats.traffic.byDay.map((d) => <div key={d.day} className="bar" title={`${d.day}: ${d.views}`}><i className={d.views ? "has" : ""} style={{ height: `${(d.views / max) * 100}%` }} /></div>)}
            </div>
            <p className="muted small">{t("Счётчик без cookies и персональных данных. Запросы с Do Not Track не учитываются.")}</p></section>
          <section className="panel"><h2>{t("Популярные страницы")}</h2>
            <table className="table"><tbody>{stats.traffic.top.map((t) => <tr key={t.path}><td><Link to={t.path}>{t.path}</Link></td><td className="num">{t.views}</td></tr>)}</tbody></table>
            {!stats.traffic.top.length && <p className="muted">{t("Данных пока нет.")}</p>}</section>
        </div>
      </>)}
      <section className="section"><div className="section-head"><h2>{t("Сообщения о неточностях (")}{open.length})</h2></div>
        {reports.length === 0 ? <p className="muted">{t("Сообщений нет.")}</p> : (
          <table className="table"><thead><tr><th>{t("Дата")}</th><th>{t("Место")}</th><th>{t("Тип")}</th><th>{t("Комментарий")}</th><th>{t("Статус")}</th></tr></thead>
            <tbody>{reports.map((r) => (
              <tr key={r.id} className={r.status === "OPEN" ? "" : "done"}>
                <td>{new Date(r.date).toLocaleDateString("ru")}</td><td><Link to={"/place/" + r.slug}>{r.slug}</Link></td>
                <td>{TYPE[r.type] ? t(TYPE[r.type]) : r.type}{r.reviewId ? ` #${r.reviewId}` : ""}</td><td>{r.comment || "—"}</td>
                <td>{r.status === "OPEN" ? <Btn kind="quiet" onClick={async () => { await api.adminResolve(r.id); toast(t("Отмечено как решённое")); load(); }}>{t("Решено")}</Btn> : t("Решено")}</td>
              </tr>))}</tbody></table>)}
      </section>
      <section className="section"><div className="section-head"><h2>{t("Обратная связь")} ({feedback.filter((f) => f.status === "OPEN").length})</h2></div>
        {feedback.length === 0 ? <p className="muted">{t("Сообщений нет.")}</p> : (
          <table className="table"><thead><tr><th>{t("Дата")}</th><th>{t("Тема")}</th><th>{t("Сообщение")}</th><th>Email</th><th>{t("Статус")}</th></tr></thead>
            <tbody>{feedback.map((f) => (
              <tr key={f.id} className={f.status === "OPEN" ? "" : "done"}>
                <td>{new Date(f.date).toLocaleDateString()}</td><td>{f.topic}</td><td className="clip">{f.message}</td>
                <td>{f.email ? <a href={"mailto:" + f.email}>{f.email}</a> : "—"}</td>
                <td>{f.status === "OPEN" ? <Btn kind="quiet" onClick={async () => { await api.adminResolveFeedback(f.id); load(); }}>{t("Решено")}</Btn> : t("Решено")}</td>
              </tr>))}</tbody></table>)}
      </section>
      <section className="section"><div className="section-head"><h2>{t("Отзывы")}</h2></div>
        {reviews.length === 0 ? <p className="muted">{t("Отзывов нет.")}</p> : (
          <table className="table"><thead><tr><th>ID</th><th>{t("Место")}</th><th>{t("Автор")}</th><th>{t("Оценка")}</th><th>{t("Текст")}</th><th></th></tr></thead>
            <tbody>{reviews.map((r) => (
              <tr key={r.id} className={r.hidden ? "done" : ""}>
                <td>{r.id}</td><td><Link to={"/place/" + r.slug}>{r.slug}</Link></td><td>{r.author}</td><td className="num">{r.rating}</td><td className="clip">{r.text}</td>
                <td><Btn kind="quiet" onClick={async () => { await api.adminSetHidden(r.id, !r.hidden); toast(r.hidden ? t("Отзыв опубликован") : t("Отзыв скрыт")); load(); }}>{r.hidden ? t("Показать") : t("Скрыть")}</Btn></td>
              </tr>))}</tbody></table>)}
      </section>
    </div>
  );
}
