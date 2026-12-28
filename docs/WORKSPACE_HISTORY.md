# Workspace history

Open Shift H. Use a descriptive name and Save snapshot. The newest entries include a miniature display layout. Restore, rename from the name field or delete. Retention applies on the next checkpoint and ranges from two to 25 snapshots. Automatic checkpoints compare serialised layout state after a quiet interval, skipping playback, practice, offline sessions and active drags.

[Snapshot version 2](../prototype/threejs/src/actions.js) saves poses, desk angles, size, display app identifiers, preset, Quick Actions layout, focus, environment, drawing data, model transform and a card ID. The local room-memory demo still has its own saved desk. History restores the virtual arrangement. It cannot recover unsaved desktop files, application memory, revoked permissions or an imported binary that has left the tab.

Custom geometry is restored only when its current asset identifier matches. A missing clipboard entry is skipped. Preserve the current session and text on restore. Future device work includes migrations, atomic rollback on malformed state, anchor verification, storage quotas and a clear option to erase all local history.
