package kz.moodmap.identity;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "users", uniqueConstraints = @UniqueConstraint(columnNames = "email"))
public class AppUser {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) public Long id;
    @Column(nullable = false) public String name;
    @Column(nullable = false) public String email;
    @Column(nullable = false) public String passwordHash;
    public long xp;
    public Instant createdAt = Instant.now();
    /** Когда и на какую редакцию политики дано согласие на обработку персональных данных (Закон РК № 94-V). */
    public Instant consentAt;
    public String consentVersion;
    protected AppUser() {}
    public AppUser(String name, String email, String hash) { this.name = name; this.email = email; this.passwordHash = hash; }
}
