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
    calibrated_step(1.0, GAP)
}

// The field of view stays fixed. The projected monitor width is 1 / distance.
// Measure the gap from the edge of the view to the next monitor's nearest
// edge, so a more distant monitor never exposes its neighbour at rest.
#[no_mangle]
pub extern "C" fn calibrated_step(distance: f64, gap: f64) -> f64 {
    let half_width = 0.5 / focal_ratio();
    let view = half_width.atan().to_degrees();
    let panel = (half_width / distance.clamp(1.0, 1.5)).atan().to_degrees();
    view + panel + gap.clamp(1.0, 12.0)
}

// Accessible one-monitor stops with a short throw on a trackpad.
#[no_mangle]
pub extern "C" fn drag_yaw(initial: f64, delta_widths: f64) -> f64 {
    calibrated_drag(initial, delta_widths, 1.0, GAP)
}

#[no_mangle]
pub extern "C" fn calibrated_drag(initial: f64, delta_widths: f64, distance: f64, gap: f64) -> f64 {
    let step = calibrated_step(distance, gap);
    (initial - delta_widths * step / 0.58).clamp(-step, step)
}

#[no_mangle]
pub extern "C" fn nearest(yaw: f64) -> i32 {
    calibrated_nearest(yaw, 1.0, GAP)
}

#[no_mangle]
pub extern "C" fn calibrated_nearest(yaw: f64, distance: f64, gap: f64) -> i32 {
    (yaw / calibrated_step(distance, gap)).round().clamp(-1., 1.) as i32 + 1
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
    fn calibration_keeps_neighbours_outside_the_view() {
        let view = (0.5 / focal_ratio()).atan().to_degrees();
        assert_eq!(calibrated_step(1.0, 2.0), 2.0 * view + 2.0);
        assert_eq!(calibrated_step(0.6, -5.0), calibrated_step(1.0, 1.0));
        assert_eq!(calibrated_step(2.1, 20.0), calibrated_step(1.5, 12.0));
        for distance in [1.0, 1.1, 1.25, 1.5] {
            let panel = (0.5 / (distance * focal_ratio())).atan().to_degrees();
            for gap in [1.0, 2.0, 7.0, 12.0] {
                let step = calibrated_step(distance, gap);
                assert!((step - panel - view - gap).abs() < 1e-10);
                assert!(step - 2.0 * panel > 0.0);
                let nearest_edge = (step - panel).to_radians().tan() * focal_ratio();
                assert!(nearest_edge > 0.5);
            }
        }
    }
    #[test]
    fn calibrated_drag_snaps_at_half_a_stop_and_clamps_at_ends() {
        for (distance, gap) in [(1.0, 2.0), (1.2, 8.0), (1.5, 1.0), (1.5, 12.0)] {
            let step = calibrated_step(distance, gap);
            let drag = |start, dx| calibrated_drag(start, dx, distance, gap);
            let slot = |yaw| calibrated_nearest(yaw, distance, gap);
            for direction in [-1.0, 1.0] {
                let end = direction * step;
                assert!((drag(0.0, -direction * 0.58) - end).abs() < 1e-10);
                assert_eq!(drag(end, -direction), end);
                assert_eq!(slot(drag(0.0, -direction * 0.28)), 1);
                assert_eq!(slot(drag(0.0, -direction * 0.30)), slot(end));
                assert_eq!(slot(drag(end, direction * 0.58)), 1);
            }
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
