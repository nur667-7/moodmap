package kz.moodmap.community;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

@Entity @Table(name = "reviews", uniqueConstraints = @UniqueConstraint(columnNames = {"userId", "slug"}),
        indexes = @Index(columnList = "slug"))
class Review {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable = false) Long userId;
    @Column(nullable = false, length = 80) String slug;
    int rating;
    @Column(nullable = false, length = 1000) String text;
    Instant createdAt = Instant.now();
    Instant updatedAt = Instant.now();
    boolean hidden;
    protected Review() {}
    Review(Long userId, String slug) { this.userId = userId; this.slug = slug; }
}

@Entity @Table(name = "place_reports", indexes = @Index(columnList = "status"))
class PlaceReport {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable = false, length = 80) String slug;
    Long reviewId;
    @Column(nullable = false, length = 20) String type;
    @Column(length = 1000) String comment;
    Long userId;
    @Column(nullable = false, length = 10) String status = "OPEN";
    Instant createdAt = Instant.now();
    protected PlaceReport() {}
}

interface ReviewRepo extends JpaRepository<Review, Long> {
    List<Review> findBySlugAndHiddenFalseOrderByUpdatedAtDesc(String slug);
    Optional<Review> findByUserIdAndSlug(Long userId, String slug);
    List<Review> findByUserId(Long userId);
    List<Review> findTop100ByOrderByUpdatedAtDesc();
    long countByHiddenFalse();
    void deleteByUserId(Long userId);
}

interface ReportRepo extends JpaRepository<PlaceReport, Long> {
    List<PlaceReport> findTop200ByOrderByCreatedAtDesc();
    long countByStatus(String status);
    List<PlaceReport> findByUserId(Long userId);
}
