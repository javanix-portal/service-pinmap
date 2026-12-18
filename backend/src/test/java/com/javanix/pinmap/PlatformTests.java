package com.javanix.pinmap;

import static org.assertj.core.api.Assertions.assertThat;

import com.javanix.portal.testkit.Api;
import com.javanix.pinmap.testkit.IntegrationTest;
import com.javanix.pinmap.testkit.TestUsers;
import com.zaxxer.hikari.HikariDataSource;
import java.util.regex.Pattern;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.tomcat.autoconfigure.TomcatServerProperties;

/** Schema, static assets, probes, info and headers. SPA fixture: src/test/resources/static/index.html. */
@IntegrationTest
class PlatformTests {

    @Autowired Api api;
    @Autowired TestUsers users;

    @Test
    void portalConfigurationIsPublic() {
        var response = api.get("/api/v1/portal").expect(200);
        assertThat(response.<String>json("$.appsUrl")).isEqualTo("https://auth.example.com/apps.json");
    }

    @Test
    void infoIsPublicAndCarriesVersionAndCommit() {
        var info = api.get("/api/v1/info").expect(200);

        assertThat(info.<String>json("$.version")).isEqualTo(System.getProperty("expected.version"));
        assertThat(info.<String>json("$.commit")).isEqualTo(System.getProperty("expected.commit"));
        assertThat(info.body()).doesNotContain("time");
    }

    @Test
    void unknownApiPathIsProblem404() {
        api.as(users.create()).get("/api/v1/nope").expectProblem(404, null);
    }

    @Test
    void spaFallbackServesIndexHtml() {
        var deepLink = api.get("/projects/42").expect(200);
        assertThat(deepLink.header("Cache-Control")).isEqualTo("no-cache");
        assertThat(deepLink.body()).contains("pinmap test");
        assertThat(api.get("/index.html").expect(200).body()).contains("pinmap test");
        // Boot forwards "/" to index.html; MockMvc does not follow forwards
        assertThat(api.get("/").expect(200).raw().getForwardedUrl()).isEqualTo("index.html");
    }

    @Test
    void oauthPathsAreNotTheSpaFallback() {
        // answered by Spring Security (redirect to the IdP), never index.html
        assertThat(api.get("/oauth2/authorization/idp").raw().getStatus()).isEqualTo(302);
    }

    @Test
    void contentSecurityPolicyIsOnPagesApiAndNotFound() {
        var user = api.as(users.create());
        // the directives and their sources; the order of sources inside a directive does not matter to a browser
        var expected = java.util.Map.ofEntries(
                java.util.Map.entry("default-src", java.util.Set.of("'self'")),
                java.util.Map.entry("script-src", java.util.Set.of("'self'")),
                java.util.Map.entry("style-src", java.util.Set.of("'self'", "'unsafe-inline'")),
                java.util.Map.entry("img-src", java.util.Set.of("'self'", "data:", "blob:", "https://avatars.githubusercontent.com", "https://auth.example.com", "https://*.example.com")),
                java.util.Map.entry("font-src", java.util.Set.of("'self'", "data:")),
                java.util.Map.entry("connect-src", java.util.Set.of("'self'", "https://auth.example.com")),
                java.util.Map.entry("worker-src", java.util.Set.of("'self'", "blob:")),
                java.util.Map.entry("child-src", java.util.Set.of("'self'", "blob:")),
                java.util.Map.entry("object-src", java.util.Set.of("'none'")),
                java.util.Map.entry("base-uri", java.util.Set.of("'self'")),
                java.util.Map.entry("form-action", java.util.Set.of("'self'")),
                java.util.Map.entry("frame-ancestors", java.util.Set.of("'none'")));
        for (var response : new Api.Res[] {api.get("/projects/42"), user.get("/api/v1/me"), user.get("/api/v1/nope")}) {
            assertThat(directives(response.header("Content-Security-Policy"))).isEqualTo(expected);
            assertThat(response.header("Referrer-Policy")).isEqualTo("no-referrer");
            assertThat(response.header("X-Content-Type-Options")).isEqualTo("nosniff");
        }
    }

    private static java.util.Map<String, java.util.Set<String>> directives(String policy) {
        var map = new java.util.LinkedHashMap<String, java.util.Set<String>>();
        for (var part : policy.split(";")) {
            var tokens = part.trim().split("\\s+");
            map.put(tokens[0], new java.util.LinkedHashSet<>(java.util.Arrays.asList(tokens).subList(1, tokens.length)));
        }
        return map;
    }

    @Test
    void contentSecurityPolicyNamesNoHostBesidesTheAvatarCdnAndTheAppsOrigin() {
        var csp = api.get("/projects/42").header("Content-Security-Policy");
        var hosts = java.util.regex.Pattern.compile("https?://[^\\s;]+").matcher(csp).results()
                .map(java.util.regex.MatchResult::group).distinct().toList();
        assertThat(hosts).containsExactlyInAnyOrder("https://avatars.githubusercontent.com", "https://auth.example.com", "https://*.example.com");
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "/liveness", "/readiness"})
    void healthProbesArePublicAndUp(String probe) {
        assertThat(api.get("/actuator/health" + probe).expect(200).<String>json("$.status")).isEqualTo("UP");
    }

    // no management port in this context: the rest of the actuator stays on the app port, behind the session
    @Test
    void prometheusNeedsASessionWithoutManagementPort() {
        api.get("/actuator/prometheus").expectProblem(401, "unauthorized");
        api.as(users.create()).get("/actuator/prometheus").expect(200);
    }

    // only health and prometheus are exposed; GET /api/v1/info serves the version
    @Test
    void infoEndpointIsNotExposed() {
        api.as(users.create()).get("/actuator/info").expectProblem(404, null);
    }

    @Test
    void connectionAndThreadLimitsAreSet(@Autowired HikariDataSource hikari, @Autowired TomcatServerProperties tomcat) {
        assertThat(hikari.getMaximumPoolSize()).isEqualTo(4);
        assertThat(hikari.getMinimumIdle()).isEqualTo(1);
        assertThat(tomcat.getThreads().getMax()).isEqualTo(20);
        assertThat(tomcat.getThreads().getMinSpare()).isEqualTo(2);
    }

}
