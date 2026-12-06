# First-time workshop walkthrough

An independent agent used the local app as a simulated 15-year-old new to 3D printing. It inspected the existing inventory without saving. This is a usability walkthrough, not research with a real teenager.

| What the agent ran into | What changed |
| --- | --- |
| The picker mixed an implicit Workshop default with short names like “1” and “2.” It was hard to tell what was already in the app and what the user had entered. | The default is labeled, saved places stay intact, and the storage workspace explains how and when to nest locations. Spools can be filtered by location. |
| The location manager did not explain where a new place would go, and the spool form had no way to make or rename a place. | “Inside (optional)” describes nesting. The editor can add and select a place without resetting the draft. Renaming and removal are available there too. |
| Photo, barcode, manual entry, and import were discoverable but competed with navigation. | The sidebar separates destinations; Add spool groups intake methods and the empty state starts with the spool label. |
| Brand, material, diameter, quantity, and weights compete for attention on the first form. | The editor now starts with label guidance and calls the two weights “Left on spool” and “When new.” The advanced options still deserve a separate newcomer test. |
| Printer setup was easy to find and only needed a name. | That flow remains intact under Printers. |

The independent walkthrough did not exercise hardware, complete an import, or write to the inventory. A separate phone-width Chrome run checked navigation, inline creation and rename, and saving the preserved draft using mocked write responses. A Worker API test checks that a location with spools cannot be removed, including when the spools are in a sublocation.
