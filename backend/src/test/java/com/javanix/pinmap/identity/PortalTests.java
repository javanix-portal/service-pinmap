package com.javanix.pinmap.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.javanix.portal.testkit.Api;
import com.javanix.pinmap.testkit.IntegrationTest;
import com.javanix.pinmap.testkit.TestUsers;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

@IntegrationTest
class PortalTests {

    @Autowired Api api;
    @Autowired TestUsers users;

    @Test
    void configuredUrlIsReturnedToASignedInUser() {
        var res = api.as(users.create()).get("/api/v1/portal").expect(200);
        assertThat(res.<String>json("$.appsUrl")).isEqualTo("https://auth.example.com/apps.json");
    }

    @Test
    void theAddressIsPublicBecauseTheSignInScreenNeedsItAndStartsNoSession() {
        var res = api.get("/api/v1/portal").expect(200);
        assertThat(res.<String>json("$.appsUrl")).isEqualTo("https://auth.example.com/apps.json");
        assertThat(String.valueOf(res.header("Set-Cookie"))).doesNotContain("SESSION");
    }
}
