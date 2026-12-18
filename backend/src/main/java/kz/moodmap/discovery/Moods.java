package kz.moodmap.discovery;

import java.util.LinkedHashMap;
import java.util.Map;

public final class Moods {
    private Moods() {}

    public static final Map<String, String> NAMES = new LinkedHashMap<>();
    static {
        NAMES.put("QUIET", "Тихо");
        NAMES.put("INSPIRED", "Вдохновение");
        NAMES.put("CONNECTED", "Вместе");
        NAMES.put("ADVENTUROUS", "Приключение");
    }

    public static String label(String code) { return NAMES.containsKey(code) ? kz.moodmap.shared.I18n.t("mood." + code) : code; }

    /** Коды настроений с названиями на языке запроса. */
    public static Map<String, String> localized() {
        Map<String, String> m = new LinkedHashMap<>();
        NAMES.keySet().forEach(k -> m.put(k, label(k)));
        return m;
    }
}
