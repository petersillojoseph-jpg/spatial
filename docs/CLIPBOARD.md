# Local spatial clipboard

The browser starts with fictional examples for text, image, model, link and document references. Search by label or group. Use **Keep selection** for explicitly entered text. Place a card, drag it, pin it, or send a short text/link selection to simulated Notes. The model example opens the viewer. Other non-text examples are metadata cards. Native file or document transfer remains planned.

Storage is local to this origin. Limit the list to 40 entries. Unpinned items expire after the configured 1–30 days. Pinning prevents age expiry. Private mode keeps new items in memory and excludes them from palette results. Disabling persistence clears the stored list. Delete an entry or clear all after confirmation. Historical layouts store only a reference and coordinates. Deleted content must not reappear through history.

The browser does not monitor the system clipboard. The explicit text field uses basic sensitive-value heuristics that cannot reliably detect secrets. Do not enter personal data. Clipboard content never goes to Jarvis automatically. The capture panel's Copy PNG command writes only following a user click.

For Wayland, investigate [the XDG Clipboard portal](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.Clipboard.html) with an authorised RemoteDesktop session. Negotiate MIME offers, read only the selected type, bound bytes, sanitise rich text and use scoped file handles. Honour password-manager hints. Fall back to explicit paste or file selection on unsupported backends. Verify denial, lost ownership, expiry, lock, cleared history and revoked file references.
