# Shared contract proposal

No production protocol or generated bindings exist yet. The bridge owns access to sources. The headset owns spatial layout. Negotiate a common major version and reject unknown privileged commands. Keep secrets out of preset files.

| Record | Required fields and semantics |
| --- | --- |
| Hello | Supported protocol versions, codecs, max dimensions and track count, optional features. Capability discovery conveys no permissions. |
| Session | Fresh opaque session ID, authenticated peer binding, expiry, granted scopes and epoch. Invalidate previous epochs on revoke. |
| Source | Stable source ID for this session, track ID, revision, approved extent, crop, scale, rotation, cursor mode and audio presence. Changes advance the revision. |
| Surface | Local UUID, optional source binding, anchor-relative position in metres, unit quaternion, dimensions, curvature, orientation, visibility and layout lock. |
| Focus | Explicit active surface and source revision, new focus generation and acknowledged input authority. |
| Input | Session epoch, generation, source ID, sequence, type and bounded payload. Normalised UV starts at top left. Invert crop and orientation exactly once. Never accept arbitrary command text. |
| Workspace | Schema version, local anchor alias, surfaces, desk bounds, keyboard and pad transforms, dock pins, tool pages and environment preference. Re-resolve every permission on restore. |
| Status | Media health, grant changes, action acknowledgements, failure category and retry hint. Avoid user content. |

Use reliable ordered events for grants, key transitions, buttons, releases and focus. Keep only recent absolute pointer positions and discard stale samples. On revision mismatch stop routing, release held inputs and request updated geometry. Apply reconnect with a new epoch and no replay of queued commands.

Before shipping, exercise serializer fixtures in C# and Rust for missing fields, unsupported versions, invalid coordinates, duplicate sequences, stale epochs, rotation round trips and moved anchors. No real user data in fixtures.
