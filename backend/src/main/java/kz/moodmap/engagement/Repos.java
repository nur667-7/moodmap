package kz.moodmap.engagement;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

interface SavedRepo extends JpaRepository<SavedPlace, Long> {
    List<SavedPlace> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<SavedPlace> findByUserIdAndSlug(Long userId, String slug);
    void deleteByUserId(Long userId);
}

interface VisitRepo extends JpaRepository<Visit, Long> {
    List<Visit> findByUserIdOrderByCreatedAtDesc(Long userId);
    Optional<Visit> findFirstByUserIdAndSlugOrderByCreatedAtDesc(Long userId, String slug);
    Optional<Visit> findFirstByUserIdOrderByCreatedAtDesc(Long userId);
    long countByUserIdAndCreatedAtAfter(Long userId, Instant after);
    boolean existsByUserIdAndSlug(Long userId, String slug);
    List<Visit> findByUserId(Long userId);
    void deleteByUserId(Long userId);
}

interface VoteRepo extends JpaRepository<MoodVote, Long> {
    boolean existsByVisitId(Long visitId);
    long countByVisitIdIn(List<Long> visitIds);
    void deleteByVisitIdIn(List<Long> visitIds);
}

interface XpRepo extends JpaRepository<XpEvent, Long> {
    boolean existsByUserIdAndTypeAndRef(Long userId, String type, String ref);
    long countByUserIdAndType(Long userId, String type);
    void deleteByUserId(Long userId);
}

interface StreakRepo extends JpaRepository<StreakRow, Long> {}

interface QuestRepo extends JpaRepository<UserQuest, Long> {
    List<UserQuest> findByUserIdAndWeekStart(Long userId, LocalDate weekStart);
    void deleteByUserId(Long userId);
}

interface AchievementRepo extends JpaRepository<UserAchievement, Long> {
    List<UserAchievement> findByUserId(Long userId);
    boolean existsByUserIdAndCode(Long userId, String code);
    void deleteByUserId(Long userId);
}
