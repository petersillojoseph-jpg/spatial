// Embed only the simulator's runtime files. Never serve a directory from
// disk or include local settings, models, snapshots or browser exports.
use axum::{
    extract::Path,
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};

pub async fn serve(Path(path): Path<String>) -> Response {
    macro_rules! bundled {
        ($($file:literal),+ $(,)?) => {
            match path.as_str() {
                $($file => &include_bytes!(concat!("../../prototype/threejs/", $file))[..],)+
                _ => return StatusCode::NOT_FOUND.into_response(),
            }
        };
    }
    let bytes = bundled!(
        "animations/expansion.js",
        "animations/hands.js",
        "animations/score.js",
        "assets/hands-LICENSE",
        "assets/icons-LICENSE",
        "assets/icons.json",
        "assets/left.glb",
        "assets/right.glb",
        "assets/three/LICENSE",
        "assets/three/geometries/RoundedBoxGeometry.js",
        "assets/three/loaders/GLTFLoader.js",
        "assets/three/loaders/OBJLoader.js",
        "assets/three/loaders/STLLoader.js",
        "assets/three/three.core.js",
        "assets/three/three.module.js",
        "assets/three/utils/BufferGeometryUtils.js",
        "assets/three/utils/SkeletonUtils.js",
        "assets/wood.jpg",
        "environments/earth.jpg",
        "environments/lago_disola.jpg",
        "environments/ninomaru_teien.jpg",
        "environments/room.js",
        "environments/shanghai_bund.jpg",
        "environments/treetop_balcony.jpg",
        "environments/worlds.js",
        "environments/atmosphere.js",
        "src/worldPicker.js",
        "environments/lake.glb",
        "environments/lake.jpg",
        "environments/city.glb",
        "environments/city.jpg",
        "environments/garden.glb",
        "environments/garden.jpg",
        "environments/reef.glb",
        "environments/reef.jpg",
        "environments/orbit.glb",
        "environments/orbit.jpg",
        "index.html",
        "shaders/glass.js",
        "shaders/world.js",
        "src/acoustics.js",
        "src/actions.js",
        "src/assistant.js",
        "src/bloodOrb.js",
        "src/orb.wasm",
        "src/space.js",
        "src/ink.js",
        "src/roomTools.js",
        "src/workspace.wasm",
        "src/audio.js",
        "src/desktop.js",
        "src/hands.js",
        "src/index.js",
        "src/inspection.js",
        "src/model.js",
        "src/overlay.js",
        "src/paint.js",
        "src/panels.js",
        "src/studio.js",
        "src/style.css",
        "src/sweep.js",
        "src/unfold.js",
        "src/view.js",
    );
    let mime = match path.rsplit('.').next() {
        Some("wasm") => "application/wasm",
        Some("js") => "text/javascript",
        Some("html") => "text/html; charset=utf-8",
        Some("css") => "text/css",
        Some("json") => "application/json",
        Some("glb") => "model/gltf-binary",
        Some("jpg") => "image/jpeg",
        _ => "text/plain",
    };
    ([
        (header::CONTENT_TYPE, mime),
        (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
        (header::CONTENT_SECURITY_POLICY, "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self' blob: data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"),
    ], bytes).into_response()
}
