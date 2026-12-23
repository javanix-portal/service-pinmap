package com.javanix.pinmap.identity;

import com.javanix.pinmap.api.model.ProjectExport;
import com.javanix.pinmap.api.model.UserSettings;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Implemented by modules to add their section to {@code GET /me/export}: identity the profile, settings the
 * settings record, sharing the projects with their pins and share state. Each method receives the id of the caller and returns only that user's data;
 * session data is never exported.
 */
public interface AccountExportContributor {

    /** The user's settings record; exactly one contributor (the settings module) provides it. */
    default Optional<UserSettings> settings(UUID userId) {
        return Optional.empty();
    }

    /** The user's projects with pins and share state, most recently updated first; provided by the sharing module. */
    default List<ProjectExport> projects(UUID userId) {
        return List.of();
    }
}
