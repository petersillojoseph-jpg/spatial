# Wrist controls

Shift W simulates turning a wrist. Choose left or right, size, position, height, compact mode and optional persistent time. The preview uses the browser clock. Battery and connection are simulated. Configure three shortcuts from audio, lighting, notifications, displays, assistant HUD, capture, Focus, workspace cycling and immersion. Click an action or close the inspector to simulate lowering the wrist.

The live hand is posed in view space. The panel is positioned near it with a short scale-in. The control is not registered to a tracked bone. A native implementation should attach to the wrist joint, orient toward the eye after sustained palm alignment and use a looser exit threshold. Start trials with 250 ms dwell and 15° hysteresis. Cancel on loss, typing, grabs or an active two-hand interaction. Time-only mode must never obscure desk contact.

Verify sleeve occlusion, both wrists, touch target spacing, pass-through of accidental movement, clock localisation and real battery refresh before shipping.
