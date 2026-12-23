package com.javanix.pinmap.sharing.internal.web;

import com.javanix.pinmap.api.SharingApi;
import com.javanix.pinmap.api.model.CloneRequest;
import com.javanix.pinmap.api.model.Project;
import com.javanix.pinmap.api.model.ProjectWithPins;
import com.javanix.pinmap.api.model.Role;
import com.javanix.pinmap.api.model.ShareLink;
import com.javanix.portal.web.ApiMapping;
import com.javanix.pinmap.common.ConflictRetry;
import com.javanix.portal.identity.CurrentUserProvider;
import com.javanix.pinmap.pin.PinService;
import com.javanix.pinmap.pin.ProjectViews;
import com.javanix.pinmap.sharing.internal.ShareLinkEntity;
import com.javanix.pinmap.sharing.internal.SharingService;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
class SharingController implements SharingApi {

    private final CurrentUserProvider currentUser;
    private final SharingService sharing;
    private final ProjectViews views;
    private final PinService pins;

    SharingController(CurrentUserProvider currentUser, SharingService sharing, ProjectViews views, PinService pins) {
        this.currentUser = currentUser;
        this.sharing = sharing;
        this.views = views;
        this.pins = pins;
    }

    @Override
    public ResponseEntity<ShareLink> getShareLink(UUID projectId) {
        return ResponseEntity.ok(toApi(sharing.get(currentUser.current().id(), projectId)));
    }

    @Override
    public ResponseEntity<ShareLink> createShareLink(UUID projectId) {
        return ResponseEntity.ok(toApi(sharing.create(currentUser.current().id(), projectId)));
    }

    @Override
    public ResponseEntity<Void> revokeShareLink(UUID projectId) {
        sharing.revoke(currentUser.current().id(), projectId);
        return ResponseEntity.noContent().build();
    }

    /** Anonymous: the security chain lets this GET through without a session, and nothing here starts one. */
    @Override
    public ResponseEntity<ProjectWithPins> getSharedProject(String token) {
        return ResponseEntity.ok(views.withPins(sharing.resolve(token), Role.VIEWER));
    }

    @Override
    public ResponseEntity<Project> cloneSharedProject(String token, CloneRequest request) {
        var userId = currentUser.current().id();
        var source = sharing.resolve(token);
        var newId = request == null || request.getNewProjectId() == null ? UUID.randomUUID() : request.getNewProjectId();
        var name = request == null ? null : request.getName();
        var clone = ConflictRetry.once(() -> pins.clone(userId, source, newId, name));
        return ResponseEntity.status(HttpStatus.CREATED).body(views.project(clone, Role.OWNER));
    }

    // the page that shows a shared project is the SPA route /s/{token}, on the origin the request came to
    private static ShareLink toApi(ShareLinkEntity link) {
        var url = ServletUriComponentsBuilder.fromCurrentContextPath().path("/s/{token}")
                .buildAndExpand(link.getToken()).toUri();
        return new ShareLink(link.getToken(), url, ApiMapping.utc(link.getCreatedAt()));
    }
}
