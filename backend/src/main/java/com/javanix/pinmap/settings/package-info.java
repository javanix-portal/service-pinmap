/**
 * Module "settings": the user's single settings record (IANA timezone, UI locale) and its API. The record is
 * created with defaults (UTC, and the locale chosen at sign-up from the event) when the user is, by a synchronous
 * listener on {@code identity.UserCreatedEvent}. The module publishes no Java API: other modules do not read
 * the settings, the client does, through the REST endpoints.
 */
@ApplicationModule(displayName = "Settings", allowedDependencies = {"identity", "common", "api"})
package com.javanix.pinmap.settings;

import com.javanix.portal.identity.UserCreatedEvent;

import org.springframework.modulith.ApplicationModule;
