# UI design

Mobile first. React SPA, MapLibre GL, framed by the portal shell (`@javanix-portal/widgets`). Phase 1 needs a connection: offline, install and sync are in "Next phase: offline" at the end. Flow diagram: [ui-flow.drawio](ui-flow.drawio). Behaviour requirements: `docs/openspec/specs/web/spec.md` and the archived changes `map-ux`, `pin-graph` and `release-polish` in `docs/openspec/changes/archive/`. API: `api/openapi.yaml`.

This document describes what `frontend/src` implements after the changes `map-ux`, `pin-graph` and `release-polish` (2026-12-04; the last one holds the fixes of the UI/UX review before the first publication). Where the implementation differs from what the design should be, the item is listed under "Open points" and not hidden in the text.

## Principles

1. The map is the product: a wall map with a thread pulled through the pins. Screens are thin layers over it.
2. One-handed use on a phone: primary actions in the bottom half of the screen.
3. Color is never the only signal. A connection says how the traveler went by an icon and by name, not by its colour.
4. Every list or fetch has a loading, an empty and an error state with a retry. Loading is shown (a spinner or a line of text) and never moves what the user is about to press: the place of a list is reserved and the first choice does not shift when it arrives.

## Visual language

| Token | Value | Use |
|---|---|---|
| Spacing | 4px grid (4, 8, 12, 16, 24, 32) | all layout |
| Radius | 12px sheets, cards and controls on the map | |
| Touch target | min 44 x 44px | all interactive elements, the map zoom buttons and the links of the map credits included |
| Font | system UI stack; 16px body, 14px secondary, 24px page titles | 16px minimum on inputs to avoid mobile zoom |
| Themes | light and dark, follow the OS (`color-scheme`) | the map style is light only, see Open points |

The thread. Every project has one colour from a fixed palette of eight (red, orange, amber, green, teal, blue, violet, pink), each with one shade (`frontend/src/features/map/palette.ts`). The same shade is used by everything that shows the colour of a project: the thread and the flags on the map, the dots in the navigation and in the top bar, the swatches (the map is light whatever the theme of the page is; a dot that followed the page theme showed a bright yellow beside a brown thread). A dot has a thin light ring so that it stays visible on a dark page. The shades (`red #b71c1c`, `orange #f57c00`, `amber #9a7b00`, `green #2e7d32`, `teal #00838f`, `blue #1976d2`, `violet #7b1fa2`, `pink #ec407a`) are chosen so that every pair differs by a CIE76 distance of at least 38 for normal colour vision and 14 for a red-green deficiency, and each stands out from the land and water of the basemap (`palette.test.ts` checks this); orange is a clear orange and not a red, amber a dark gold and not an orange, teal a blue-green next to the green of the land. The project menu names the colour in words, so the colour is never the only signal. The server assigns the least used colour when a project is created; the owner changes it in the project menu.

| Element | Look |
|---|---|
| Connection | a straight, solid line in the project colour with a thin white edge, round ends; 3.5px, 5px when selected. Straight for every mode, also for a plane (a thread on a wall map is straight); across the antimeridian it takes the short way round |
| Mode icon | a white disc with the glyph of the mode (plane, train, car, bus) in the middle of the line; the same for every project |
| Pin | a flag on a pole in the project colour with a white outline, the foot of the pole on the place; the place name under it (hidden where it would overlap another label, the flag never hides). No numbers. A pin without connections is just a flag |
| Selected pin | the flag is 30% larger and drawn above the others, its name is shown in a larger label that no other label can hide, and the connect handle appears beside it |
| Connect handle | a 28px white disc with an arrow in the project colour, in a 44px touch area, beside the selected flag. It stays on the map: near an edge it moves to the other side of the flag, and it avoids covering a neighbouring flag where there is room |
| Messages | one message bar at a time over the map above the Add pin button: a hint, the result of an action with "Undo", or an error. It has a 44px dismiss button and goes away by itself after 8 seconds (a hint after 12); an error is an alert, the others are status. While the other end of a connection is being chosen a banner takes its place |
| Map credits | the text "© OpenStreetMap contributors · Protomaps · GeoNames" at the bottom left, always written out (never collapsed to an icon), wrapping on a narrow screen; nothing of the app covers it. Each link has a 44px tall target |
| Thread being dragged | a dashed line in the project colour from the pin to the pointer; pins that accept it get a ring, the pin under the pointer a thick ring, the others are dimmed |

## App frame

Use [ui-widgets](https://github.com/javanix-portal/ui-widgets/blob/main/README.md) for shared shell/components and accessibility behaviour.
App routes below, map geometry and local control placement remain Pinmap-specific.

## Routes

| Path | Screen | Signed out |
|---|---|---|
| `/` | Projects list | Sign in |
| `/p/{id}` | Project map | Sign in |
| `/settings` | Settings | Sign in |
| `/map` | Anonymous map (signed out only) | Anonymous map; signed in redirects to `/` |
| `/s/{token}` | Shared view | Shared view, no sign-in |
| `/login` | Sign in | Sign in; `?error` shows the failure; signed in redirects to `/` |
| anything else | | Sign in; signed in redirects to `/` |

## Breakpoints (project map)

The project screen is the map at every width; there is no side panel and no sheet of pins. Forms (Add pin, project dialogs) are bottom sheets under 640px and centred dialogs from 640px. The projects page is a 3-column grid from 1024px, 2 columns from 640px.

## Screens

### 1. Sign in

```
+------------------------------+
|           Pin-map            |
|   Where you've been, as a    |
|   graph on a map.            |
|                              |
|  [        Sign in         ]  |
|        Open the map          |
|                              |
|  Have a shared link? Open it |
|  directly, no sign-in needed.|
+------------------------------+
```

- One "Sign in" button: it goes to the portal identity provider (`/oauth2/authorization/idp`). The user returns to the app root. There are no provider buttons and no `returnTo`.
- "Open the map" opens the anonymous map (`/map`).
- Loading: while the session is being checked a spinner is shown (with the text "Loading..." for screen readers).
- Error: the session check fails: the message with "Try again". Sign-in fails (`/login?error`): "Sign-in did not work. Please try again." with the button still visible.

### 2. Projects list

```
+------------------------------+
| Projects         [New project]|
|------------------------------|
| Spain trip 2025          ... |
|   7 pins . 2 Dec 2026        |
| Budapest to Bilbao       ... |
|   4 pins . 27 Nov 2026       |
+------------------------------+
```

- A card shows a dot in the colour of the project and opens it. Card menu (`...`): Rename, Colour, Duplicate, Share, Delete project (with confirm). The menu is a dialog. On wide screens the projects are also in the sidebar.
- "New project" asks for a name (max 120) and opens the new project.
- A shared project (one with an active share link, the `shared` field of the project) shows a small "Shared" badge with a link glyph at the end of the name row; the text carries the state, not a colour. A private project has no badge. The badge follows the share dialog at once: creating or revoking the link patches the list and the project read, then refetches. The side navigation says the same in words: "Spain trip · Shared".
- Long words in a name wrap inside the card; the page never scrolls sideways.
- Loading: a spinner. Error: the message and "Try again". Empty: "No projects yet. Create your first trip." and the "New project" button.
- On a phone there is no shell: the menu button (Menu) next to "New project" opens Settings, the language and Sign out.

### 3. Project map (main screen)

```
+--------------------------------------+
| < Projects  (o) Spain trip  Fit  ... |  floating over the map
|                                      |
|         Barcelona                    |  one colour for the whole project:
|        /  (plane)\                   |  flags, name labels, a mode icon
|  Budapest          Arenys            |  in the middle of each line
|        \  (plane)                   |
|         Bilbao -(train)- Gorliz      |
|                          [+ Add pin] |
| (c) OpenStreetMap, GeoNames          |
+--------------------------------------+
```

There is no pin list and no details panel. A flag shows its name; the actions are on the map and in the project menu. Placing and connecting are separate steps, so the user can drop all pins first and connect them later.

The model (change `pin-graph`): a project is pins joined by connections, like a thread pulled between pins on a wall map. A connection joins two different pins, has a mode and **no direction**: there is no "next" or "previous" pin, no root and no origin. A pin may have any number of connections, any pin may be connected to any other, and the thread may close a loop. Two pins have at most one connection between them.

| Action | Result |
|---|---|
| "+ Add pin" button | Opens Add pin (screen 4). The pin is placed without a connection |
| Tap an empty spot on the map | With a flag or a line selected (or a menu open) it only clears them. With nothing selected it shows the "Add pin here" chip at the spot; the chip opens Add pin with the cities near it. Escape, another tap or moving the map dismisses it |
| Tap a flag | Selects it: it grows and shows the connect handle. The first time, a hint explains the handle and the touch-and-hold menu. Tapping the selected flag again opens its menu (the way to the menu on a touch screen without a long press) |
| Drag from the handle to another flag | Connects (see below) |
| Tap a line or its icon | Selects the connection and opens its card (see below) |
| Right click on a line, or long press (about half a second) on touch | Menu: Transport (opens the four modes, the current one marked, saved at once) and Delete connection |
| Right click on a flag, or long press | Menu: "Connect to…" (disabled when the pin is already connected to every other pin, with the reason) and Delete pin. Delete is enabled for a pin with no connection or one connection (that connection goes with it); disabled for a connecting pin, one with two or more connections, and then it says "This pin joins several connections. Remove its connections until at most one is left." |
| "Connect to…" | The pins that can take the connection are marked as during a drag and a banner asks "Choose the pin to connect "Gorliz" to." with Cancel. Pressing a marked pin opens the transport choice; Escape, Cancel or a press on anything else ends it. This is the way to connect without dragging |
| Delete key | Does what the menu item does for the selected line or flag; when it cannot (a connecting pin) a message says why |
| Enter key | With the map focused, opens the menu of the selected line or flag |
| "..." in the top bar | Project menu: Rename, Colour, Duplicate, Share, Delete project |
| "Fit to project" in the top bar | Fits the map to all pins |

Connecting works as in draw.io (and, without dragging, with "Connect to…"). The handle is on the selected flag only, so panning the map is never affected by it. While the thread is dragged the map shows what accepts it. Releasing on a valid flag opens a popover next to it, titled with the two pins ("Budapest – Gorliz"), with the four modes; choosing one creates the connection between the two pins and closes the popover. Escape, Cancel, or releasing anywhere else changes nothing. Any other pin is a valid target, including a pin that already has connections and a pin that closes a loop; only the pin itself and a pin that is already connected to the dragged-from pin are not. To change what a pin is connected to, delete the connection and connect again.

The card of a connection (a click on it) says which two pins it joins, for example "Budapest – Helsinki", and shows its current mode. It has one item, "Transport", which opens the four modes with the current one marked; choosing another saves at once and closes the card. There is no Delete or Disconnect on the card: deleting a connection is only in the context menu. Escape or a press elsewhere closes the card with no change.

```
+------------------------+
| Budapest – Helsinki    |
| (plane) Plane          |
|------------------------|
| Transport            v |
|   (plane) Plane   (x)  |
|   (train) Train        |
|   (car)   Car          |
|   (bus)   Bus          |
+------------------------+
```

Other behaviour:
- The map fits all pins on open and on "Fit to project" (max zoom 8, animation off with `prefers-reduced-motion`).
- Zoom range is 1 to 11. The tile archive ends at zoom 8; beyond that the map overscales and no new tiles are requested.
- A pin that was just added and is outside the visible map is brought into view: the camera eases to it (at once with `prefers-reduced-motion`).
- A project without pins shows "Tap the map or press "Add pin" to place the first pin of this trip." and its "Fit to project" button is disabled.
- Tab order: the top bar and "+ Add pin" come before the map and its controls.
- The "+ Add pin" button stands above the map credits, never over them. The map zoom buttons are 44px; their names, and the place names of the map, follow the language of the app (the map reads the language when it opens).
- Every dialog that saves (new project, rename, add pin, share) disables its save button while the request runs and closes when it succeeds, so pressing save twice cannot create two items; on an error it stays open and shows the error. The New project dialog is opened from the shell and stays mounted when the route changes, so it closes itself on success.
- Deleting a pin asks first ("Delete Gorliz?", and says that its connection goes with it); deleting a connection does not. Both can be undone for about 8 seconds with "Undo" in the message bar: it puts back what was deleted with the same ids (the pin, then the connection it had). A pin can be deleted when it has no connection or exactly one, and then its connection is deleted with it; a connecting pin (two or more connections) must be freed first, by deleting its connections until one is left.
- Read-only (shared link, or a project where the user is a viewer): no "Add pin", no menu, no handle, no chip, no popovers; flags and lines can be selected.
- Loading: the project is loading: a spinner (the map code is loaded then, not with the sign-in or the list). Error: the message and a link back to the list; a missing project says "This project was not found.". A failed edit shows its message in the message bar, which can be dismissed and goes away by itself.

### 4. Add pin (dialog)

```
+------------------------------+
| Add pin                      |
| Search city                  |
| [ Search city...           ] |
| Near the point you tapped    |
| [ Use this point           ] |
| [ Bilbao, Basque Country,  ] |
| [   Spain (ES) (0.8 km)    ] |
| [ Getxo, ... (7.1 km)      ] |
| [ Barakaldo, ... (9.2 km)  ] |
|   2 more cities              |
|                     [Cancel] |
+------------------------------+
```

- Search starts at 2 characters (shorter input shows "Type at least 2 characters."), debounced by 200 ms, and calls `GET /geo/cities`. While it runs "Searching..." is shown. Results show "name, region, country in words (code)", for example "Bilbao, Basque Country, Spain (ES)" in the language of the app.
- Opened by a map tap, "Use this point" comes first and has the focus (the search field does not take it: on a phone the keyboard would cover the list); then at most the three nearest cities with their distance, and a control "N more cities" ("Show fewer" when open). While the cities load "Looking for cities nearby..." is shown and nothing above it moves; with none near, "There is no city near this point." is shown and the point is still offered (ocean, desert).
- "Use this point" opens a second step, "Pin without a city", where the user must type a label (1 to 120 characters): the pin is named by it and no country is stored (nothing is guessed). The "Add pin" button is disabled with the hint "Type a label to add the pin." while the label is empty or only spaces; "Back" returns to the list, Enter saves when the label is valid.
- Picking a city, or saving the label, places the pin, closes the dialog and selects the new pin (the camera moves to it if it is off screen); it can then be connected with its handle. A city keeps its own country; "Use this point" never has one, even next to a city.
- Adding from "+ Add pin" has no tapped point, so it has only the city search, and the field has the cursor.
```
+------------------------------+
| Pin without a city           |
| There is no city here. Give  |
| the spot a label of your own;|
| no country is stored for it. |
| Label                        |
| [ e.g. Camp by the lake    ] |
| Type a label to add the pin. |
|                [Back] [Add pin]|
+------------------------------+
```

- Empty: "No city found. Try another spelling.". Error: the message inside the dialog; buttons stay.
- The form is a bottom sheet under 640px and a centred dialog from 640px (decided 2026-12-04; the shared `Dialog` component already works this way). A tap on the map first shows an "Add pin here" chip; the form opens only when the chip is chosen.

### 5. Share dialog

- Reached from the project menu (list card or project map), owner only.
- Not shared yet: a single "Create link" button (`PUT /projects/{id}/share`).
- Shared: a read-only field with the link, "Copy" (changes to "Copied") and "Stop sharing". "Stop sharing" confirms ("The old link will stop working."), then revokes. Old links show the "link no longer available" page.
- Loading: "Loading...". Error: the message under the buttons.

### 6. Shared view (`/s/{token}`)

- No sign-in. The project map in read-only mode under a banner "Shared project, read only" with a clone button.
- Signed out: the button reads "Sign in to clone". It remembers the link, goes through the portal sign-in, and on return the clone runs and the copy opens.
- Signed in: "Clone to my projects" clones and opens the copy; a "Projects" button goes to the list. A clone error shows "Could not clone the project." next to the button.
- Loading: "Loading...". Error: the message and "Try again". Invalid or revoked token: "This link is no longer available." and an "Open Pin-map" button.
- No shell frame, also when signed in (see Open points).

### 7. Anonymous map (`/map`)

- The map on our own tiles with a "Back" button to sign in. A tap lists the cities near the point (the popup is temporary, for testing, as the web spec says).
- Loading, empty and error are inside the popup: nearby cities, "No city within N km", or "Not available: reason".

### 8. Settings (`/settings`)

- Sections: Account (name, "Sign out"), Language (en, ru, uk), Account data, About (app version, server version, licence). A "Back to projects" link on top.
- Account data: "Export my data" (it shows "Preparing..." and ignores a second press while it works) downloads one JSON file with the profile, settings, projects (with colour), pins and connections (`GET /me/export`; the file has the name the server gives). "Delete account" (in the danger colour) asks "Delete account?" and says that the account, the projects and pins and the share links are deleted for good, that it cannot be undone, and that the data can be exported first; its button reads "Delete account"; on confirmation it deletes (`DELETE /me`) and shows the sign-in screen. An error keeps the dialog open with the reason; an export error shows under the button.
- Loading: the Language section appears when the settings load. Error: the message in place of the section; the language change error shows under the selector. Sign-out failure: "Could not sign out. Please try again."
- Server version unavailable shows "Unavailable".
- About also links to the source code (`github.com/davydov-vyacheslav/javanix-pinmap`) next to the licence: the AGPL asks that users of the app over the network are told where its source is.

### 9. Session ended

If a request returns 401 during a session, the app treats the user as signed out and shows Sign in with the message "Your session has ended. Please sign in again." (a visitor who simply arrives sees no such message).

## Accessibility

- All icon buttons have labels; the map has a label as an application region.
- Known gap (as in `service-skills`, tree-ui): the map canvas has no keyboard or screen-reader path, and the pin list that was one is gone. Adding a pin works with the keyboard through "+ Add pin" and the city search, but connecting pins and deleting them is possible only on the map (drag, right click, long press, and the Delete key for a selected item that was picked with the pointer). A list alternative is the way to close it later.
- Menus and popovers move focus in, close on Escape and on a press outside, and the context menu works with the arrow keys, Home, End, Enter and Space. A disabled menu item stays focusable so that its hint is read.
- Dialogs, and every confirmation (they are the same component), make the rest of the page inert so that focus cannot leave, close on Escape and return focus to the trigger.
- A message that explains a refusal (Delete on a connecting pin) is a status; an error is an alert.
- Menus and popovers stay inside the screen on every width (the account menu is placed from the button and clamped to the viewport).
- Respect `prefers-reduced-motion` (no fit animation) and `prefers-color-scheme` (for the page, not the map).
- Contrast of at least 4.5:1 for text. The project colours are never the only signal: a project has its name next to its dot, and a connection has its mode icon.

## Open points

For the owner to decide. Each names a deviation between this design, the spec or the principles, and what is built. Decided on 2026-12-04 and no longer open: the country of a pin on a spot without a city (a typed label, no country: change `pin-graph`).

1. Language is changed only in Settings and in the phone menu, not in the header. Proposal: leave as is; the header language switch is not in the shell.
2. The mode icon on a thread is the only visible sign of the mode; at low zoom icons of close threads overlap. Proposal: keep, and hide the icon of a thread shorter than the icon on screen if it proves a problem.
3. Colours are assigned by the server in turn; two projects can share a colour once there are more than eight. Proposal: keep.
4. The map style is light only, while the page follows the OS dark theme. Proposal: a dark map style later, with its own shades of the palette.
5. (Done) The projects list marks shared projects with a "Shared" badge: `Project.shared` is in the contract, set by the sharing module together with the link and carried by the list, the read, the shared read, the clone response and the export. Still open from this point: the card shows the date and time of the last edit, not "edited 2d ago"; proposal: a relative date.
6. The shared view has no shell, even for a signed-in user, and the unavailable page says "Open Pin-map" which goes to sign in or the list. Proposal: keep for the anonymous visitor; give a signed-in visitor the shell.
7. Deleting a project is final after the confirm. A pin and a connection can be undone for 8 seconds (the pin and its connection are put back with the same ids).
8. One map with all projects at once (every thread in its colour) is the reason for per-project colours and is not built. Later.
9. Pins that stand almost on one spot at a low zoom (Barcelona, Arenys and Cadaqués at the fit zoom) overlap, and a click picks the top flag. The user zooms in to pick the one under it. Proposal: keep; a list of the pins near the click would be the alternative.
10. The connect handle, the long press, the menus and the sheets are checked in a headless browser (touch emulation, 360 and 390 px wide, light and dark) but not on a real phone: the long press and the drag on iOS Safari, the keyboard over the Add pin form, and the safe areas of a notch need a check on real devices.
11. The map labels follow the language of the app when the map opens; changing the language while a map is open applies at the next map (and the zoom buttons change at once). Place names come from the tiles (`name:ru`, `name:uk`, `name:en`) and fall back to the local name where the tiles do not carry the language.
12. The map has no keyboard path to pins and connections (see Accessibility). `service-skills` has a keyboard navigation for its map (`mapNav.ts`) that could be reused to close the gap.

## Next phase: offline

Not in phase 1. Everything below is kept for the offline phase and must be re-checked against the then-current spec.

- Installable PWA: web manifest and service worker, add to home screen.
- Offline is normal, not an error: never block an edit on the network. Every edit appears at once and is queued in IndexedDB with client-generated ids; queued writes are replayed in order on reconnect. The projects list and every opened project are readable offline.
- Sync indicator in the header and project bar:

| State | Icon and text | Behaviour |
|---|---|---|
| Synced | check, "Synced" | |
| Pending | spinner, "N changes pending" | tap shows the queue |
| Offline | cloud-off, "Offline" | banner on first transition, then only the icon |
| Error | warning, "Sync failed. Retrying" | exponential backoff, manual "Retry" |

- Offline city index: downloaded after the first sign-in, refreshed by `ETag`; Add pin searches it without a connection.
- Map tiles viewed before are cached. Whether to download the whole low-zoom PMTiles archive is undecided; it depends on the archive size.
- Creating or revoking a share link and cloning a shared project need a connection; their buttons are disabled with "Connect to share".
- The 8 second Undo of a delete (phase 1) must hold the delete back before it is queued, so that an undone delete never reaches the server.
- Offline states of every screen (empty, loading, error) are designed with the phase.
- Out of scope until later: photos, text reviews and accommodation on pins (space is reserved in pin details).
