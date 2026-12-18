package kz.moodmap.engagement;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.*;
import kz.moodmap.catalog.Place;
import kz.moodmap.catalog.PlaceCatalog;
import kz.moodmap.discovery.Moods;
import kz.moodmap.identity.AppUser;
import kz.moodmap.identity.UserRepo;
import kz.moodmap.shared.ApiException;
import kz.moodmap.shared.Geo;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional
public class EngagementService {
    public record Xp(String type, int amount) {}
    public record QuestDto(String code, String title, int progress, int target, int xp, boolean completed) {}
    public record Named(String code, String title) {}
    public record StreakDto(int current, int longest, boolean extended) {}
    public record VisitResult(Long visitId, List<Xp> xp, long totalXp, int level, boolean levelUp,
                              StreakDto streak, List<QuestDto> completedQuests, List<Named> newAchievements) {}
    public record Visited(String slug, Instant at) {}
    public record Achievement(String code, String title, Instant earnedAt) {}
    public record StreakView(int current, int longest) {}
    public record Progress(long xp, int level, long xpForCurrent, long xpForNext, StreakView streak,
                           List<Visited> visited, List<Achievement> achievements) {}

    static final Map<String, String> ACHIEVEMENTS = Map.of(
            "FIRST_STEP", "Первый визит", "ALL_MOODS", "Все четыре настроения", "FIVE_DISTRICTS", "Пять районов",
            "EARLY_BIRD", "Утренний визит", "NIGHT_OWL", "Поздний визит");

    private final PlaceCatalog catalog;
    private final Clock clock;
    private final UserRepo users;
    private final SavedRepo saved;
    private final VisitRepo visits;
    private final VoteRepo votes;
    private final XpRepo xpRepo;
    private final StreakRepo streaks;
    private final QuestRepo quests;
    private final AchievementRepo achievements;

    EngagementService(PlaceCatalog catalog, Clock clock, UserRepo users, SavedRepo saved, VisitRepo visits, VoteRepo votes,
                      XpRepo xpRepo, StreakRepo streaks, QuestRepo quests, AchievementRepo achievements) {
        this.catalog = catalog; this.clock = clock; this.users = users; this.saved = saved; this.visits = visits;
        this.votes = votes; this.xpRepo = xpRepo; this.streaks = streaks; this.quests = quests; this.achievements = achievements;
    }

    private ZoneId zone() { return clock.getZone(); }

    private Place place(String slug) {
        return catalog.bySlug(slug).orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "PLACE_NOT_FOUND"));
    }

    // ---------- сохранённые ----------
    public List<String> saved(Long userId) {
        return saved.findByUserIdOrderByCreatedAtDesc(userId).stream().map(s -> s.slug).toList();
    }

    public void save(Long userId, String slug) {
        place(slug);
        if (saved.findByUserIdAndSlug(userId, slug).isEmpty()) saved.save(new SavedPlace(userId, slug));
    }

    public void unsave(Long userId, String slug) {
        saved.findByUserIdAndSlug(userId, slug).ifPresent(saved::delete);
    }

    public List<String> visitedSlugs(Long userId) {
        return visits.findByUserId(userId).stream().map(v -> v.slug).distinct().toList();
    }

    // ---------- визит ----------
    public VisitResult checkIn(AppUser user, String slug, double lat, double lng, double accuracyM) {
        Place p = place(slug);
        Instant now = clock.instant();
        LocalDate today = LocalDate.now(clock);
        double dist = Geo.haversineM(lat, lng, p.lat(), p.lng());

        Instant lastHere = visits.findFirstByUserIdAndSlugOrderByCreatedAtDesc(user.id, slug).map(v -> v.createdAt).orElse(null);
        int todayCount = (int) visits.countByUserIdAndCreatedAtAfter(user.id, today.atStartOfDay(zone()).toInstant());
        var lastVisit = visits.findFirstByUserIdOrderByCreatedAtDesc(user.id);
        CheckInValidator.Last last = null;
        double distFromLastKm = 0;
        if (lastVisit.isPresent()) {
            Place lp = place(lastVisit.get().slug);
            last = new CheckInValidator.Last(lastVisit.get().createdAt, lp.lat(), lp.lng());
            distFromLastKm = Geo.haversineM(lp.lat(), lp.lng(), p.lat(), p.lng()) / 1000;
        }
        CheckInValidator.validate(accuracyM, dist, lastHere, todayCount, last, lat, lng, distFromLastKm, now);

        boolean firstEver = !visits.existsByUserIdAndSlug(user.id, slug);
        Visit v = visits.saveAndFlush(new Visit(user.id, slug, now, Math.round(dist), Math.round(accuracyM)));

        long before = user.xp;
        List<Xp> gained = new ArrayList<>();
        award(user, "VISIT", 50, String.valueOf(v.id), gained);
        if (firstEver) award(user, "FIRST_PLACE", 25, slug, gained);
        for (var e : p.moods().entrySet())
            if (e.getValue() >= 1) award(user, "FIRST_MOOD", 15, e.getKey(), gained);

        // серия
        StreakRow sr = streaks.findById(user.id).orElseGet(() -> new StreakRow(user.id));
        var old = new StreakCalculator.State(sr.current, sr.longest, sr.lastWeek);
        var nw = StreakCalculator.onActivity(old, today);
        boolean extended = !Objects.equals(nw.lastWeek(), old.lastWeek());
        sr.current = nw.current(); sr.longest = nw.longest(); sr.lastWeek = nw.lastWeek();
        streaks.save(sr);

        // квесты
        List<QuestDto> done = new ArrayList<>();
        for (UserQuest q : ensureQuests(user.id, today)) {
            if (q.completedAt != null) continue;
            if (matches(q, p, firstEver)) bump(user, q, done, gained);
        }

        List<Named> newAch = achievements(user, p, now, firstEver);
        users.save(user);

        return new VisitResult(v.id, gained, user.xp, Levels.of(user.xp), Levels.of(user.xp) > Levels.of(before),
                new StreakDto(sr.current, sr.longest, extended), done, newAch);
    }

    private boolean matches(UserQuest q, Place p, boolean firstEver) {
        return switch (Quests.valueOf(q.code)) {
            case MOOD2 -> p.moods().getOrDefault(q.param, 0.0) > 0;
            case NEW_PLACE -> firstEver;
            case DISTRICT -> p.district().equals(q.param);
            case FREE -> p.avgCheckKzt() == 0;
            case VOTES3 -> false;
        };
    }

    private void bump(AppUser user, UserQuest q, List<QuestDto> done, List<Xp> gained) {
        q.progress++;
        if (q.progress >= q.target) {
            q.completedAt = clock.instant();
            award(user, "QUEST", q.xp, String.valueOf(q.id), gained);
            done.add(dto(q));
        }
        quests.save(q);
    }

    private void award(AppUser user, String type, int amount, String ref, List<Xp> out) {
        if (xpRepo.existsByUserIdAndTypeAndRef(user.id, type, ref)) return;
        xpRepo.save(new XpEvent(user.id, type, amount, ref));
        user.xp += amount;
        out.add(new Xp(type, amount));
    }

    private List<Named> achievements(AppUser user, Place p, Instant now, boolean firstEver) {
        List<Named> out = new ArrayList<>();
        Set<String> have = new HashSet<>();
        achievements.findByUserId(user.id).forEach(a -> have.add(a.code));
        LocalTime t = LocalTime.ofInstant(now, zone());
        Set<String> districts = new HashSet<>();
        visits.findByUserId(user.id).forEach(v -> catalog.bySlug(v.slug).ifPresent(pl -> districts.add(pl.district())));
        Map<String, Boolean> conds = new LinkedHashMap<>();
        conds.put("FIRST_STEP", true);
        conds.put("ALL_MOODS", xpRepo.countByUserIdAndType(user.id, "FIRST_MOOD") >= Moods.NAMES.size());
        conds.put("FIVE_DISTRICTS", districts.size() >= 5);
        conds.put("EARLY_BIRD", t.isBefore(LocalTime.of(9, 0)));
        conds.put("NIGHT_OWL", !t.isBefore(LocalTime.of(22, 0)));
        conds.forEach((code, ok) -> {
            if (ok && !have.contains(code) && !achievements.existsByUserIdAndCode(user.id, code)) {
                achievements.save(new UserAchievement(user.id, code));
                out.add(new Named(code, kz.moodmap.shared.I18n.t("ach." + code)));
            }
        });
        return out;
    }

    // ---------- голоса ----------
    public List<Xp> vote(AppUser user, Long visitId, List<String> moods) {
        Visit v = visits.findById(visitId).filter(x -> x.userId.equals(user.id))
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "VISIT_NOT_FOUND"));
        if (moods == null || moods.isEmpty() || !Moods.NAMES.keySet().containsAll(moods))
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION");
        if (votes.existsByVisitId(v.id)) throw new ApiException(HttpStatus.CONFLICT, "ALREADY_VOTED");
        new LinkedHashSet<>(moods).forEach(m -> votes.save(new MoodVote(v.id, m)));
        List<Xp> gained = new ArrayList<>();
        award(user, "VOTE", 5, String.valueOf(v.id), gained);
        List<QuestDto> done = new ArrayList<>();
        for (UserQuest q : ensureQuests(user.id, LocalDate.now(clock)))
            if (q.completedAt == null && q.code.equals("VOTES3")) bump(user, q, done, gained);
        users.save(user);
        return gained;
    }

    // ---------- прогресс и квесты ----------
    public Progress progress(AppUser user) {
        LocalDate today = LocalDate.now(clock);
        StreakRow sr = streaks.findById(user.id).orElseGet(() -> new StreakRow(user.id));
        int cur = StreakCalculator.currentAt(new StreakCalculator.State(sr.current, sr.longest, sr.lastWeek), today);
        int lvl = Levels.of(user.xp);
        return new Progress(user.xp, lvl, Levels.xpFor(lvl), Levels.xpFor(lvl + 1), new StreakView(cur, sr.longest),
                visits.findByUserIdOrderByCreatedAtDesc(user.id).stream().map(v -> new Visited(v.slug, v.createdAt)).toList(),
                achievements.findByUserId(user.id).stream()
                        .map(a -> new Achievement(a.code, kz.moodmap.shared.I18n.t("ach." + a.code), a.earnedAt)).toList());
    }

    public List<QuestDto> quests(Long userId) {
        return ensureQuests(userId, LocalDate.now(clock)).stream().map(this::dto).toList();
    }

    private QuestDto dto(UserQuest q) {
        Quests t = Quests.valueOf(q.code);
        String title = t.takesParam() ? kz.moodmap.shared.I18n.t("quest." + t.name(), label(t, q.param)) : kz.moodmap.shared.I18n.t("quest." + t.name());
        return new QuestDto(q.code, title, Math.min(q.progress, q.target), q.target, q.xp, q.completedAt != null);
    }

    private String label(Quests t, String param) {
        if (t == Quests.MOOD2) return Moods.label(param);
        return catalog.districts().stream().filter(d -> d.id().equals(param)).map(PlaceCatalog.District::name).findFirst().orElse(param);
    }

    /** 3 квеста недели выдаются лениво при первом обращении. Выбор детерминирован (userId + неделя). */
    private List<UserQuest> ensureQuests(Long userId, LocalDate today) {
        LocalDate week = StreakCalculator.weekStart(today);
        List<UserQuest> existing = quests.findByUserIdAndWeekStart(userId, week);
        if (!existing.isEmpty()) return existing;
        Random rnd = new Random(userId * 31 + week.toEpochDay());
        List<Quests> pool = new ArrayList<>(Quests.ALL);
        Collections.shuffle(pool, rnd);
        List<String> moodCodes = new ArrayList<>(Moods.NAMES.keySet());
        List<UserQuest> created = new ArrayList<>();
        for (Quests t : pool.subList(0, 3)) {
            UserQuest q = new UserQuest();
            q.userId = userId; q.weekStart = week; q.code = t.name(); q.target = t.target; q.xp = t.xp;
            if (t == Quests.MOOD2) q.param = moodCodes.get(rnd.nextInt(moodCodes.size()));
            if (t == Quests.DISTRICT) q.param = catalog.districts().get(rnd.nextInt(catalog.districts().size())).id();
            created.add(quests.save(q));
        }
        return created;
    }

    /** Текущая серия, если на этой неделе визитов ещё не было (иначе 0). */
    @Transactional(readOnly = true)
    public int streakAtRisk(Long userId) {
        StreakRow sr = streaks.findById(userId).orElse(null);
        if (sr == null || sr.lastWeek == null) return 0;
        LocalDate week = StreakCalculator.weekStart(LocalDate.now(clock));
        return week.minusWeeks(1).equals(sr.lastWeek) ? sr.current : 0;
    }

    // ---------- выгрузка своих данных (право субъекта на доступ к своим данным) ----------
    public Map<String, Object> export(AppUser user) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("account", Map.of("id", user.id, "name", user.name, "email", user.email, "createdAt", user.createdAt,
                "consentAt", String.valueOf(user.consentAt), "consentVersion", String.valueOf(user.consentVersion), "xp", user.xp));
        out.put("saved", saved(user.id));
        out.put("visits", visits.findByUserIdOrderByCreatedAtDesc(user.id).stream()
                .map(v -> Map.of("place", v.slug, "at", v.createdAt, "distanceM", v.distanceM, "accuracyM", v.accuracyM)).toList());
        out.put("progress", progress(user));
        out.put("quests", quests(user.id));
        out.put("note", "Координаты визитов не хранятся: только расстояние до места и точность GPS.");
        return out;
    }

    // ---------- удаление аккаунта ----------
    public void purge(AppUser user) {
        List<Long> visitIds = visits.findByUserId(user.id).stream().map(v -> v.id).toList();
        if (!visitIds.isEmpty()) votes.deleteByVisitIdIn(visitIds);
        visits.deleteByUserId(user.id); saved.deleteByUserId(user.id); xpRepo.deleteByUserId(user.id);
        quests.deleteByUserId(user.id); achievements.deleteByUserId(user.id); streaks.deleteById(user.id);
        users.deleteById(user.id);
    }
}
