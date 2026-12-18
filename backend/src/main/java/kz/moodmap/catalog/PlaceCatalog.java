package kz.moodmap.catalog;

import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.stereotype.Service;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.json.JsonMapper;

/** Каталог целиком в памяти: ручной отбор (places.json) + импорт OSM (places-osm.json, если есть). */
@Service
public class PlaceCatalog {
    public record District(String id, String name, double lat, double lng) {}

    public record Seed(List<District> districts, List<Place> places) {}

    public record Enrich(String osmUrl, String photoUrl, String photoCredit) {}

    public record DgisRow(String firmId, String name, String address, Double rating, Integer reviewCount,
                          Map<String, List<List<String>>> schedule, String scheduleComment, String phone, String website) {}

    public record DgisSeed(String attribution, String generatedAt, Map<String, DgisRow> places) {}

    public record Media(String photoUrl, String photoCredit, String photoSource, String logoUrl) {}

    public record MediaSeed(String generatedAt, Map<String, Media> places) {}

    public record OsmSeed(String attribution, String generatedAt, Map<String, Enrich> enrich, List<Place> places) {}

    private final List<District> districts;
    private final List<Place> places;

    public PlaceCatalog() throws Exception {
        JsonMapper json = JsonMapper.builder().disable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES).build();
        Seed seed;
        try (InputStream in = getClass().getResourceAsStream("/places.json")) {
            seed = json.readValue(in, new TypeReference<Seed>() {});
        }
        OsmSeed osm = null;
        try (InputStream in = getClass().getResourceAsStream("/places-osm.json")) {
            if (in != null) osm = json.readValue(in, new TypeReference<OsmSeed>() {});
        }
        List<Place> all = new ArrayList<>();
        for (Place p : seed.places()) {
            Enrich e = osm == null || osm.enrich() == null ? null : osm.enrich().get(p.slug());
            all.add(e == null ? p.enriched(null, null, null) : p.enriched(e.osmUrl(), e.photoUrl(), e.photoCredit()));
        }
        if (osm != null) all.addAll(osm.places());
        DgisSeed dg = null;
        try (InputStream in = getClass().getResourceAsStream("/places-2gis.json")) {
            if (in != null) dg = json.readValue(in, new TypeReference<DgisSeed>() {});
        }
        if (dg != null) {
            for (int i = 0; i < all.size(); i++) {
                DgisRow r = dg.places().get(all.get(i).slug());
                if (r != null) all.set(i, all.get(i).withDgis(
                        new Place.Dgis(r.firmId(), r.rating(), r.reviewCount(), r.schedule(), r.scheduleComment()),
                        r.address(), r.phone(), r.website()));
            }
        }
        try (InputStream in = getClass().getResourceAsStream("/places-media.json")) {
            if (in != null) {
                MediaSeed ms = json.readValue(in, new TypeReference<MediaSeed>() {});
                for (int i = 0; i < all.size(); i++) {
                    Media m = ms.places().get(all.get(i).slug());
                    if (m != null) all.set(i, all.get(i).withMedia(m.photoUrl(), m.photoCredit(), m.photoSource(), m.logoUrl()));
                }
            }
        }
        this.districts = seed.districts();
        this.places = List.copyOf(all);
    }

    public List<Place> all() { return places; }

    public List<District> districts() { return districts; }

    public Optional<Place> bySlug(String slug) {
        return places.stream().filter(p -> p.slug().equals(slug)).findFirst();
    }
}
