package kz.moodmap.notify;

import jakarta.persistence.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.security.KeyPairGenerator;
import java.security.Security;
import org.bouncycastle.jce.interfaces.ECPrivateKey;
import org.bouncycastle.jce.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import kz.moodmap.engagement.EngagementService;
import kz.moodmap.identity.AppUser;
import kz.moodmap.identity.CurrentUser;
import kz.moodmap.shared.ApiException;
import nl.martijndwars.webpush.Notification;
import nl.martijndwars.webpush.PushService;
import nl.martijndwars.webpush.Utils;
import org.bouncycastle.jce.provider.BouncyCastleProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import tools.jackson.databind.json.JsonMapper;

@Entity @Table(name = "push_subscriptions", uniqueConstraints = @UniqueConstraint(columnNames = "endpoint"))
class PushSubscription {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable = false) Long userId;
    @Column(nullable = false, length = 600) String endpoint;
    @Column(nullable = false, length = 200) String p256dh;
    @Column(nullable = false, length = 100) String auth;
    Instant createdAt = Instant.now();
}

@Entity @Table(name = "notification_log", indexes = @Index(columnList = "userId,sentAt"))
class NotificationLog {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable = false) Long userId;
    @Column(nullable = false, length = 30) String type;
    @Column(nullable = false) Instant sentAt;
    protected NotificationLog() {}
    NotificationLog(Long userId, String type, Instant at) { this.userId = userId; this.type = type; this.sentAt = at; }
}

interface PushRepo extends JpaRepository<PushSubscription, Long> {
    Optional<PushSubscription> findByEndpoint(String endpoint);
    List<PushSubscription> findByUserId(Long userId);
    void deleteByUserId(Long userId);
    @org.springframework.data.jpa.repository.Query("select distinct s.userId from PushSubscription s")
    List<Long> subscribedUsers();
}

interface NotificationLogRepo extends JpaRepository<NotificationLog, Long> {
    long countByUserIdAndSentAtAfter(Long userId, Instant after);
    void deleteByUserId(Long userId);
}

/**
 * Web Push (VAPID). Ключи берутся из VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY; без них генерируется временная пара
 * (подписки перестанут работать после перезапуска — только для разработки).
 * Правила: не больше 2 уведомлений в неделю на пользователя, отправка только днём по Алматы.
 */
@Service
public class Push {
    private static final Logger log = LoggerFactory.getLogger(Push.class);
    static final int WEEKLY_LIMIT = 2;

    private final PushRepo subs;
    private final NotificationLogRepo logRepo;
    private final EngagementService engagement;
    private final Clock clock;
    private final String publicKey;
    private final PushService service;
    private final JsonMapper json = JsonMapper.builder().build();

    Push(PushRepo subs, NotificationLogRepo logRepo, EngagementService engagement, Clock clock,
         @Value("${VAPID_PUBLIC_KEY:}") String pub, @Value("${VAPID_PRIVATE_KEY:}") String priv,
         @Value("${VAPID_SUBJECT:mailto:admin@moodmap.local}") String subject) throws Exception {
        if (Security.getProvider(BouncyCastleProvider.PROVIDER_NAME) == null) Security.addProvider(new BouncyCastleProvider());
        this.subs = subs; this.logRepo = logRepo; this.engagement = engagement; this.clock = clock;
        if (pub.isBlank() || priv.isBlank()) {
            KeyPairGenerator g = KeyPairGenerator.getInstance("ECDH", BouncyCastleProvider.PROVIDER_NAME);
            g.initialize(new ECGenParameterSpec("prime256v1"));
            var kp = g.generateKeyPair();
            Base64.Encoder b64 = Base64.getUrlEncoder().withoutPadding();
            pub = b64.encodeToString(Utils.encode((ECPublicKey) kp.getPublic()));
            priv = b64.encodeToString(Utils.encode((ECPrivateKey) kp.getPrivate()));
            log.warn("VAPID-ключи не заданы, сгенерирована временная пара. Для продакшена задайте VAPID_PUBLIC_KEY={} и VAPID_PRIVATE_KEY", pub);
        }
        this.publicKey = pub;
        this.service = new PushService(pub, priv, subject);
    }

    public String publicKey() { return publicKey; }

    @Transactional
    public void subscribe(Long userId, String endpoint, String p256dh, String auth) {
        if (!endpoint.startsWith("https://")) throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION");
        PushSubscription s = subs.findByEndpoint(endpoint).orElseGet(PushSubscription::new);
        s.userId = userId; s.endpoint = endpoint; s.p256dh = p256dh; s.auth = auth;
        subs.save(s);
    }

    @Transactional
    public void unsubscribe(Long userId, String endpoint) {
        subs.findByEndpoint(endpoint).filter(s -> s.userId.equals(userId)).ifPresent(subs::delete);
    }

    public boolean subscribed(Long userId) { return !subs.findByUserId(userId).isEmpty(); }

    /** Отправить пользователю на все его устройства. Учитывает недельный лимит (кроме теста). */
    @Transactional
    public int send(Long userId, String type, String title, String body, String url, boolean ignoreLimit) {
        Instant now = clock.instant();
        if (!ignoreLimit && logRepo.countByUserIdAndSentAtAfter(userId, now.minus(Duration.ofDays(7))) >= WEEKLY_LIMIT) return 0;
        int ok = 0;
        for (PushSubscription s : subs.findByUserId(userId)) {
            try {
                String payload = json.writeValueAsString(Map.of("title", title, "body", body, "url", url));
                var res = service.send(new Notification(s.endpoint, s.p256dh, s.auth, payload));
                int code = res.getStatusLine().getStatusCode();
                if (code == 404 || code == 410) subs.delete(s); // подписка отозвана браузером
                else if (code < 300) ok++;
                else log.warn("Push {}: HTTP {}", type, code);
            } catch (Exception e) {
                log.warn("Push {} не отправлен: {}", type, e.toString());
            }
        }
        if (ok > 0) logRepo.save(new NotificationLog(userId, type, now));
        return ok;
    }

    @Transactional
    public void purge(Long userId) { subs.deleteByUserId(userId); logRepo.deleteByUserId(userId); }

    /** Понедельник 09:00: новые задания недели. */
    @Scheduled(cron = "0 0 9 * * MON", zone = "Asia/Almaty")
    void weeklyQuests() {
        for (Long uid : subs.subscribedUsers())
            send(uid, "QUESTS", "Новые задания недели", "Три задания на эту неделю уже доступны в профиле.", "/me", false);
    }

    /** Воскресенье 17:00: серия прервётся, если на этой неделе не было визитов. */
    @Scheduled(cron = "0 0 17 * * SUN", zone = "Asia/Almaty")
    void streakReminder() {
        for (Long uid : subs.subscribedUsers()) {
            int atRisk = engagement.streakAtRisk(uid);
            if (atRisk > 0)
                send(uid, "STREAK", "Серия " + atRisk + " нед. под угрозой",
                        "Чтобы сохранить серию, отметьте визит до конца воскресенья.", "/plan", false);
        }
    }
}

@RestController
@RequestMapping("/api")
class PushController {
    record Keys(@NotBlank @Size(max = 200) String p256dh, @NotBlank @Size(max = 100) String auth) {}
    record Sub(@NotBlank @Size(max = 600) String endpoint, @Valid Keys keys) {}

    private final Push push;
    private final CurrentUser current;

    PushController(Push push, CurrentUser current) { this.push = push; this.current = current; }

    @GetMapping("/push/key")
    Map<String, String> key() { return Map.of("publicKey", push.publicKey()); }

    @GetMapping("/me/push")
    Map<String, Boolean> status() { return Map.of("subscribed", push.subscribed(current.get().id)); }

    @PutMapping("/me/push") @ResponseStatus(HttpStatus.NO_CONTENT)
    void subscribe(@Valid @RequestBody Sub s) {
        if (s.keys() == null) throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION");
        push.subscribe(current.get().id, s.endpoint(), s.keys().p256dh(), s.keys().auth());
    }

    @DeleteMapping("/me/push") @ResponseStatus(HttpStatus.NO_CONTENT)
    void unsubscribe(@RequestParam String endpoint) { push.unsubscribe(current.get().id, endpoint); }

    @PostMapping("/me/push/test")
    Map<String, Integer> test() {
        AppUser u = current.get();
        return Map.of("delivered", push.send(u.id, "TEST", "MoodMap", "Уведомления включены.", "/", true));
    }
}
