# Vemorise – Build Plan (Version 1, Android-First)

Last updated: 2026-12-10

This document tracks the phased build plan for Vemorise, from the initial technical spike to the full roadmap. Each phase is marked when it's complete.

---

## Phase 0 — Technical Spike (Android-Only)

Goal: prove what's technically possible and at what speed, before committing a full build timeline.

- [x] Scaffold React Native (TypeScript) project — `VemoriseSpike`
- [x] Install and integrate `llama.rn` (0.12.9) for local LLM script generation
- [x] Pair a real Android device over wireless debugging (adb pair/connect)
- [x] Run Metro bundler and launch the app on the real device
- [x] Generate a sample script with llama.rn and confirm it runs without crashing — tested with SmolLM2-135M-Instruct (Q8_0): model loaded in 0.3s, ~260 tokens/sec generation, coherent output, no crashes
- [x] Integrate `sherpa-onnx` (Kokoro/Piper) and generate a sample voiceover — tested with Kokoro multi-lang v1.0 (via `react-native-sherpa-onnx`): 54 speakers, 24000Hz, generated 2.97s of audio, no crashes. Note: switched from `@siteed/sherpa-onnx.rn` (hard-depends on Expo FileSystem, incompatible with bare RN CLI) to `react-native-sherpa-onnx`
- [x] Integrate `stable-diffusion.cpp` and generate a single keyframe image — **no mature React Native/Android binding for stable-diffusion.cpp exists** (confirmed by research); used the SRD's own P2 fallback instead, `react-native-executorch`'s SDXS single-step diffusion model. Result: **512x512 image generated in 1.0s**, no crashes — this directly de-risks the project's single biggest technical unknown
- [x] Run all three (LLM + TTS + visuals) together in one app session; check for memory conflicts and crashes — all three ran sequentially in one session without crashing or conflicting
- [x] Test sequential unload/reload (LLM → TTS → visuals) for memory leaks — all three models released (`context.release()`, `tts.destroy()`, ExecuTorch `preventLoad` toggle) after each run, then re-ran successfully in the same session with no crash: LLM 263.7 tok/s, TTS 71184 samples, image 512x512 in 1.1s
- [x] Audit licenses for Qwen 2.5, Llama 3.2, Kokoro-82M, Wan 2.1, LTX for commercial-use compatibility — see table below

> **Moved to Phase 3**: multi-tier device benchmarking (budget/mid/flagship). Only one device is available right now, so a cross-tier comparison has nothing to compare yet, and it's more meaningful once real features exist (custom prompts, actual UI) for users to test against, rather than this same spike screen repeated on different hardware.

> **Moved to Phase 1**: verifying WorkManager background execution. This needs the actual background pipeline (FR-10) to exist first — there's nothing real to test against without it.

### Phase 0 Decision Document

**Is local video/image generation viable on-device?** Yes, with a caveat. `stable-diffusion.cpp` has no mature React Native/Android binding, so the SRD's own P2 fallback (`react-native-executorch`, SDXS single-step diffusion) was used instead. Result: a 512x512 image in ~1 second on the one available test device, with no crashes across repeated load/unload cycles. This directly de-risks what was flagged as the project's single biggest technical unknown.

**What changed from the original SRD plan:**
- `stable-diffusion.cpp` (P1 plan) → `react-native-executorch` SDXS (P2 fallback), used from the start since no P1 binding exists
- `@siteed/sherpa-onnx.rn` → `react-native-sherpa-onnx` (the former hard-depends on Expo, incompatible with this bare RN CLI project)
- `react-native-fs` → `@dr.pogodin/react-native-fs` (the former has no New Architecture support)
- `minSdkVersion` 24 → 26 (ExecuTorch requirement)

**What's still unverified:** performance on budget/mid-range hardware (only one, unspecified test device used so far — moved to Phase 3), and real background execution under OEM battery restrictions (moved to Phase 1, since it needs the actual pipeline to exist).

**Recommendation:** proceed to Phase 1. The native integration risk that justified Phase 0 is resolved; remaining unknowns are scoped into the phases where they become testable.

**Status: Complete.**

### Model Licensing Audit

| Model | License | Commercial use | Risk |
| --- | --- | --- | --- |
| SmolLM2 (tested) | Apache 2.0 | Allowed | None |
| Qwen 2.5 (0.5B–1.5B) | Apache 2.0 | Allowed | None — 3B/72B variants use a separate "Qwen Research License", only the small sizes are Apache |
| Llama 3.2 | Meta Llama 3.2 Community License | Allowed | Low — restriction only applies above 700M monthly active users (not relevant at our stage); must follow "Llama" naming/attribution rules |
| Kokoro-82M (tested, via multi-lang v1.0) | Apache 2.0 | Allowed | None — maintainers state it is already used commercially |
| Wan 2.1 | Apache 2.0 | Allowed | None |
| LTX-Video | Mixed by version | **Risky** | Older versions use OpenRAIL-M (commercial OK); newer LTX-2 weights require a **paid commercial license** once annual revenue reaches $10M+ |

**Action**: avoid LTX-Video's newer weights unless the paid commercial license is budgeted for; Wan 2.1 (Apache 2.0) is the safer default for any future video diffusion work.

---

## Phase 1 — MVP (Script + TTS + Storyboard + BYOK)

Scope: Android only.

- [x] Local LLM script engine wired into the app UI — real screens (Home, Create Project, Project Detail) replace the spike's test buttons; script generation persists to SQLite. Still using SmolLM2 (from Phase 0) as a placeholder — swapping to Qwen 2.5/Llama 3.2 is pending the Model Manager
- [ ] Local TTS engine (Kokoro-82M/Piper via sherpa-onnx)
- [ ] Storyboard mode: 3–5 local keyframes + FFmpeg Ken Burns motion, audio & captions
- [ ] BYOK key vault (OpenAI/Gemini/Claude/ElevenLabs keys stored in Android Keystore)
- [x] SQLite pipeline state machine (script → audio → visuals → merge) with checkpointing — `src/db/schema.ts` via `@op-engineering/op-sqlite`; `projects` table tracks stage, script text and errors per project. Only the `script` stage is wired so far; `audio`/`visuals`/`merge` stages still pending
- [ ] Hardware profiler (physical RAM, SoC, free storage detection)
- [ ] Model manager with resumable downloads (HTTP Range), checksums, delete, RAM warnings
- [ ] Basic 720p/1080p MP4 export
- [ ] Verify WorkManager background execution survives aggressive OEM battery optimization (Xiaomi/Oppo/Vivo) — moved from Phase 0, needs the actual pipeline to exist first

**Status: In progress** — navigation, SQLite pipeline table, and a working script-generation flow (prompt → script, persisted) are done. Remaining: TTS/visuals/merge pipeline stages, Storyboard mode, BYOK vault, hardware profiler, Model Manager, MP4 export, background execution.

---

## Phase 2 — MCP + Pro Unlock + Distribution

Scope: Android only.

- [ ] Remote MCP integration (Streamable HTTP / SSE)
- [ ] RevenueCat-based Pro unlock for Google Play builds
- [ ] Decide and implement monetization approach for F-Droid/GitHub builds (free vs. self-issued license key)
- [ ] Play Store listing and submission
- [ ] F-Droid / GitHub Releases (APK) distribution setup

**Status: Not started**

---

## Phase 3 — Video Diffusion (Experimental) + Cloud Fallback

Scope: Android only.

- [ ] Local video diffusion (Wan 2.1 1.3B / LTX) for flagship devices, labeled "Experimental"
- [ ] On-device calibration render on first launch to assign real device tier
- [ ] Multi-tier device benchmarking (budget 4–6 GB / mid-range 8 GB / flagship 12–16 GB RAM), using real app features and user-entered prompts rather than a fixed spike test — record script/TTS/video generation time, peak RAM, time to thermal throttle per tier (moved from Phase 0: only one device was available there, and the comparison means more once real features exist to test against)
- [ ] Cloud Render via BYOK (user's own Replicate/Fal.ai/Runway key) as a fast-turnaround alternative
- [ ] Thermal monitoring: pause renders and notify the user when the device overheats
- [ ] Safe Mode fallback (script + audio only) if the visuals stage repeatedly fails

**Status: Not started**

---

## Phase 4 — iOS Port

Scope: iOS. Deferred until Android is validated in-market — similar apps already exist on iOS, and Apple's review of generative AI/voice content carries real rejection risk.

- [ ] Native Metal backend validation for llama.cpp / sherpa-onnx / stable-diffusion.cpp
- [ ] iOS Keychain integration for BYOK vault
- [ ] App Store compliance review (generative AI / voice content guidelines)
- [ ] TestFlight beta
- [ ] App Store submission

**Status: Not started**

---

## Open Decisions

| # | Decision | Status |
| --- | --- | --- |
| 1 | Branding & app ID | Pending |
| 2 | Open-source license | **Decided: AGPL-3.0** |
| 3 | Pro pricing model (one-time vs. subscription) | Pending |
| 4 | Starter model catalog (exact GGUF/ONNX URLs + license check) | License check done (see Phase 0 audit) — exact starter URLs still pending |
| 5 | F-Droid/GitHub monetization approach | Pending |
| 6 | Local video diffusion viability (on-device vs. cloud-fallback vs. deferred) | Pending — decided by Phase 0 output |
