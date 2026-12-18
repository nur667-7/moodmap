package kz.moodmap.shared;

import java.util.Locale;
import java.util.Map;
import org.springframework.context.i18n.LocaleContextHolder;

/** Тексты, которые формирует сервер. Язык — из Accept-Language запроса (ru по умолчанию, kk, en). */
public final class I18n {
    private I18n() {}

    private static final Map<String, String[]> T = Map.ofEntries(
            // ru, kk, en
            Map.entry("mood.QUIET", new String[]{"Тихо", "Тыныш", "Quiet"}),
            Map.entry("mood.INSPIRED", new String[]{"Вдохновение", "Шабыт", "Inspired"}),
            Map.entry("mood.CONNECTED", new String[]{"Вместе", "Бірге", "Together"}),
            Map.entry("mood.ADVENTUROUS", new String[]{"Приключение", "Шытырман", "Adventure"}),
            Map.entry("relaxed.radius", new String[]{"Рядом мало вариантов, расширили радиус", "Жақын жерде нұсқа аз, радиус кеңейтілді", "Few options nearby, search radius extended"}),
            Map.entry("relaxed.budget", new String[]{"Подняли бюджет на ступень", "Бюджет бір деңгейге көтерілді", "Budget raised by one step"}),
            Map.entry("relaxed.mood", new String[]{"Мест с этим настроением мало, показаны другие", "Бұл көңіл-күйге сай орын аз, басқалары көрсетілді", "Few places match this mood, showing others"}),
            Map.entry("reason.m", new String[]{"%d м по прямой", "түзу бойынша %d м", "%d m straight-line"}),
            Map.entry("reason.km", new String[]{"%s км по прямой", "түзу бойынша %s км", "%s km straight-line"}),
            Map.entry("reason.hoursUnknown", new String[]{"часы не уточнены", "жұмыс уақыты белгісіз", "hours not specified"}),
            Map.entry("reason.open24", new String[]{"круглосуточно", "тәулік бойы", "open 24 hours"}),
            Map.entry("reason.openUntil", new String[]{"открыто до %s", "%s дейін ашық", "open until %s"}),
            Map.entry("reason.rating", new String[]{"рейтинг %s в 2GIS", "2GIS рейтингі %s", "rated %s on 2GIS"}),
            Map.entry("reason.free", new String[]{"бесплатно", "тегін", "free"}),
            Map.entry("reason.new", new String[]{"новое для вас", "сіз үшін жаңа", "new for you"}),
            Map.entry("quest.MOOD2", new String[]{"Посетить 2 места с настроением «%s»", "«%s» көңіл-күйіндегі 2 орынға бару", "Visit 2 places with the “%s” mood"}),
            Map.entry("quest.NEW_PLACE", new String[]{"Посетить новое место", "Жаңа орынға бару", "Visit a new place"}),
            Map.entry("quest.DISTRICT", new String[]{"Отметить визит в районе «%s»", "«%s» ауданында келуді белгілеу", "Check in at the %s district"}),
            Map.entry("quest.VOTES3", new String[]{"Оценить атмосферу 3 мест", "3 орынның атмосферасын бағалау", "Rate the atmosphere of 3 places"}),
            Map.entry("quest.FREE", new String[]{"Посетить место со свободным входом", "Кіруі тегін орынға бару", "Visit a free-entry place"}),
            Map.entry("ach.FIRST_STEP", new String[]{"Первый визит", "Алғашқы келу", "First visit"}),
            Map.entry("ach.ALL_MOODS", new String[]{"Все четыре настроения", "Барлық төрт көңіл-күй", "All four moods"}),
            Map.entry("ach.FIVE_DISTRICTS", new String[]{"Пять районов", "Бес аудан", "Five districts"}),
            Map.entry("ach.EARLY_BIRD", new String[]{"Утренний визит", "Таңғы келу", "Morning visit"}),
            Map.entry("ach.NIGHT_OWL", new String[]{"Поздний визит", "Кешкі келу", "Late visit"}),
            Map.entry("weather.wet", new String[]{"осадки", "жауын-шашын", "precipitation"}),
            Map.entry("weather.dry", new String[]{"без осадков", "жауын-шашынсыз", "no precipitation"}));

    public static int idx() {
        Locale l = LocaleContextHolder.getLocale();
        return switch (l == null ? "ru" : l.getLanguage()) { case "kk" -> 1; case "en" -> 2; default -> 0; };
    }

    public static String t(String key, Object... args) {
        String[] v = T.get(key);
        if (v == null) return key;
        String s = v[idx()];
        return args.length == 0 ? s : String.format(Locale.ROOT, s, args);
    }

    /** Десятичная запятая для ru/kk, точка для en. */
    public static String num(double d) {
        String s = String.format(Locale.ROOT, "%.1f", d);
        return idx() == 2 ? s : s.replace('.', ',');
    }
}
