package kz.moodmap.catalog;

import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import java.util.Map;

/**
 * Место каталога. source: "curated" (ручной отбор) или "osm" (импорт OpenStreetMap, tools/import_osm.py).
 * priceEstimated = true: средний чек оценён по категории, а не взят из источника.
 */
public record Place(
        String slug, String name, String description, String address, String district,
        double lat, double lng, String category, int avgCheckKzt, int noiseLevel,
        int typicalDurationMin, boolean outdoor, List<String> bestTimes,
        Map<String, Double> moods, String opens, String closes, String dgisQuery,
        String source, String osmUrl, String website, String phone, Boolean priceEstimated,
        String photoUrl, String photoCredit, Dgis dgis, String photoSource, String logoUrl) {

    /** Данные 2GIS (tools/import_2gis.py): карточка организации, рейтинг, расписание по дням. */
    public record Dgis(String firmId, Double rating, Integer reviewCount,
                       Map<String, List<List<String>>> schedule, String scheduleComment) {}

    public boolean hoursKnown() {
        return opens != null && closes != null;
    }

    Place enriched(String osmUrl, String photoUrl, String photoCredit) {
        return new Place(slug, name, description, address, district, lat, lng, category, avgCheckKzt, noiseLevel,
                typicalDurationMin, outdoor, bestTimes, moods, opens, closes, dgisQuery,
                "curated", osmUrl, website, phone, priceEstimated, photoUrl != null ? photoUrl : this.photoUrl,
                photoCredit != null ? photoCredit : this.photoCredit, dgis, photoSource, logoUrl);
    }

    /** Подмешать 2GIS: пустые адрес, телефон и сайт берём оттуда; свои данные не перетираем. */
    Place withDgis(Dgis d, String dAddress, String dPhone, String dWebsite) {
        return new Place(slug, name, description, address == null || address.isBlank() ? dAddress : address, district, lat, lng,
                category, avgCheckKzt, noiseLevel, typicalDurationMin, outdoor, bestTimes, moods, opens, closes, dgisQuery,
                source == null ? "curated" : source, osmUrl, website != null ? website : dWebsite, phone != null ? phone : dPhone,
                priceEstimated, photoUrl, photoCredit, d, photoSource, logoUrl);
    }

    /** Фото (если своего нет) и логотип из tools/import_media.py. */
    Place withMedia(String mPhoto, String mCredit, String mSource, String mLogo) {
        boolean usePhoto = photoUrl == null && mPhoto != null;
        return new Place(slug, name, description, address, district, lat, lng, category, avgCheckKzt, noiseLevel,
                typicalDurationMin, outdoor, bestTimes, moods, opens, closes, dgisQuery, source, osmUrl, website, phone,
                priceEstimated, usePhoto ? mPhoto : photoUrl, usePhoto ? mCredit : photoCredit, dgis,
                usePhoto ? mSource : photoSource, mLogo != null ? mLogo : logoUrl);
    }

    /** Минут до закрытия: расписание 2GIS по дням, иначе ежедневные opens/closes; null = часы неизвестны; 0 = закрыто. */
    public Integer minutesOpenAt(LocalDateTime at) {
        if (dgis != null && dgis.schedule() != null) return OpeningHours.minutesLeft(dgis.schedule(), at);
        return minutesOpenFrom(at.toLocalTime());
    }

    /** Минут до закрытия от момента t; null если часы неизвестны; 0 если закрыто. Учитывает работу после полуночи. */
    public Integer minutesOpenFrom(LocalTime t) {
        if (!hoursKnown()) return null;
        LocalTime o = LocalTime.parse(opens), c = LocalTime.parse(closes);
        int now = t.getHour() * 60 + t.getMinute();
        int om = o.getHour() * 60 + o.getMinute(), cm = c.getHour() * 60 + c.getMinute();
        if (cm == om) return 24 * 60; // круглосуточно
        if (cm > om) return (now >= om && now < cm) ? cm - now : 0;
        // после полуночи
        if (now >= om) return 24 * 60 - now + cm;
        if (now < cm) return cm - now;
        return 0;
    }
}
