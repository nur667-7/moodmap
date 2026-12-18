package kz.moodmap.discovery;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Min;
import java.util.List;
import java.util.Map;
import kz.moodmap.catalog.Place;
import kz.moodmap.catalog.PlaceCatalog;
import kz.moodmap.engagement.EngagementService;
import kz.moodmap.identity.CurrentUser;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api")
public class DiscoveryController {
    public record RecommendBody(
            String mood,
            @Min(0) int timeBudget,
            @Min(0) Integer budget,
            @DecimalMin("42.5") @DecimalMax("44.0") double lat,
            @DecimalMin("76.0") @DecimalMax("78.0") double lng,
            List<String> visited,
            @Min(0) Double accuracyM) {}

    private final PlaceCatalog catalog;
    private final RecommendationService recommendations;
    private final CurrentUser current;
    private final RouteClient routes;
    private final WeatherClient weather;
    private final IsochroneClient isochrones;
    private final EngagementService engagement;

    public DiscoveryController(PlaceCatalog catalog, RecommendationService recommendations,
                               CurrentUser current, EngagementService engagement, RouteClient routes,
                               WeatherClient weather, IsochroneClient isochrones) {
        this.isochrones = isochrones;
        this.weather = weather;
        this.routes = routes;
        this.current = current;
        this.engagement = engagement;
        this.catalog = catalog;
        this.recommendations = recommendations;
    }

    @GetMapping("/moods")
    Map<String, String> moods() { return Moods.localized(); }

    /** Погода и закат для главной; 204, если Open-Meteo недоступен. */
    @GetMapping("/weather")
    org.springframework.http.ResponseEntity<Weather> weather() {
        Weather w = weather.current();
        return w == null ? org.springframework.http.ResponseEntity.noContent().build() : org.springframework.http.ResponseEntity.ok(w);
    }

    @GetMapping("/districts")
    List<PlaceCatalog.District> districts() { return catalog.districts(); }

    @GetMapping("/places")
    List<Place> places() { return catalog.all(); }

    @GetMapping("/places/{slug}")
    Place place(@PathVariable String slug) {
        return catalog.bySlug(slug).orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
    }

    /** Пешеходный маршрут до места; 503, если роутер недоступен (фронт тогда покажет оценку по прямой). */
    @GetMapping("/places/{slug}/route")
    RouteClient.Route route(@PathVariable String slug,
                            @RequestParam @DecimalMin("42.5") @DecimalMax("44.0") double lat,
                            @RequestParam @DecimalMin("76.0") @DecimalMax("78.0") double lng) {
        Place p = place(slug);
        RouteClient.Route r = routes.walk(lat, lng, p.lat(), p.lng());
        if (r == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        return r;
    }

    /** Зона, достижимая пешком за N минут (5–30); 503, если сервис недоступен. */
    @GetMapping("/isochrone")
    List<double[]> isochrone(@RequestParam @DecimalMin("42.5") @DecimalMax("44.0") double lat,
                             @RequestParam @DecimalMin("76.0") @DecimalMax("78.0") double lng,
                             @RequestParam(defaultValue = "15") @Min(5) @jakarta.validation.constraints.Max(30) int minutes) {
        List<double[]> r = isochrones.walk(lat, lng, minutes);
        if (r == null) throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE);
        return r;
    }

    @PostMapping("/recommendations")
    RecommendationService.Result recommend(@Valid @RequestBody RecommendBody b) {
        if (b.mood() != null && !Moods.NAMES.containsKey(b.mood()))
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "unknown mood");
        // для вошедшего посещённые берём из БД, из тела запроса не доверяем
        List<String> visited = current.find().map(u -> engagement.visitedSlugs(u.id)).orElse(b.visited());
        return recommendations.recommend(new RecommendationService.Request(
                b.mood(), b.timeBudget(), b.budget(), b.lat(), b.lng(), visited));
    }
}
