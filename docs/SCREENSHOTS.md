# Spatial screenshots

Shift P opens a dedicated capture panel. Select the current workspace, an adjustable camera, the selected display, a model or the wider layout. Configure horizontal position, distance, yaw and pitch for Custom camera. Exclude individual displays, set a delay up to five seconds and capture. Inspect the preview before saving a local PNG or clicking Copy PNG. Cancel a pending timer from the panel.

The renderer reconstructs virtual layers without notification cards, clipboard data, assistant HUD or temporary tool controls. The selected display exports a desktop texture. The model path uses a transparent 1280² render target, omits the reference grid and frames the current asset. Whole layout is a wider camera, without a guarantee that extreme manual placements fit. The original Quick Actions camera remains a separate immediate canvas export. Use the dedicated panel when exclusions matter.

No webcam or headset camera data is accessed. [Meta's Passthrough Camera API overview](https://developers.meta.com/horizon/documentation/unity/unity-pca-overview/) distinguishes direct camera access for computer vision from POV media projection. Neither establishes unrestricted capture rights. Keep virtual-only capture as the default. Verify platform policy, consent, secure layers and pause behaviour independently on the actual headset. Opening a Linux save directory requires an authorised host adapter.

Test cancellation, hidden screens and reflected layers, background alpha, ignored copy permission, resolution, storage failure and custom framing. Never infer permission to record continuously.
