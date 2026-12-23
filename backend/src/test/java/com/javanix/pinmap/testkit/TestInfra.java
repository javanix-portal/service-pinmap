package com.javanix.pinmap.testkit;

import com.javanix.pinmap.identity.internal.persistence.UserRepository;
import com.javanix.pinmap.settings.internal.UserSettingsRepository;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.session.SessionRepository;

/**
 * The app's own test fixtures. The identity provider stub, the request DSL and Postgres come from the shared test kit
 * ({@code @PortalIntegrationTest} imports them).
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestInfra {

    @Bean
    TestUsers testUsers(SessionRepository<?> sessions, UserRepository users,
            UserSettingsRepository settings,
            ApplicationEventPublisher events) {
        return new TestUsers(sessions, users, settings, events);
    }
}
