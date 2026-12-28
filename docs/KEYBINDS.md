# Keyboard and pointer controls

Open **Tools → Key bindings** to filter and edit Shift combinations. Select a binding and press Shift with an unused letter. A conflict leaves the old binding intact. Reset restores the defaults. Mappings and practice results belong to the current browser origin.

| Default | Effect |
| --- | --- |
| Ctrl K or ⌘ K | Search commands. Arrow keys navigate. Enter accepts. Escape dismisses. |
| Shift F / Shift D | Toggle Focus / add a display |
| Shift M / Shift L | Model viewer / magnification |
| Shift B / Shift C | Air drawing / clipboard |
| Shift W / Shift H | Wrist / layout history |
| Shift T / Shift P | Practice / screenshots |
| 1–4 | Development, School, Design, Gaming |
| K / D / Q | Desk Mode, dock, Quick Actions |
| G / F1–F5 | Original gesture editor and five simulations |
| N / J | Example notification / silent HUD |
| H / Escape / Space | Hide controls / restore and dismiss / toggle playback |
| Drag / Shift-drag / Alt-drag / scroll | Move, resize, turn or adjust distance over a display |

Text entry in Desk Mode takes priority over letter shortcuts. Use the menus when a system shortcut takes precedence. In the Focus lesson, key presses are consumed locally. See [the full interaction guide](../prototype/threejs/README.md#explore).

## Host discovery proposal

GNOME users can explicitly share selected keybinding settings through a supported adapter. Inspect only relevant GSettings schemas with permission. The [GlobalShortcuts portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.GlobalShortcuts.html) supports mediated binding requests. It does not imply a complete shortcut inventory across applications. Prefer documented app exports or manual entry. Store action, scope, modifiers, layout, provenance and conflicts. Preserve system reservations and test non-US keyboards.
