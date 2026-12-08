## ADDED Requirements

### Requirement: Sign-in backdrop
The sign-in page SHALL show behind its card a faded, read-only picture of the sample project: a side panel with project entries and a map with flags and threads, from a static fixture in the app (no request to the API). The picture SHALL be hidden from assistive technology and from focus, loaded after the first paint, and omitted when the user prefers reduced transparency. The page SHALL NOT link to the anonymous map.

#### Scenario: Backdrop
- WHEN a visitor without a session opens the app
- THEN the card sits over a faded side panel and map of the sample project and no request goes to the API for it

#### Scenario: No map link
- WHEN a visitor opens the sign-in page
- THEN there is no "Open the map" link

### Requirement: Clusters of flags
Flags that are close to each other on the screen SHALL be drawn as one circle in the colour of the project with the number of flags in it; zooming in splits it, and a press on it zooms in to where it splits. The selected flag SHALL never be inside a circle. While a thread is dragged from the handle no flag is clustered. A circle SHALL NOT start a connection. Threads of existing connections SHALL be drawn between the real places whether or not their flags are clustered.

#### Scenario: Zoomed out
- WHEN a project has pins in several cities of one country and the map shows the whole country
- THEN the near ones are one circle with their number

#### Scenario: Press on a circle
- WHEN the user presses a circle
- THEN the map zooms in to where it splits

#### Scenario: Threads
- WHEN two connected pins are inside different circles
- THEN the thread between their places is still drawn

#### Scenario: Selected pin
- WHEN a pin is selected
- THEN its flag and name are drawn on their own

### Requirement: Fit control
The project map SHALL have a clearly visible "Fit to project" button in the map's control column next to the zoom buttons (not in the top bar). It SHALL have an accessible name and, for a project without pins, SHALL do nothing.

#### Scenario: Fit
- WHEN the user presses it
- THEN the map shows all the pins of the project

### Requirement: Project actions in the header
Where the shell shows its side navigation, the header of the shell SHALL show the name of the open project as a button that opens a drop-down list right under it with the project's actions: Rename, Colour, Duplicate, Share and Delete (Duplicate acts at once, the others open a small dialog). Deleting the open project SHALL leave to another project or to the empty state. The side navigation SHALL be the widgets side navigation: no "Projects" entry; one entry per project with its colour dot; "New project" and Settings stay.

#### Scenario: Menu
- WHEN the user presses the name of the open project in the header
- THEN Rename, Colour, Duplicate, Share and Delete are offered

#### Scenario: Delete the open project
- WHEN the user deletes the project that is open and confirms
- THEN another project opens, or the empty state with "New project" when there is none

### Requirement: Collapsed navigation names
In the collapsed side navigation every project entry SHALL show its name in a tooltip on hover and on keyboard focus, painted above the map, and SHALL keep its accessible name.

#### Scenario: Tooltip
- WHEN the user hovers the dot of a project in the collapsed navigation
- THEN a tooltip with the project name appears

### Requirement: Connect to a listed pin
"Connect to…" SHALL open a dialog with a search field and the list of the pins that can take the connection (not the pin itself, not a pin it is already connected to), narrowed as the user types by name or country. Choosing a pin SHALL open the transport choice for the two pins; Escape or Cancel changes nothing. The map is not used to choose the other end.

#### Scenario: Choose from the list
- WHEN the user opens the menu of Gorliz, chooses "Connect to…", types "cad", picks Cadaqués and chooses "Car"
- THEN a car connection between Gorliz and Cadaqués exists

#### Scenario: Cancel
- WHEN the user closes the list
- THEN nothing is created

#### Scenario: Nothing to connect to
- WHEN a pin is already connected to every other pin
- THEN "Connect to…" is disabled and says why

### Requirement: Site icon
The page SHALL have an icon for the browser tab (`/icon.svg`, the same file the portal app switcher shows), served without a session; it is a dark tile with the glyph in the accent colour, so it looks the same in both schemes.

#### Scenario: Tab
- WHEN any page of the app is open
- THEN the tab shows the Pin-map icon

## MODIFIED Requirements

### Requirement: Connect without dragging
The context menu of a pin, and a press on an already selected pin, SHALL offer "Connect to…", which opens the list of pins described in "Connect to a listed pin". The drag from the handle stays.

#### Scenario: Connect from the list
- WHEN the user opens the menu of Gorliz, chooses "Connect to…", picks Cadaqués and chooses "Car"
- THEN a car connection between Gorliz and Cadaqués exists

### Requirement: Viewing a connection
Pressing a connection SHALL open a small read-only card that names the two pins it joins ("Budapest - Helsinki") and shows its current transport mode. The card SHALL NOT change the mode and SHALL NOT offer deleting: the mode is changed only in the context menu (secondary click, long press, Enter on the selected connection), which also deletes. Escape or a tap elsewhere closes the card. The mode choice that opens after a drag SHALL name the two pins as well.

#### Scenario: Names of the ends
- WHEN the user presses the connection between Budapest and Helsinki
- THEN the card reads "Budapest - Helsinki" and shows the current mode

#### Scenario: A press does not change the mode
- WHEN the card of a connection is open
- THEN it has no mode choice, no Delete and no Disconnect item

#### Scenario: Change the mode
- WHEN the user right-clicks the connection, opens "Transport" and chooses "Bus"
- THEN the mode is saved at once and the icon on the line changes

#### Scenario: New connection
- WHEN the mode choice opens after a drag
- THEN it names the two pins

### Requirement: Connect by dragging
A flag of the project SHALL be the start of a connection: pressing a flag with the mouse and dragging it SHALL draw a line from it that follows the pointer, as a task is dragged to another in the skills map; there is no separate handle. On a touch screen holding a finger on a flag for about 0.4 s SHALL arm the line (the device vibrates where it can) and dragging then draws it, while a swipe that starts before the hold is over still pans the map; holding longer without moving SHALL open the menu of the flag instead. While the line is drawn the flags that can accept the connection SHALL be highlighted and the others not, and no flag is clustered. Releasing on a valid flag SHALL open a small popover with the four transport modes; choosing one SHALL create the connection. Connections have no direction. Any other pin of the project is a valid target unless it is already connected to the dragged-from pin; a pin may have any number of connections and closing a loop is allowed. A press on a flag without movement SHALL still select it; a right click (or ctrl-click) SHALL open its menu. Escape, releasing elsewhere, losing the pointer (the window loses focus, the pointer is cancelled or released outside the window) SHALL cancel, remove the line and change nothing. A viewer of a shared link cannot draw it.

#### Scenario: Connect
- WHEN the user drags from the flag of Bilbao to the flag of Gorliz and chooses "Train"
- THEN a train connection between Bilbao and Gorliz exists and is shown

#### Scenario: Click selects
- WHEN the user presses a flag and releases it without moving
- THEN the flag is selected and no line is drawn

#### Scenario: Any pin
- WHEN the user drags from Gorliz, which already has a connection, to Cadaqués, which has one too
- THEN both are valid and the connection is created

#### Scenario: Closing a loop
- WHEN the user connects Cadaqués to Budapest, which closes a loop
- THEN the connection is created

#### Scenario: Invalid target
- WHEN the user drags from Budapest and hovers a flag that is already connected to Budapest, or Budapest itself
- THEN that flag is not highlighted and a release on it changes nothing

#### Scenario: Cancel
- WHEN the user presses Escape during the drag, or after the drop before choosing a mode
- THEN no connection is created

#### Scenario: Pointer lost
- WHEN the pointer is released outside the window or the drag is interrupted
- THEN the line is gone and nothing is created

#### Scenario: Touch
- WHEN the user holds a finger on a flag and then drags it to another flag
- THEN the line is drawn and the connection is made as with the mouse

#### Scenario: Panning
- WHEN the user drags the map away from any flag
- THEN the map pans

### Requirement: The connect handle stays reachable
A one-time hint SHALL explain dragging from a flag the first time a pin is selected, and long press (touch and hold) the first time a connection is selected on a touch screen.

#### Scenario: Hint
- WHEN the owner selects a pin for the first time
- THEN a hint explains how to connect it, and it does not appear again after it is dismissed

### Requirement: No side panel on the project screen
The project screen SHALL have no pin list and no pin details panel. Adding a pin, connecting and deleting SHALL be done on the map. Where the side navigation is shown, the project screen SHALL have no top bar: the project name and its "…" menu are in the side navigation. Below that width the top bar SHALL carry the way back to the projects, the project name and the project menu (Rename, Colour, Duplicate, Share and Delete project). A read-only shared view keeps its name bar.

#### Scenario: With the side navigation
- WHEN a project is open at the width of the shell
- THEN the map has no top bar with back, name or "…"

#### Scenario: On a phone
- WHEN a project is open below the shell width
- THEN the top bar shows the way back, the name and the project menu

### Requirement: Projects in the side navigation
From the width where the shell shows its side navigation, the projects of the user SHALL be listed there, each with a dot in its colour, the open project highlighted, and "New project" after the list; `/` SHALL open the last open project (or the first), or the empty state when there is none. Below that width the projects screen `/` lists them.

#### Scenario: Switch project
- WHEN the user picks another project in the side navigation
- THEN its map opens and the first one is no longer highlighted

### Requirement: Shared badge
The projects list SHALL mark a shared project with a small "Shared" badge that carries a text label (not colour alone), and so SHALL the side navigation where it lists projects (the widgets' badge on the entry, and on the dot in the collapsed navigation; the word "Shared" is spoken to assistive technology, not written in the entry). The badge SHALL follow the `shared` field of the project, so after the owner creates or revokes the share link the list SHALL show the new state without a reload.

#### Scenario: Shared project in the side navigation
- WHEN a project has an active share link
- THEN its entry in the side navigation shows the "Shared" badge
