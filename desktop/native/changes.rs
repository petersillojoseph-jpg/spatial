// Bounded Myers edit script over interned line IDs. Never receive source strings.
// Each cell is the farthest old-file line reached on one diagonal. A triangular
// history reconstructs individual edits with a fixed budget, even on rewrites.
#![cfg_attr(not(test), no_std)]

const LINES: usize = 8192;
const BUDGET: usize = 256;
const CELLS: usize = (BUDGET + 1) * (BUDGET + 2) / 2;

fn row(d: usize) -> usize {
    d * (d + 1) / 2
}

fn insertion(paths: &[u16], d: usize, j: usize) -> bool {
    j == 0 || (j < d && paths[row(d - 1) + j - 1] < paths[row(d - 1) + j])
}

fn script(a: &[u32], b: &[u32], paths: &mut [u16], out: &mut [u8]) -> Option<usize> {
    if a.len().abs_diff(b.len()) > BUDGET {
        return None;
    }
    for d in 0..=BUDGET {
        for j in 0..=d {
            let mut x = if d == 0 {
                0
            } else if insertion(paths, d, j) {
                paths[row(d - 1) + j] as usize
            } else {
                paths[row(d - 1) + j - 1] as usize + 1
            };
            let mut y = x + d - 2 * j;
            while x < a.len() && y < b.len() && a[x] == b[y] {
                x += 1;
                y += 1;
            }
            paths[row(d) + j] = x as u16;
            if x != a.len() || y != b.len() {
                continue;
            }
            let len = (a.len() + b.len() + d) / 2;
            let (mut index, mut k) = (len, j);
            for depth in (1..=d).rev() {
                let add = insertion(paths, depth, k);
                if !add {
                    k -= 1
                }
                let base = paths[row(depth - 1) + k] as usize;
                let same = x - base - usize::from(!add);
                out[index - same..index].fill(0);
                index -= same + 1;
                out[index] = if add { 1 } else { 2 };
                x = base;
            }
            out[..index].fill(0);
            return Some(len);
        }
    }
    None
}

#[cfg(not(test))]
#[panic_handler]
fn panic(_: &core::panic::PanicInfo) -> ! {
    core::arch::wasm32::unreachable()
}

// One private, single-threaded module instance per renderer. JS fills the
// contiguous input, calls compare synchronously and consumes the result.
static mut INPUT: [u32; 2 * LINES] = [0; 2 * LINES];
static mut TRACE: [u16; CELLS] = [0; CELLS];
static mut STEPS: [u8; 2 * LINES] = [0; 2 * LINES];
#[no_mangle]
pub extern "C" fn input() -> *mut u32 {
    (&raw mut INPUT).cast()
}
#[no_mangle]
pub extern "C" fn steps() -> *const u8 {
    (&raw const STEPS).cast()
}
#[no_mangle]
pub extern "C" fn capacity() -> usize {
    LINES
}
#[no_mangle]
pub extern "C" fn compare(n: usize, m: usize) -> i32 {
    if n > LINES || m > LINES {
        return -1;
    }
    unsafe {
        let data = &*(&raw const INPUT);
        script(
            &data[..n],
            &data[n..n + m],
            &mut *(&raw mut TRACE),
            &mut *(&raw mut STEPS),
        )
        .map_or(-1, |count| count as i32)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn preserves_both_texts() {
        let mut paths = [0; CELLS];
        let mut out = [0; 48];
        for a in 1u32..128 {
            for b in 1u32..128 {
                let bits = |x: u32| {
                    (0..x.ilog2())
                        .map(|i| (x >> i) & 1)
                        .collect::<std::vec::Vec<_>>()
                };
                let (x, y) = (bits(a), bits(b));
                let len = script(&x, &y, &mut paths, &mut out).unwrap();
                let (mut i, mut j) = (0, 0);
                for op in &out[..len] {
                    if *op == 0 {
                        assert_eq!(x[i], y[j]);
                    }
                    if *op != 1 {
                        i += 1
                    }
                    if *op != 2 {
                        j += 1
                    }
                }
                assert_eq!((i, j), (x.len(), y.len()));
            }
        }
    }
    #[test]
    fn bounded_rewrite() {
        assert_eq!(
            script(&[3; 512], &[4; 512], &mut [0; CELLS], &mut [0; 1024]),
            None
        );
        assert_eq!(compare(LINES + 1, 0), -1);
    }
}
