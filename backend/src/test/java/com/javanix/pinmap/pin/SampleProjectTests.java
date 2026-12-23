package com.javanix.pinmap.pin;

import static org.assertj.core.api.Assertions.assertThat;

import com.javanix.portal.identity.UserCreatedEvent;
import com.javanix.portal.testkit.Api;
import com.javanix.pinmap.testkit.IntegrationTest;
import com.javanix.pinmap.testkit.TestUsers;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.TestPropertySource;

/** The sample trip every new account gets; the test profile switches it off, so only this class turns it on. */
@IntegrationTest
@TestPropertySource(properties = "pinmap.sample-data.enabled=true")
class SampleProjectTests {

    @Autowired Api api;
    @Autowired TestUsers users;

    private List<Map<String, Object>> projectsOf(TestUsers.TestUser user) {
        return api.as(user).get("/api/v1/projects").expect(200).json("$");
    }

    private Api.Res sample(TestUsers.TestUser user) {
        var list = projectsOf(user);
        assertThat(list).hasSize(1);
        return api.as(user).get("/api/v1/projects/" + list.get(0).get("id")).expect(200);
    }

    @Test
    void firstSignInGetsTheSpainTrip() {
        var user = users.create();

        var project = sample(user);

        assertThat(project.<String>json("$.project.name")).isEqualTo("Spain trip");
        assertThat(project.<String>json("$.project.color")).isEqualTo("red");
        List<Map<String, Object>> pins = project.json("$.pins");
        // creation order: Bilbao is listed before Barcelona
        List<Object> listed = pins.stream().<Object>map(p -> ((Map<?, ?>) p.get("place")).get("name")).toList();
        assertThat(listed).containsExactly("Budapest", "Bilbao", "Gorliz", "Barcelona", "Arenys", "Cadaqués");
        Map<Object, Map<String, Object>> byName = pins.stream()
                .collect(Collectors.toMap(p -> ((Map<?, ?>) p.get("place")).get("name"), p -> p));
        Map<String, String> names = pins.stream().collect(Collectors.toMap(
                p -> (String) p.get("id"), p -> (String) ((Map<?, ?>) p.get("place")).get("name")));

        // five connections without a direction: the pairs are listed with the names in alphabetical order
        List<Map<String, Object>> connections = project.json("$.connections");
        List<String> shape = connections.stream().map(c -> pair(names.get((String) c.get("pinAId")), names.get((String) c.get("pinBId")))
                + ":" + c.get("transport")).sorted().toList();
        assertThat(shape).containsExactly("Arenys-Barcelona:CAR", "Arenys-Cadaqués:CAR", "Barcelona-Budapest:PLANE",
                "Bilbao-Budapest:PLANE", "Bilbao-Gorliz:TRAIN");
        // Budapest and Barcelona have two connections each, Gorliz and Cadaqués one
        var degree = connections.stream().flatMap(c -> java.util.stream.Stream.of((String) c.get("pinAId"), (String) c.get("pinBId")))
                .collect(Collectors.groupingBy(names::get, Collectors.counting()));
        assertThat(degree).containsEntry("Budapest", 2L).containsEntry("Barcelona", 2L).containsEntry("Gorliz", 1L)
                .containsEntry("Cadaqués", 1L);
        var place = (Map<?, ?>) byName.get("Bilbao").get("place");
        assertThat(place.get("countryCode")).isEqualTo("ES");
        assertThat((Double) place.get("lat")).isEqualTo(43.2630);
        assertThat((Double) place.get("lon")).isEqualTo(-2.9350);
    }

    private static String pair(String one, String other) {
        return one.compareTo(other) < 0 ? one + "-" + other : other + "-" + one;
    }

    @Test
    void anExistingUserGetsNothingMore() {
        var user = users.create();
        sample(user);

        // later requests of the same account (a returning sign-in publishes no UserCreatedEvent)
        api.as(user).get("/api/v1/me").expect(200);
        api.as(user).get("/api/v1/projects").expect(200);

        assertThat(projectsOf(user)).hasSize(1);
    }

    @Test
    void aDeletedSampleIsNotCreatedAgain() {
        var user = users.create();
        var id = projectsOf(user).get(0).get("id");

        api.as(user).delete("/api/v1/projects/" + id).expect(204);
        api.as(user).get("/api/v1/me").expect(200);

        assertThat(projectsOf(user)).isEmpty();
    }

    @Test
    void everyUserGetsAnOwnSampleAndCannotSeeAnothers() {
        var a = users.create();
        var b = users.create();
        var aProject = projectsOf(a).get(0).get("id");
        var bProject = projectsOf(b).get(0).get("id");

        assertThat(aProject).isNotEqualTo(bProject);
        api.as(b).get("/api/v1/projects/" + aProject).expectNotFound();
        api.as(a).get("/api/v1/projects/" + bProject).expectNotFound();
        assertThat(projectsOf(a)).hasSize(1);
    }
}
