package com.javanix.pinmap.pin.internal.web;

import com.javanix.pinmap.api.PinsApi;
import com.javanix.pinmap.api.model.Pin;
import com.javanix.pinmap.api.model.PinInput;
import com.javanix.pinmap.common.ConflictRetry;
import com.javanix.portal.identity.CurrentUserProvider;
import com.javanix.pinmap.pin.PinService;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

@RestController
class PinsController implements PinsApi {

    private final CurrentUserProvider currentUser;
    private final PinService pins;

    PinsController(CurrentUserProvider currentUser, PinService pins) {
        this.currentUser = currentUser;
        this.pins = pins;
    }

    @Override
    public ResponseEntity<Pin> upsertPin(UUID projectId, UUID pinId, PinInput input) {
        var userId = currentUser.current().id();
        var result = ConflictRetry.once(() -> pins.upsert(userId, projectId, pinId, input));
        return ResponseEntity.status(result.created() ? HttpStatus.CREATED : HttpStatus.OK).body(result.pin());
    }

    @Override
    public ResponseEntity<Void> deletePin(UUID projectId, UUID pinId) {
        pins.delete(currentUser.current().id(), projectId, pinId);
        return ResponseEntity.noContent().build();
    }
}
