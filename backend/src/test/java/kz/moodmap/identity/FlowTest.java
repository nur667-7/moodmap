package kz.moodmap.identity;

import static org.hamcrest.Matchers.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.web.WebAppConfiguration;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;

@SpringBootTest
class FlowTest {
    @Autowired WebApplicationContext ctx;

    MockMvc mvc() { return MockMvcBuilders.webAppContextSetup(ctx).apply(springSecurity()).build(); }

    static final String REG = "{\"name\":\"Аня\",\"email\":\"%s\",\"password\":\"password1\",\"consent\":true}";

    @Test void guestGets401() throws Exception {
        mvc().perform(get("/api/me")).andExpect(status().isUnauthorized());
        mvc().perform(get("/api/me/saved")).andExpect(status().isUnauthorized());
    }

    @Test void postWithoutCsrfIs403() throws Exception {
        mvc().perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"a@b.kz\",\"password\":\"x\"}"))
                .andExpect(status().isForbidden());
    }

    @Test void registerDuplicateAndLoginAndSave() throws Exception {
        MockMvc m = mvc();
        MockHttpSession s = new MockHttpSession();
        m.perform(post("/api/auth/register").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON).content(REG.formatted("a1@b.kz")))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.email").value("a1@b.kz"));
        m.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(REG.formatted("A1@b.kz")))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EMAIL_TAKEN"));
        m.perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"\",\"email\":\"bad\",\"password\":\"1\"}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("VALIDATION")).andExpect(jsonPath("$.fields").exists());
        m.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{\"email\":\"a1@b.kz\",\"password\":\"wrong-pass\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("BAD_CREDENTIALS"));

        m.perform(get("/api/me").session(s)).andExpect(status().isOk());
        m.perform(put("/api/me/saved/park-gorkogo").with(csrf()).session(s)).andExpect(status().isNoContent());
        m.perform(put("/api/me/saved/park-gorkogo").with(csrf()).session(s)).andExpect(status().isNoContent());
        m.perform(get("/api/me/saved").session(s)).andExpect(jsonPath("$", hasSize(1)));
        m.perform(put("/api/me/saved/nope").with(csrf()).session(s)).andExpect(status().isNotFound());
    }

    @Test void visitRewardsOnceAndForeignVoteIs404() throws Exception {
        MockMvc m = mvc();
        MockHttpSession a = new MockHttpSession(), b = new MockHttpSession();
        m.perform(post("/api/auth/register").with(csrf()).session(a).contentType(MediaType.APPLICATION_JSON).content(REG.formatted("v1@b.kz"))).andExpect(status().isCreated());
        m.perform(post("/api/auth/register").with(csrf()).session(b).contentType(MediaType.APPLICATION_JSON).content(REG.formatted("v2@b.kz"))).andExpect(status().isCreated());
        String body = "{\"slug\":\"park-gorkogo\",\"lat\":43.2597,\"lng\":76.9577,\"accuracyM\":20}";
        var res = m.perform(post("/api/visits").with(csrf()).session(a).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalXp").value(greaterThanOrEqualTo(75)))
                .andExpect(jsonPath("$.newAchievements[0].code").value("FIRST_STEP")).andReturn();
        m.perform(post("/api/visits").with(csrf()).session(a).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ALREADY_CHECKED_IN"));
        m.perform(post("/api/visits").with(csrf()).session(b).contentType(MediaType.APPLICATION_JSON)
                .content("{\"slug\":\"park-gorkogo\",\"lat\":43.3,\"lng\":76.9,\"accuracyM\":20}"))
                .andExpect(status().isUnprocessableEntity()).andExpect(jsonPath("$.code").value("TOO_FAR"));
        String id = tools.jackson.databind.json.JsonMapper.builder().build().readTree(res.getResponse().getContentAsString()).get("visitId").asText();
        m.perform(post("/api/visits/" + id + "/mood-votes").with(csrf()).session(b).contentType(MediaType.APPLICATION_JSON).content("{\"moods\":[\"QUIET\"]}"))
                .andExpect(status().isNotFound());
        m.perform(post("/api/visits/" + id + "/mood-votes").with(csrf()).session(a).contentType(MediaType.APPLICATION_JSON).content("{\"moods\":[\"QUIET\"]}"))
                .andExpect(status().isOk());
        m.perform(post("/api/visits/" + id + "/mood-votes").with(csrf()).session(a).contentType(MediaType.APPLICATION_JSON).content("{\"moods\":[\"QUIET\"]}"))
                .andExpect(status().isConflict());
        m.perform(get("/api/me/quests").session(a)).andExpect(jsonPath("$", hasSize(3)));
        m.perform(get("/api/me/progress").session(a)).andExpect(jsonPath("$.streak.current").value(1));
    }

    @Test void registrationRequiresConsent() throws Exception {
        mvc().perform(post("/api/auth/register").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                .content("{\"name\":\"A\",\"email\":\"c1@b.kz\",\"password\":\"password1\",\"consent\":false}"))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fields.consent").exists());
    }

    @Test void bruteForceIsThrottled() throws Exception {
        MockMvc m = mvc();
        String bad = "{\"email\":\"nobody@b.kz\",\"password\":\"wrong-pass\"}";
        for (int i = 0; i < 5; i++)
            m.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(bad)).andExpect(status().isUnauthorized());
        m.perform(post("/api/auth/login").with(csrf()).contentType(MediaType.APPLICATION_JSON).content(bad))
                .andExpect(status().isTooManyRequests()).andExpect(jsonPath("$.code").value("TOO_MANY_ATTEMPTS"));
    }

    @Test void securityHeadersAndExport() throws Exception {
        MockMvc m = mvc();
        m.perform(get("/api/moods")).andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("X-Frame-Options", "DENY"))
                .andExpect(header().exists("Content-Security-Policy")).andExpect(header().exists("Permissions-Policy"));
        MockHttpSession s = new MockHttpSession();
        m.perform(post("/api/auth/register").with(csrf()).session(s).contentType(MediaType.APPLICATION_JSON).content(REG.formatted("e1@b.kz"))).andExpect(status().isCreated());
        m.perform(get("/api/me/export").session(s)).andExpect(status().isOk())
                .andExpect(jsonPath("$.account.email").value("e1@b.kz")).andExpect(jsonPath("$.account.consentVersion").value(AuthController.POLICY_VERSION));
    }
}
