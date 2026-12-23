package com.javanix.pinmap.pin.internal;

import com.javanix.pinmap.api.model.ConnectionInput;
import com.javanix.pinmap.api.model.PinInput;
import com.javanix.pinmap.api.model.ProjectColor;
import com.javanix.pinmap.api.model.Place;
import com.javanix.pinmap.api.model.TransportMode;
import com.javanix.portal.identity.UserCreatedEvent;
import com.javanix.pinmap.pin.PinService;
import com.javanix.pinmap.project.ProjectService;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

/**
 * Gives a new user the sample trip of the README: six pins and five connections (Budapest and Bilbao by plane, Bilbao and
 * Gorliz by train, Budapest and Barcelona by plane, Barcelona and Arenys by car, Arenys and Cadaques by car). Synchronous on purpose: it runs in the sign-up transaction, so a
 * failure rolls the new account back. Everything goes through the services the API uses, so the sample obeys every rule
 * of pins by construction. Names are English whatever the sign-up language and are ordinary user data afterwards.
 * <p>
 * The switch is read at run time, not with a conditional bean: conditions are fixed when Spring AOT processes the
 * application, so a property set by the operator would have no effect.
 */
@Component
class SampleProjectListener {

    private final ProjectService projects;
    private final PinService pins;
    private final ConnectionService connections;
    private final boolean enabled;

    SampleProjectListener(ProjectService projects, PinService pins, ConnectionService connections,
            @Value("${pinmap.sample-data.enabled:true}") boolean enabled) {
        this.projects = projects;
        this.pins = pins;
        this.connections = connections;
        this.enabled = enabled;
    }

    @EventListener
    void on(UserCreatedEvent event) {
        if (!enabled) {
            return;
        }
        var user = event.userId();
        var project = UUID.randomUUID();
        projects.upsert(user, project, "Spain trip", "A sample trip: Budapest, then two threads. Edit or delete it freely.",
                ProjectColor.RED);

        var budapest = pin(user, project, "Budapest", "HU", 47.4979, 19.0402);
        var bilbao = pin(user, project, "Bilbao", "ES", 43.2630, -2.9350);
        var gorliz = pin(user, project, "Gorliz", "ES", 43.4167, -2.9333);
        var barcelona = pin(user, project, "Barcelona", "ES", 41.3874, 2.1686);
        var arenys = pin(user, project, "Arenys", "ES", 41.5811, 2.5500);
        var cadaques = pin(user, project, "Cadaqués", "ES", 42.2886, 3.2775);

        connect(user, project, budapest, bilbao, TransportMode.PLANE);
        connect(user, project, bilbao, gorliz, TransportMode.TRAIN);
        connect(user, project, budapest, barcelona, TransportMode.PLANE);
        connect(user, project, barcelona, arenys, TransportMode.CAR);
        connect(user, project, arenys, cadaques, TransportMode.CAR);
    }

    private UUID pin(UUID user, UUID project, String name, String country, double lat, double lon) {
        var id = UUID.randomUUID();
        pins.upsert(user, project, id, new PinInput(new Place(name, lat, lon).countryCode(country)));
        return id;
    }

    private void connect(UUID user, UUID project, UUID one, UUID other, TransportMode transport) {
        connections.upsert(user, project, UUID.randomUUID(), new ConnectionInput(one, other, transport));
    }
}
