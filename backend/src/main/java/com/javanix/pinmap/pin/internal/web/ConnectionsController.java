package com.javanix.pinmap.pin.internal.web;

import com.javanix.pinmap.api.ConnectionsApi;
import com.javanix.pinmap.api.model.Connection;
import com.javanix.pinmap.api.model.ConnectionInput;
import com.javanix.pinmap.common.ConflictRetry;
import com.javanix.portal.identity.CurrentUserProvider;
import com.javanix.pinmap.pin.internal.ConnectionService;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ConnectionsController implements ConnectionsApi {

    private final CurrentUserProvider currentUser;
    private final ConnectionService connections;

    ConnectionsController(CurrentUserProvider currentUser, ConnectionService connections) {
        this.currentUser = currentUser;
        this.connections = connections;
    }

    @Override
    public ResponseEntity<Connection> upsertConnection(UUID projectId, UUID connectionId, ConnectionInput input) {
        var userId = currentUser.current().id();
        var result = ConflictRetry.once(() -> connections.upsert(userId, projectId, connectionId, input));
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.connection());
    }

    @Override
    public ResponseEntity<Void> deleteConnection(UUID projectId, UUID connectionId) {
        connections.delete(currentUser.current().id(), projectId, connectionId);
        return ResponseEntity.noContent().build();
    }
}
