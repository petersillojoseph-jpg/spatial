# Model viewer

Choose **Model viewer** to inspect the six-part prime lens. A grid establishes scale. Drag to rotate, Shift-drag to translate, scroll to scale and use Distance for depth. Free, desk and floor positions are virtual reference planes. Inspect mesh dimensions, choose a component, tint, toggle wireframe, separate parts and reset. Put away removes the visible model. To inspect the current asset again, reopen the panel.

### Local import

[The loader](../prototype/threejs/src/inspection.js) accepts one GLB, embedded glTF, geometry-only OBJ or STL. Files remain in memory. No remote dependency resolution. Reject unsupported types, absent resources, invalid bounds, more than 20 MiB, more than 700 meshes or over 1.5 million triangle indices or non-indexed vertex entries. These are preview limits. Some checks happen after parsing. Use trusted test files and add isolated decoding, texture budgets, timeouts and cancellation before opening untrusted production imports.

The prototype treats one scene unit as one metre. Actual size sets scale to one. Use a known reference for unitless OBJ/STL, and confirm glTF units and unapplied transforms at export. Dimensions are scaled local bounding extents before explosion. The current inspector uses a common separation axis. A single mesh cannot expose its internal parts. Reloading a custom model requires file selection again. Native plane anchoring, general assembly constraints and simultaneous arbitrary models remain future work.

### Blender and extraction

Select the desired objects, check scene units and transforms, retain meaningful part names, and use [Blender's glTF exporter](https://docs.blender.org/manual/en/latest/addons/import_export/scene_gltf2.html) with selected objects and GLB packaging. Check material conversion, then choose that file in the viewer. Validate with a metre reference, multiple named objects and a missing-texture fixture.

A future extension can export a temporary, consented selection and send a short-lived handle plus bounds, pivot and unit scale. During a pinch, associate the application selection with its display UV. On pull, resolve the handle, preview the asset at that point and blend to the tracked hand. Roll back on release failure. Video pixels do not expose geometry. The cinematic extraction uses [procedural sample geometry](../screenshots/expansion/viewer.png). No Blender extension is installed.
