package com.javanix.pinmap.identity;

import static com.javanix.pinmap.testkit.Trips.addPin;
import static com.javanix.pinmap.testkit.Trips.createProject;
import static com.javanix.pinmap.testkit.Trips.connect;
import static com.javanix.pinmap.testkit.Trips.pin;
import static org.assertj.core.api.Assertions.assertThat;

import com.javanix.pinmap.identity.internal.AccountService;
import com.javanix.pinmap.identity.internal.persistence.CredentialRepository;
import com.javanix.pinmap.identity.internal.persistence.UserRepository;
import com.javanix.pinmap.settings.internal.UserSettingsRepository;
import com.javanix.portal.testkit.Api;
import com.javanix.pinmap.testkit.IntegrationTest;
import com.javanix.pinmap.testkit.TestUsers;
import java.util.List;
import java.util.UUID;
import jakarta.persistence.metamodel.EntityType;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import jakarta.persistence.EntityManager;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.session.FindByIndexNameSessionRepository;

@IntegrationTest
class AccountDataTests {

    @Autowired Api api;
    @Autowired TestUsers users;
    @Autowired EntityManager entityManager;
    @Autowired UserRepository userRepository;
    @Autowired CredentialRepository credentials;
    @Autowired UserSettingsRepository settings;
    @Autowired FindByIndexNameSessionRepository<?> sessionsByUser;
    @Autowired JdbcTemplate jdbc;
    @Autowired AccountService accounts;

    @Test
    void deleteRemovesEveryUserRowAndEverySessionOfThatUserOnly() {
        var f = users.two();
        var otherDevice = users.sessionFor(f.a().id());
        // not vacuous: the zero-rows assertion below runs over these tables, and they have rows to lose
        assertThat(tablesWithUserId()).contains("CredentialEntity", "UserSettingsEntity");

        api.as(f.a()).delete("/api/v1/me").expect(204);

        for (var table : tablesWithUserId()) {
            assertThat(entityManager.createQuery("select count(e) from " + table + " e where e.userId = :id", Long.class)
                    .setParameter("id", f.a().id()).getSingleResult()).as(table).isZero();
        }
        assertThat(userRepository.existsById(f.a().id())).isFalse();
        assertThat(sessionsByUser.findByPrincipalName(f.a().id().toString())).isEmpty();
        api.as(f.a()).get("/api/v1/me").expect(401);
        api.as(otherDevice).get("/api/v1/me").expect(401);

        assertThat(credentials.findByUserId(f.b().id())).hasSize(1);
        assertThat(settings.findById(f.b().id())).isPresent();
        api.as(f.b()).get("/api/v1/me").expect(200);
    }

    @Test
    void erasureByTheIdpSubjectRemovesThatUsersDataAndSessionsOnlyAndIsIdempotent() {
        var f = users.two();
        var projectA = createProject(api.as(f.a()), "A trip");
        addPin(api.as(f.a()), projectA, pin("Berlin", "DE", 52.5, 13.4));
        var projectB = createProject(api.as(f.b()), "B trip");
        addPin(api.as(f.b()), projectB, pin("Tokyo", "JP", 35.7, 139.7));
        assertThat(tablesWithUserId()).contains("ProjectEntity");
        var otherDevice = users.sessionFor(f.a().id());
        // the subject the IdP sends is the external id of the oidc credential, which is not the local user id in production;
        // the test users use the id as the subject
        var subjectA = credentials.findByUserId(f.a().id()).getFirst().getExternalId();

        accounts.erase(subjectA);
        accounts.erase(subjectA);
        accounts.erase("never-signed-in-here");

        assertThat(userRepository.existsById(f.a().id())).isFalse();
        assertThat(credentials.findByUserId(f.a().id())).isEmpty();
        assertThat(sessionsByUser.findByPrincipalName(f.a().id().toString())).isEmpty();
        api.as(f.a()).get("/api/v1/me").expect(401);
        api.as(otherDevice).get("/api/v1/me").expect(401);
        for (var table : tablesWithUserId()) {
            assertThat(entityManager.createQuery("select count(e) from " + table + " e where e.userId = :id", Long.class)
                    .setParameter("id", f.a().id()).getSingleResult()).as(table).isZero();
        }

        // user B is untouched
        assertThat(userRepository.existsById(f.b().id())).isTrue();
        assertThat(credentials.findByUserId(f.b().id())).hasSize(1);
        assertThat(settings.findById(f.b().id())).isPresent();
        api.as(f.b()).get("/api/v1/me").expect(200);
        api.as(f.b()).get("/api/v1/projects/" + projectB).expect(200);
    }

    @Test
    void exportIsAnAttachmentWithADatedFileName() {
        var user = users.create();
        var res = api.as(user).get("/api/v1/me/export").expect(200);

        assertThat(res.header("Content-Disposition")).startsWith("attachment")
                .containsPattern("filename=\"pinmap-export-\\d{4}-\\d{2}-\\d{2}\\.json\"");
    }

    @Test
    void exportIsScopedToTheCallerAndHasNoSessionData() {
        var f = users.two();
        var export = api.as(f.a()).get("/api/v1/me/export").expect(200);

        assertThat(export.<String>json("$.user.id")).isEqualTo(f.a().id().toString());
        assertThat(export.<String>json("$.settings.userId")).isEqualTo(f.a().id().toString());
        assertThat(export.<String>json("$.settings.timezone")).isEqualTo("Europe/Berlin");
        assertThat(export.<String>json("$.exportedAt")).isNotBlank();
        assertThat(export.body()).doesNotContain(f.b().id().toString(), f.a().sessionId())
                .doesNotContainIgnoringCase("session");
        assertThat(api.as(f.b()).get("/api/v1/me/export").<String>json("$.user.id")).isEqualTo(f.b().id().toString());
    }

    /** A trip with two pins and an active share link; returns the project id and the token. */
    private record Trip(UUID project, String token) {
    }

    private Trip tripWithShareLink(TestUsers.TestUser owner, String name) {
        var project = createProject(api.as(owner), name);
        var budapest = addPin(api.as(owner), project, pin("Budapest", "HU", 47.4979, 19.0402));
        var bilbao = addPin(api.as(owner), project, pin("Bilbao", "ES", 43.263, -2.935));
        connect(api.as(owner), project, budapest, bilbao, "PLANE");
        var token = api.as(owner).put("/api/v1/projects/" + project + "/share", null).expect(200).<String>json("$.token");
        return new Trip(project, token);
    }

    @Test
    void exportHasTheProjectsWithTheirPinsColourAndShareStateOfTheCallerOnly() {
        var f = users.two();
        var shared = tripWithShareLink(f.a(), "Shared trip");
        var plain = createProject(api.as(f.a()), "Plain trip");
        tripWithShareLink(f.b(), "Not yours");

        var export = api.as(f.a()).get("/api/v1/me/export").expect(200);

        assertThat(export.<List<String>>json("$.projects[*].project.id"))
                .containsExactlyInAnyOrder(shared.project().toString(), plain.toString());
        assertThat(export.<List<String>>json("$.projects[?(@.project.id=='" + shared.project() + "')].project.color"))
                .singleElement().isNotNull();
        assertThat(export.<List<Boolean>>json("$.projects[?(@.project.id=='" + shared.project() + "')].shared"))
                .containsExactly(true);
        assertThat(export.<List<Object>>json("$.projects[?(@.project.id=='" + shared.project() + "')].sharedSince"))
                .singleElement().isNotNull();
        assertThat(export.<List<Boolean>>json("$.projects[?(@.project.id=='" + plain + "')].shared"))
                .containsExactly(false);
        assertThat(export.<List<List<Object>>>json("$.projects[?(@.project.id=='" + shared.project() + "')].pins"))
                .singleElement().satisfies(pins -> assertThat(pins).hasSize(2));
        assertThat(export.<List<List<Object>>>json("$.projects[?(@.project.id=='" + shared.project() + "')].connections"))
                .singleElement().satisfies(connections -> assertThat(connections).hasSize(1));
        assertThat(export.<List<String>>json("$.projects[?(@.project.id=='" + shared.project() + "')].connections[*].transport"))
                .containsExactly("PLANE");
        // nothing of the other user, and the share token itself is not exported
        assertThat(export.body()).doesNotContain(f.b().id().toString(), shared.token());
    }

    @Test
    void exportOfAUserWithoutProjectsHasAnEmptyList() {
        var user = users.create();

        assertThat(api.as(user).get("/api/v1/me/export").<List<Object>>json("$.projects")).isEmpty();
    }

    @Test
    void deletingTheAccountRemovesProjectsPinsAndLinksOfThatUserOnlyAndTheLinkStopsWorking() {
        var f = users.two();
        var gone = tripWithShareLink(f.a(), "Mine");
        var kept = tripWithShareLink(f.b(), "Theirs");
        api.get("/api/v1/shared/" + gone.token()).expect(200);

        api.as(f.a()).delete("/api/v1/me").expect(204);

        assertThat(count("projects", "user_id", f.a().id())).isZero();
        assertThat(count("pins", "project_id", gone.project())).isZero();
        assertThat(count("share_links", "project_id", gone.project())).isZero();
        api.get("/api/v1/shared/" + gone.token()).expectNotFound();
        // user B keeps everything
        assertThat(count("projects", "user_id", f.b().id())).isEqualTo(1);
        assertThat(count("pins", "project_id", kept.project())).isEqualTo(2);
        api.get("/api/v1/shared/" + kept.token()).expect(200);
        assertThat(api.as(f.b()).get("/api/v1/me/export").<List<Object>>json("$.projects")).hasSize(1);
    }

    private long count(String table, String column, UUID id) {
        // raw SQL on purpose: this asserts what the database holds, whatever the entities map
        return jdbc.queryForObject("select count(*) from " + table + " where " + column + " = ?", Long.class, id);
    }

    /** Entities owned by a user; the metamodel keeps a new user-owned entity from escaping the check. */
    private List<String> tablesWithUserId() {
        var names = entityManager.getMetamodel().getEntities().stream()
                .filter(e -> e.getAttributes().stream().anyMatch(a -> a.getName().equals("userId")))
                .map(EntityType::getName).toList();
        assertThat(names).isNotEmpty();
        return names;
    }
}
