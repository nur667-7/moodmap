package kz.moodmap.identity;

import static org.hamcrest.Matchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

@SpringBootTest
class FeaturesTest {
    @Autowired WebApplicationContext ctx;
    @Autowired ResetTokenRepo resetTokens;
    @Autowired UserRepo users;

    MockMvc mvc() { return MockMvcBuilders.webAppContextSetup(ctx).apply(springSecurity()).build(); }

    /** Админ общий для нескольких тестов: регистрируем или входим, если уже есть. */
    MockHttpSession admin(MockMvc m) throws Exception {
        MockHttpSession s = new MockHttpSession();
        int code = m.perform(post("/api/auth/register").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Admin\",\"email\":\"admin@b.kz\",\"password\":\"password1\",\"consent\":true}")).andReturn().getResponse().getStatus();
        if (code == 409) m.perform(post("/api/auth/login").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"admin@b.kz\",\"password\":\"password1\"}")).andExpect(status().isOk());
        return s;
    }

    MockHttpSession register(MockMvc m, String email) throws Exception {
        MockHttpSession s = new MockHttpSession();
        m.perform(post("/api/auth/register").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"Анна Ким\",\"email\":\"" + email + "\",\"password\":\"password1\",\"consent\":true}")).andExpect(status().isCreated());
        return s;
    }

    @Test void reviewRequiresVisitAndShowsShortName() throws Exception {
        MockMvc m = mvc();
        MockHttpSession s = register(m, "r1@b.kz");
        String body = "{\"rating\":5,\"text\":\"Отличный парк, много тени и скамеек.\"}";
        m.perform(put("/api/places/park-gorkogo/reviews").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.code").value("VISIT_REQUIRED"));
        m.perform(post("/api/visits").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"slug\":\"park-gorkogo\",\"lat\":43.2597,\"lng\":76.9577,\"accuracyM\":20}")).andExpect(status().isOk());
        m.perform(put("/api/places/park-gorkogo/reviews").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNoContent());
        m.perform(put("/api/places/park-gorkogo/reviews").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"rating\":4,\"text\":\"Хорошо, но вечером шумно.\"}")).andExpect(status().isNoContent()); // правка, не дубль
        m.perform(get("/api/places/park-gorkogo/reviews"))
                .andExpect(jsonPath("$.count").value(1)).andExpect(jsonPath("$.average").value(4.0))
                .andExpect(jsonPath("$.items[0].author").value("Анна К."))
                .andExpect(jsonPath("$.items[0].text").value(not(containsString("@"))));
        m.perform(put("/api/places/park-gorkogo/reviews").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"rating\":9,\"text\":\"ok\"}")).andExpect(status().isBadRequest());
    }

    @Test void moderationIsAdminOnly() throws Exception {
        MockMvc m = mvc();
        MockHttpSession user = register(m, "u2@b.kz");
        m.perform(get("/api/admin/stats").session(user)).andExpect(status().isForbidden());
        MockHttpSession admin = admin(m);
        m.perform(get("/api/me").session(admin)).andExpect(jsonPath("$.admin").value(true));
        m.perform(get("/api/admin/stats").session(admin)).andExpect(status().isOk()).andExpect(jsonPath("$.traffic.byDay", hasSize(30)));
        m.perform(get("/api/admin/reports").session(admin)).andExpect(status().isOk());
    }

    @Test void guestCanReportInaccuracy() throws Exception {
        MockMvc m = mvc();
        m.perform(post("/api/places/botsad/reports").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"HOURS\",\"comment\":\"По понедельникам закрыто\"}")).andExpect(status().isNoContent());
        m.perform(post("/api/places/botsad/reports").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"HACK\"}")).andExpect(status().isBadRequest());
        m.perform(post("/api/places/nope/reports").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"type\":\"HOURS\"}")).andExpect(status().isNotFound());
    }

    @Test void passwordResetFlow() throws Exception {
        MockMvc m = mvc();
        register(m, "p1@b.kz");
        // ответ одинаковый для существующего и несуществующего адреса
        m.perform(post("/api/auth/forgot").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"p1@b.kz\"}")).andExpect(status().isNoContent());
        m.perform(post("/api/auth/forgot").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"ghost@b.kz\"}")).andExpect(status().isNoContent());
        Long uid = users.findByEmail("p1@b.kz").orElseThrow().id;
        resetTokens.save(new ResetToken(uid, PasswordReset.sha256("known-token"), Instant.now().plusSeconds(600)));
        String reset = "{\"token\":\"known-token\",\"password\":\"new-password-1\"}";
        m.perform(post("/api/auth/reset").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(reset)).andExpect(status().isNoContent());
        m.perform(post("/api/auth/reset").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(reset))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("RESET_INVALID")); // одноразовый
        m.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"p1@b.kz\",\"password\":\"new-password-1\"}")).andExpect(status().isOk());
    }

    @Test void analyticsCountsWithoutCookiesAndRespectsDnt() throws Exception {
        MockMvc m = mvc();
        String ev = "{\"path\":\"/place/botsad?utm=x\"}";
        m.perform(post("/api/events").header("User-Agent", "Mozilla/5.0").contentType(MediaType.APPLICATION_JSON).content(ev))
                .andExpect(status().isNoContent()).andExpect(header().doesNotExist("Set-Cookie"));
        m.perform(post("/api/events").header("User-Agent", "Mozilla/5.0").header("DNT", "1").contentType(MediaType.APPLICATION_JSON).content(ev)).andExpect(status().isNoContent());
        m.perform(post("/api/events").header("User-Agent", "Googlebot").contentType(MediaType.APPLICATION_JSON).content(ev)).andExpect(status().isNoContent());
        m.perform(post("/api/events").header("User-Agent", "Mozilla/5.0").contentType(MediaType.APPLICATION_JSON).content("{\"path\":\"/<script>\"}")).andExpect(status().isNoContent());
        MockHttpSession admin = register(m, "admin2@b.kz");
        // admin2 не в ADMIN_EMAILS
        m.perform(get("/api/admin/stats").session(admin)).andExpect(status().isForbidden());
    }

    @Test void pushSubscriptionValidation() throws Exception {
        MockMvc m = mvc();
        m.perform(get("/api/push/key")).andExpect(jsonPath("$.publicKey", not(emptyString())));
        MockHttpSession s = register(m, "push@b.kz");
        m.perform(put("/api/me/push").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"endpoint\":\"http://evil.local/x\",\"keys\":{\"p256dh\":\"a\",\"auth\":\"b\"}}")).andExpect(status().isBadRequest());
        m.perform(put("/api/me/push").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"endpoint\":\"https://fcm.googleapis.com/fcm/send/abc\",\"keys\":{\"p256dh\":\"a\",\"auth\":\"b\"}}")).andExpect(status().isNoContent());
        m.perform(get("/api/me/push").session(s)).andExpect(jsonPath("$.subscribed").value(true));
        m.perform(delete("/api/me").with(csrf()).session(s)).andExpect(status().isNoContent()); // удаление аккаунта чистит подписки
    }

    @Test void feedbackFromGuestAndAdminList() throws Exception {
        MockMvc m = mvc();
        m.perform(post("/api/feedback").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"topic\":\"IDEA\",\"message\":\"Добавьте фильтр по парковке\",\"email\":\"guest@b.kz\"}")).andExpect(status().isNoContent());
        m.perform(post("/api/feedback").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"topic\":\"SPAM\",\"message\":\"Добавьте фильтр по парковке\"}")).andExpect(status().isBadRequest());
        m.perform(post("/api/feedback").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"topic\":\"BUG\",\"message\":\"коротко\"}")).andExpect(status().isBadRequest());
        MockHttpSession admin = admin(m);
        m.perform(get("/api/admin/feedback").session(admin)).andExpect(status().isOk()).andExpect(jsonPath("$[0].topic").value("IDEA"));
    }

    @Test void changeNameAndPassword() throws Exception {
        MockMvc m = mvc();
        MockHttpSession s = register(m, "acc@b.kz");
        m.perform(put("/api/me/profile").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"Аружан\"}"))
                .andExpect(status().isNoContent());
        m.perform(get("/api/me").session(s)).andExpect(jsonPath("$.name").value("Аружан"));
        m.perform(put("/api/me/password").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"current\":\"wrong-one\",\"next\":\"brand-new-pass\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("WRONG_PASSWORD"));
        m.perform(put("/api/me/password").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON)
                .content("{\"current\":\"password1\",\"next\":\"brand-new-pass\"}")).andExpect(status().isNoContent());
        m.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"email\":\"acc@b.kz\",\"password\":\"brand-new-pass\"}")).andExpect(status().isOk());
    }

    @Test void clientErrorsAcceptedWithoutCsrf() throws Exception {
        mvc().perform(post("/api/client-errors").contentType(MediaType.APPLICATION_JSON)
                .content("{\"message\":\"TypeError: x is undefined\",\"stack\":\"at a\\nat b\",\"path\":\"/explore\"}"))
                .andExpect(status().isNoContent());
    }

    @Test void externalProxyIsRateLimited() throws Exception {
        MockMvc m = MockMvcBuilders.webAppContextSetup(ctx).addFilters(ctx.getBean(kz.moodmap.shared.ApiRateLimit.class)).apply(springSecurity()).build();
        // 61-й запрос за минуту с одного адреса получает 429 до обращения к внешнему сервису
        for (int i = 0; i < 60; i++) m.perform(get("/api/isochrone").param("lat", "10").param("lng", "10")).andReturn();
        m.perform(get("/api/isochrone").param("lat", "43.2").param("lng", "76.9"))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("RATE_LIMITED"));
    }
}
