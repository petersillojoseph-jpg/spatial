// Projection and transient layout for a single 16:9 glasses viewport.
// f64 CSS pixel coordinates are independent of the display's device pixel ratio.
// The Mac supplies a synthetic yaw. This module never reads a sensor.
const DIAGONAL: f64 = 50.0;
const ASPECT: f64 = 16.0 / 9.0;
const GAP: f64 = 2.0;

#[no_mangle]
pub extern "C" fn focal_ratio() -> f64 {
    ASPECT.hypot(1.0) / (2.0 * ASPECT * (DIAGONAL / 2.0).to_radians().tan())
}

#[no_mangle]
pub extern "C" fn step_degrees() -> f64 {
    2.0 * (0.5 / focal_ratio()).atan().to_degrees() + GAP
}

// Accessible one-monitor stops with a short throw on a trackpad.
#[no_mangle]
pub extern "C" fn drag_yaw(initial: f64, delta_widths: f64) -> f64 {
    let step = step_degrees();
    (initial - delta_widths * step / 0.58).clamp(-step, step)
}

#[no_mangle]
pub extern "C" fn nearest(yaw: f64) -> i32 {
    (yaw / step_degrees()).round().clamp(-1., 1.) as i32 + 1
}

#[no_mangle]
pub extern "C" fn scale_for(reveal: f64, roomy: i32) -> f64 {
    1.0 - reveal.clamp(0., 1.) * if roomy == 0 { 0.10 } else { 0.20 }
}

// A timeline for the silent Mac rehearsal. Input is seconds since activation.
// 0..3 maps to listening, thinking, speaking and muted. No sampled audio.
#[no_mangle]
pub extern "C" fn energy(state: i32, t: f64) -> f64 {
    let syllable = (t * 13.3).sin() * 0.16 + (t * 7.2).sin() * 0.22 + (t * 29.).cos() * 0.07;
    match state {
        0 => 0.09 + (0.48 + syllable) * 0.26,
        2 => (0.59 + syllable) * (0.74 + 0.26 * (t * 3.7).cos()),
        _ => 0.0,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn projected_diagonal_and_stops() {
        let f = focal_ratio();
        assert!((2.0 * (0.5f64.hypot(0.5 / ASPECT) / f).atan().to_degrees() - 50.).abs() < 1e-7);
        assert!((step_degrees() - 46.236).abs() < 0.001);
        for (dx, slot) in [(1., 0), (0., 1), (-0.5, 2)] {
            assert_eq!(nearest(drag_yaw(0., dx)), slot);
        }
    }
    #[test]
    fn dock_fit() {
        assert_eq!(scale_for(-1., 1), 1.);
        assert_eq!(1920. * scale_for(1., 0), 1728.);
        assert_eq!(1080. * scale_for(1., 1), 864.);
        for i in 0..1000 {
            for s in 0..4 {
                assert!((0.0..=1.0).contains(&energy(s, i as f64 / 20.)));
            }
        }
    }
}
