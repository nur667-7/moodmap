import { useEffect } from "react";
import { FAQ } from "../faq";
import Footer from "../Footer";
import { Icon, type IconName } from "../icons";
import { t } from "../i18n";
import { useStore, type Lang } from "../store";
import { Btn, Link } from "../ui";
import { COLLECTIONS } from "../util";

const FEATURES: [IconName, string, string][] = [
  ["compass", "Подбор по настроению", "Три вопроса: настроение, время и бюджет. В ответ три места разных категорий с объяснением, почему выбраны именно они."],
  ["walk", "Пешая доступность", "Зона «пешком за 10, 15 или 20 минут» строится по реальной сети улиц, а не по кругу на карте."],
  ["route", "Вечер за 2 часа", "Готовый маршрут из трёх мест с расписанием: прогулка, кафе и культурная или видовая точка."],
  ["clock", "Точные часы и погода", "Учитываются перерывы, выходные и работа после полуночи. В мороз и дождь подбор предлагает места в помещении."],
  ["star", "Отзывы после визита", "Оставить отзыв можно только после отметки визита на месте. Так отзывы пишут те, кто там действительно был."],
  ["lock", "Приватность", "Без рекламы и трекеров. Координаты не сохраняются, данные можно выгрузить или удалить в один клик."],
];

const STEPS: [string, string][] = [
  ["Выберите настроение", "Тихо, вдохновение, встреча с друзьями или активный отдых, а также время и бюджет."],
  ["Получите подборку", "Три места рядом с объяснением выбора, часами работы и временем пешком."],
  ["Отметьте визит", "На месте отметьте визит: появятся отзывы, задания недели и статистика."],
];

/** Ознакомительная страница: что это за сервис, чем полезен и как начать. Видна гостям до входа. */
export default function Landing() {
  const { places, user, go, lang, setLang } = useStore();
  useEffect(() => { localStorage.setItem("moodmap.seen", "1"); }, []);
  const open = () => go("/");
  const withPhotos = places.filter((p) => p.photoUrl).length;

  return (
    <div className="landing">
      <header className="l-head">
        <div className="l-wrap l-head-in">
          <Link className="logo" to="/welcome"><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><rect width="26" height="26" rx="7" fill="var(--accent)" /><path d="M6 19V8.5L13 6l7 2.5V19M13 6v13" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>moodmap</Link>
          <nav className="l-nav" aria-label={t("Разделы страницы")}>
            <a href="#features">{t("Возможности")}</a><a href="#how">{t("Как это работает")}</a><a href="#faq">{t("Вопросы")}</a>
          </nav>
          <div className="l-actions">
            <select className="l-lang" value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t("Язык")}>
              <option value="ru">RU</option><option value="kk">KZ</option><option value="en">EN</option>
            </select>
            {user ? null : <Link className="btn quiet" to="/login">{t("Войти")}</Link>}
            <Btn onClick={open}><span className="long">{t("Открыть приложение")}</span><span className="short">{t("Открыть")}</span></Btn>
          </div>
        </div>
      </header>

      <main id="main" tabIndex={-1}>
        <section className="l-hero l-wrap">
          <div className="l-hero-text">
            <p className="eyebrow">{t("Алматы · бесплатно и без рекламы")}</p>
            <h1>{t("Куда сходить в Алматы прямо сейчас")}</h1>
            <p className="l-lead">{t("MoodMap подбирает места по настроению, свободному времени, бюджету и погоде. Открытые сейчас, рядом с вами и с понятным объяснением выбора.")}</p>
            <div className="l-cta">
              <Btn onClick={open} icon="compass">{t("Подобрать место")}</Btn>
              {!user && <Btn kind="ghost" onClick={() => go("/register")}>{t("Создать аккаунт")}</Btn>}
            </div>
            <ul className="l-trust">
              <li><b>{places.length || 222}</b> {t("мест в каталоге")}</li>
              <li><b>{withPhotos || 37}</b> {t("с фотографиями")}</li>
              <li><b>3</b> {t("языка интерфейса")}</li>
              <li><b>0 ₸</b> {t("стоимость")}</li>
            </ul>
          </div>
          <figure className="l-shot main">
            <div className="l-window"><span /><span /><span /></div>
            <img src="/landing/home.jpg" width={1440} height={900} alt={t("Главный экран MoodMap: выбор настроения, времени и бюджета")} />
          </figure>
        </section>

        <section id="features" className="l-section l-wrap">
          <p className="eyebrow">{t("Возможности")}</p>
          <h2 className="l-h2">{t("Всё, чтобы решить, куда пойти, за минуту")}</h2>
          <div className="l-features">
            {FEATURES.map(([icon, title, text]) => (
              <article key={title} className="l-feature"><span className="l-ic"><Icon name={icon} size={22} /></span>
                <h3>{t(title)}</h3><p>{t(text)}</p></article>))}
          </div>
        </section>

        <section id="how" className="l-section l-band">
          <div className="l-wrap">
            <p className="eyebrow">{t("Как это работает")}</p>
            <h2 className="l-h2">{t("Три шага от вопроса до места")}</h2>
            <ol className="l-steps">
              {STEPS.map(([title, text], i) => <li key={title}><span className="l-num">{i + 1}</span><h3>{t(title)}</h3><p>{t(text)}</p></li>)}
            </ol>
            <div className="l-shots">
              <figure className="l-shot"><img src="/landing/place.jpg" width={1440} height={900} loading="lazy" alt={t("Страница места: фото, часы работы, маршрут и отзывы")} /><figcaption>{t("Страница места: часы работы, маршрут пешком, отзывы")}</figcaption></figure>
              <figure className="l-shot"><img src="/landing/plan.jpg" width={1440} height={900} loading="lazy" alt={t("Маршрут «Вечер за 2 часа» с расписанием и картой")} /><figcaption>{t("«Вечер за 2 часа»: три места с расписанием")}</figcaption></figure>
            </div>
          </div>
        </section>

        <section className="l-section l-wrap">
          <p className="eyebrow">{t("Подборки")}</p>
          <h2 className="l-h2">{t("Готовые идеи на любой случай")}</h2>
          <div className="l-colls">
            {COLLECTIONS.map((c) => (
              <Link key={c.id} className="l-coll" to={"/collections?c=" + c.id}><b>{t(c.title)}</b><span>{t(c.text)}</span>
                <small>{places.filter(c.match).length} {t("мест")}</small></Link>))}
          </div>
        </section>

        <section id="faq" className="l-section l-wrap"><div className="l-faq">
          <p className="eyebrow">{t("Вопросы")}</p>
          <h2 className="l-h2">{t("Частые вопросы")}</h2>
          {FAQ.map(([q, a]) => <details key={q}><summary>{t(q)}</summary><p>{t(a)}</p></details>)}
          <p className="muted">{t("Не нашли ответ?")} <Link to="/help#feedback">{t("Напишите нам")}</Link></p>
        </div></section>

        <section className="l-final">
          <div className="l-wrap">
            <h2>{t("Попробуйте прямо сейчас")}</h2>
            <p>{t("Регистрация не нужна: откройте приложение и выберите настроение.")}</p>
            <Btn onClick={open} icon="compass">{t("Открыть приложение")}</Btn>
          </div>
        </section>
      </main>
      <Footer wide />
    </div>
  );
}
