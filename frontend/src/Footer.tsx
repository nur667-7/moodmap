import { t } from "./i18n";
import { useStore, type Lang } from "./store";
import { Link } from "./ui";

const REPO = "https://github.com/nur667-7/moodmap";

/** Подвал сайта: разделы, помощь, документы, язык и атрибуции источников данных. */
export default function Footer({ wide }: { wide?: boolean }) {
  const { lang, setLang } = useStore();
  return (
    <footer className={"site-foot" + (wide ? " wide" : "")}>
      <div className="foot-grid">
        <div className="foot-brand">
          <Link className="logo" to="/welcome"><svg width="26" height="26" viewBox="0 0 26 26" aria-hidden><rect width="26" height="26" rx="7" fill="var(--accent)" /><path d="M6 19V8.5L13 6l7 2.5V19M13 6v13" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>moodmap</Link>
          <p>{t("Подбор мест в Алматы по настроению, времени, бюджету и погоде.")}</p>
          <label className="foot-lang"><span>{t("Язык")}</span>
            <select value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={t("Язык")}>
              <option value="ru">Русский</option><option value="kk">Қазақша</option><option value="en">English</option>
            </select></label>
        </div>
        <nav aria-label={t("Продукт")}><h3>{t("Продукт")}</h3>
          <Link to="/explore">{t("Обзор мест")}</Link><Link to="/plan">{t("Вечер за 2 часа")}</Link>
          <Link to="/collections">{t("Подборки")}</Link><Link to="/saved">{t("Сохранённое")}</Link></nav>
        <nav aria-label={t("Помощь")}><h3>{t("Помощь")}</h3>
          <Link to="/welcome">{t("О сервисе")}</Link><Link to="/help">{t("Вопросы и ответы")}</Link>
          <Link to="/help#feedback">{t("Обратная связь")}</Link><a href={REPO} target="_blank" rel="noreferrer">GitHub</a></nav>
        <nav aria-label={t("Документы")}><h3>{t("Документы")}</h3>
          <Link to="/privacy">{t("Политика конфиденциальности")}</Link><Link to="/terms">{t("Условия использования")}</Link>
          <Link to="/about">{t("Источники и лицензии")}</Link></nav>
      </div>
      <div className="foot-bottom">
        <span>© {new Date().getFullYear()} MoodMap · {t("Алматы")}</span>
        <span>{t("Данные")}: © {t("участники")} OpenStreetMap (ODbL), Wikimedia Commons, 2ГИС, Open-Meteo</span>
      </div>
    </footer>
  );
}
