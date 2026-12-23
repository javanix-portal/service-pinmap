package com.javanix.pinmap.pin.internal.web;

import com.javanix.pinmap.api.ProjectsApi;
import com.javanix.pinmap.api.model.CloneRequest;
import com.javanix.pinmap.api.model.Project;
import com.javanix.pinmap.api.model.ProjectInput;
import com.javanix.pinmap.api.model.ProjectWithPins;
import com.javanix.pinmap.api.model.Role;
import com.javanix.pinmap.common.ConflictRetry;
import com.javanix.portal.identity.CurrentUserProvider;
import com.javanix.pinmap.pin.PinService;
import com.javanix.pinmap.pin.ProjectViews;
import com.javanix.pinmap.project.ProjectService;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

/**
 * The project endpoints live here, not in {@code project}: every answer carries the pin count or the pins, and
 * {@code project} must not know {@code pin} (the dependency runs from pin to project).
 */
@RestController
class ProjectsController implements ProjectsApi {

    private final CurrentUserProvider currentUser;
    private final ProjectService projects;
    private final PinService pins;
    private final ProjectViews views;

    ProjectsController(CurrentUserProvider currentUser, ProjectService projects, PinService pins, ProjectViews views) {
        this.currentUser = currentUser;
        this.projects = projects;
        this.pins = pins;
        this.views = views;
    }

    @Override
    public ResponseEntity<List<Project>> listProjects() {
        return ResponseEntity.ok(views.projects(projects.list(currentUser.current().id()), Role.OWNER));
    }

    @Override
    public ResponseEntity<ProjectWithPins> getProject(UUID projectId) {
        var project = projects.get(currentUser.current().id(), projectId);
        return ResponseEntity.ok(views.withPins(project, Role.OWNER));
    }

    @Override
    public ResponseEntity<Project> upsertProject(UUID projectId, ProjectInput input) {
        var userId = currentUser.current().id();
        var result = ConflictRetry.once(
                () -> projects.upsert(userId, projectId, input.getName(), input.getDescription(), input.getColor()));
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK)
                .body(views.project(result.project(), Role.OWNER));
    }

    @Override
    public ResponseEntity<Void> deleteProject(UUID projectId) {
        projects.delete(currentUser.current().id(), projectId);
        return ResponseEntity.noContent().build();
    }

    @Override
    public ResponseEntity<Project> cloneProject(UUID projectId, CloneRequest request) {
        var userId = currentUser.current().id();
        var source = projects.get(userId, projectId);
        var newId = request == null || request.getNewProjectId() == null ? UUID.randomUUID() : request.getNewProjectId();
        var name = request == null ? null : request.getName();
        var clone = ConflictRetry.once(() -> pins.clone(userId, source, newId, name));
        return ResponseEntity.status(HttpStatus.CREATED).body(views.project(clone, Role.OWNER));
    }
}
