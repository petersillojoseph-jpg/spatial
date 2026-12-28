# Development brief

Read [the repository rules](../AGENTS.md) and [milestone criteria](../docs/ROADMAP.md). Inspect the implementation and open issues. Select the earliest unfinished dependency for the requested change. Describe the expected user action and how its result will be verified.

Start with the smallest end-to-end test. For Foundation, prove a standalone build, one readable surface, native hand input and recovery after tracking loss. Record the actual toolchain and device results. Keep the browser reference runnable throughout.

Separate measured behaviour from simulations and untested assumptions. Check visual changes against the current gallery. Report the files touched, reproducible commands, observations, outstanding hardware checks and next dependency. Leave private machine settings and local measurements containing personal data outside Git.

Preserve the expansion and exclusions in [AGENTS.md](../AGENTS.md). Use the shared [action catalogue](../docs/SPATIAL_TOOLS.md). The future voice direction is a Codex CLI voice session with opt-in local activation. Keep voice and detection out of the prototype. Never replace that decision with direct API integration.
