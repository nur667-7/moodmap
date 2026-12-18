package kz.moodmap.engagement;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import kz.moodmap.shared.ApiException;
import org.springframework.http.HttpStatus;

/** Правила подтверждения визита (docs/01-product.md §5). Чистая функция. */
public final class CheckInValidator {
    private CheckInValidator() {}

    public static final double MAX_ACCURACY_M = 100, RADIUS_M = 150, MAX_SPEED_KMH = 120;
    public static final int DAILY_LIMIT = 6;

    public record Last(Instant at, double lat, double lng) {}

    public static void validate(double accuracyM, double distanceM, Instant lastAtThisPlace, int todayCount,
                                Last last, double lat, double lng, double distFromLastKm, Instant now) {
        if (accuracyM > MAX_ACCURACY_M) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "LOW_ACCURACY", Map.of("accuracyM", accuracyM));
        if (distanceM > RADIUS_M) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "TOO_FAR", Map.of("distanceM", Math.round(distanceM)));
        if (lastAtThisPlace != null && Duration.between(lastAtThisPlace, now).toHours() < 24)
            throw new ApiException(HttpStatus.CONFLICT, "ALREADY_CHECKED_IN");
        if (todayCount >= DAILY_LIMIT) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS, "DAILY_LIMIT");
        if (last != null) {
            double hours = Math.max(Duration.between(last.at(), now).toSeconds() / 3600.0, 1.0 / 3600);
            if (distFromLastKm / hours > MAX_SPEED_KMH) throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "IMPOSSIBLE_SPEED");
        }
    }
}
