# Air drawing

Select **Air drawing**. Choose Plane for a view-relative overlay, Whiteboard or Diagram for a pale backing, Display for monitor coordinates, or Freehand for world-space samples. In Freehand, scroll during a stroke to change reach, then close tools and look around. A held pointer substitutes for the extended index finger.

Pen and translucent highlighter accept colour and thickness. Drag between endpoints for lines, rectangles or arrows. Circle uses the first point as centre. Eraser removes a touched stroke. Undo, redo, clear, rescale, translate and export stroke JSON without editing desktop textures. Snapshots persist completed strokes. Exported JSON contains local geometry, not remote application data.

The [controller](../prototype/threejs/src/studio.js) filters near-duplicate samples, preserves world points or display UVs and reprojects them. [The overlay](../prototype/threejs/src/overlay.js) draws rounded paths. Display bindings currently use surface slots, so source reordering can change which content is underneath. Occlusion, tracking jitter, physical index detection, stable IDs and automatic shape recognition remain open. Production should use distance and confidence gates, bounded simplification, pressure-independent ribbons, separate buffers per anchor and a stroke budget.

Test diagonal contact, gaps, crossed hands, motion during drawing, undo after clear, tracking loss, disabled drawing mode and several minutes of continuous ink. Measure point count, draw time and allocation growth.
