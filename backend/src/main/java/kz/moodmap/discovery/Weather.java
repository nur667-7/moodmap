package kz.moodmap.discovery;

/** sunset — время заката сегодня в Алматы (HH:mm), может быть null. */
public record Weather(double tempC, boolean precipitation, String label, String sunset) {
    /** Дождь, снег, мороз ниже −10 °C или жара выше +35 °C: открытые места исключаем. */
    public boolean badForOutdoor() {
        return precipitation || tempC < -10 || tempC > 35;
    }
}
