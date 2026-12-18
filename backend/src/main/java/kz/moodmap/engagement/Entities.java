package kz.moodmap.engagement;

import jakarta.persistence.*;
import java.time.Instant;
import java.time.LocalDate;

@Entity @Table(name = "saved_places", uniqueConstraints = @UniqueConstraint(columnNames = {"userId", "slug"}))
class SavedPlace {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    Long userId; String slug;
    Instant createdAt = Instant.now();
    protected SavedPlace() {}
    SavedPlace(Long userId, String slug) { this.userId = userId; this.slug = slug; }
}

@Entity @Table(name = "visits", indexes = @Index(columnList = "userId,createdAt"))
class Visit {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    Long userId; String slug;
    Instant createdAt;
    double distanceM, accuracyM; // сырые координаты пользователя не храним
    protected Visit() {}
    Visit(Long userId, String slug, Instant at, double distanceM, double accuracyM) {
        this.userId = userId; this.slug = slug; this.createdAt = at; this.distanceM = distanceM; this.accuracyM = accuracyM;
    }
}

@Entity @Table(name = "mood_votes", uniqueConstraints = @UniqueConstraint(columnNames = {"visitId", "mood"}))
class MoodVote {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    Long visitId; String mood;
    protected MoodVote() {}
    MoodVote(Long visitId, String mood) { this.visitId = visitId; this.mood = mood; }
}

@Entity @Table(name = "xp_events", uniqueConstraints = @UniqueConstraint(columnNames = {"userId", "type", "ref"}))
class XpEvent {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    Long userId; String type; int amount; String ref;
    Instant createdAt = Instant.now();
    protected XpEvent() {}
    XpEvent(Long userId, String type, int amount, String ref) { this.userId = userId; this.type = type; this.amount = amount; this.ref = ref; }
}

@Entity @Table(name = "streaks")
class StreakRow {
    @Id Long userId;
    int current, longest;
    LocalDate lastWeek;
    protected StreakRow() {}
    StreakRow(Long userId) { this.userId = userId; }
}

@Entity @Table(name = "user_quests", uniqueConstraints = @UniqueConstraint(columnNames = {"userId", "weekStart", "code"}))
class UserQuest {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    Long userId; LocalDate weekStart; String code; String param;
    int target, progress, xp;
    Instant completedAt;
    protected UserQuest() {}
}

@Entity @Table(name = "user_achievements", uniqueConstraints = @UniqueConstraint(columnNames = {"userId", "code"}))
class UserAchievement {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    Long userId; String code;
    Instant earnedAt = Instant.now();
    protected UserAchievement() {}
    UserAchievement(Long userId, String code) { this.userId = userId; this.code = code; }
}
