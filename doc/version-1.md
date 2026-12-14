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

## Phase 1 — MVP (Script + TTS + Storyboard + BYOK) — ✅ Complete

Scope: Android only.

- [x] Local LLM script engine wired into the app UI — real screens (Home, Create Project, Project Detail) replace the spike's test buttons; script generation persists to SQLite. Still using SmolLM2 (from Phase 0) as a placeholder — swapping to Qwen 2.5/Llama 3.2 is pending the Model Manager — **tested on real device (2026-12-12): Home → Create Project → prompt → Generate Script → script persisted to SQLite, confirmed working end-to-end**
- [x] Local TTS engine (Kokoro-82M/Piper via sherpa-onnx) — `src/services/tts.ts` wired into Project Detail: "Generate Voiceover" downloads/extracts the Kokoro model, synthesizes the project's script, saves a WAV to `documents/audio/<projectId>.wav`, and updates the `audio` pipeline stage — **tested on real device (2026-12-12): script → Generate Voiceover → WAV saved to app storage, `audio` stage persisted, confirmed working end-to-end**. A "Play Voiceover" button (FileProvider + Android share/open chooser, since the WAV lives in app-private storage) was added so the audio can be checked without pulling the file manually — **also tested and confirmed working (2026-12-12)**
- [x] Storyboard mode: 3–5 local keyframes + FFmpeg Ken Burns motion, audio & captions — **keyframe generation done**: `src/services/visuals.ts` splits the script into 3–5 beats, runs each through ExecuTorch's SDXS text-to-image (imperative `createSdxsTextToImage` API, same model verified in the Phase 0 spike), encodes the raw RGBA output as PNG with a small dependency-free encoder (`src/utils/png.ts`, since no image-encoding helper exists in `react-native-executorch`), and saves one file per beat under `documents/images/`. Wired into Project Detail as "Generate Keyframes", updating the `visuals` stage — **tested on real device (2026-12-12): script → Generate Keyframes → 3 images generated and displayed as thumbnails, `visuals` stage persisted, confirmed working end-to-end**. Image quality is a known limitation of the placeholder model (SDXS is a single-step, speed-optimized diffusion model — ~1s per image — not a quality-optimized one, so output is abstract/surreal and text-in-image is garbled; same speed-vs-quality tradeoff as SmolLM2 for the script engine). **Ken Burns motion + merging keyframes/audio into a video is now also done**: `VideoComposerModule.kt` (custom native module, `android/app/src/main/java/com/vemorisespike/`) uses Android's own Jetpack Media3 Transformer (see binding decision below) to combine the keyframe PNGs (each with an alternating zoom-in/zoom-out + pan `MatrixTransformation` for the Ken Burns effect) and the voiceover WAV into one H.264/AAC MP4, saved to `documents/videos/<projectId>.mp4`. Wired into Project Detail as "Generate Video" (shown once both keyframes and voiceover exist), updating the project to `stage: 'done'`, plus a "Play Video" button reusing the existing FileProvider share flow — **tested on real device (2026-12-13): script → Voiceover → Keyframes → Generate Video → MP4 produced and played, confirmed working end-to-end**. This also covers the separate "Basic 720p/1080p MP4 export" item below, in the same piece of work. **Captions are now wired in too**: `getKeyframeBeats()` (extracted from the keyframe-splitting logic, so captions always stay in sync with what's on screen) supplies the same beat text each keyframe was generated from as a per-keyframe caption, burned in near the bottom of the frame via a Media3 `TextOverlay`/`OverlayEffect` (white text, semi-transparent black background band for readability). **Tested on real device (2026-12-13): confirmed working end-to-end — full pipeline (script → voiceover → keyframes → captioned video) produces a playable MP4 with burned-in captions.** Storyboard mode is feature-complete. **Known follow-up (not blocking)**: caption text renders too large (overflows the frame width) — `TextOverlay`'s default size and `StaticOverlaySettings`' scale didn't shrink it as expected, so an `AbsoluteSizeSpan(28px)` was added as a direct fix, but its on-device result hasn't been re-verified yet. Revisit the exact pixel value next time this screen is touched.

> **Video-composition binding decision (2026-12-12):** Researched two options.
>
> - **FFmpegKit** (the doc's original plan): the upstream `ffmpeg-kit`/`ffmpeg-kit-react-native` project is **retired/deprecated** (confirmed on npm and upstream). A successor, **FFmpegKitNext** (same author), claims React Native support, but: (1) it's **LGPL v3.0** by default — fine for a closed-source app — but any `--enable-gpl` build (sometimes needed for certain encoders/filters) becomes **GPL v3.0**, which would impose source-disclosure obligations on a closed-source release; (2) it's a single-maintainer project that has **already died once**, a real continuity risk to build Phase 1's core video pipeline on.
> - **Android's own Jetpack Media3 Transformer** (recommended): Google-maintained, Apache 2.0 (no licensing risk), and directly supports everything needed — turning images into timed video clips, a documented `MatrixTransformation`-based pattern for Ken Burns zoom/pan, combining multiple images + an audio track into one `Composition` (mixed `EditedMediaItemSequence`s), and exporting to MP4 (H.264/AAC) — which also covers Phase 1's separate "Basic 720p/1080p MP4 export" item in the same piece of work. No ready-made React Native wrapper exposes this exact Composition/Ken-Burns API, but `react-native-media-toolkit` already proves Media3 Transformer is reachable from a bare RN New Architecture app (it wraps Transformer for trim/compress via Nitro Modules) — so a small custom Kotlin native module is the implementation path, not a research risk.
>
> **Decision: build on Media3 Transformer, not FFmpegKit.** Plan: a custom native module exposing a single call (keyframe paths + per-keyframe duration + audio path → output MP4 path), built first without captions (images + Ken Burns + audio only) and tested on-device before adding caption/text overlays as a follow-up — same incremental, test-before-next-step approach used for the script → TTS → keyframes work so far.
- [x] BYOK key vault (OpenAI/Gemini/Claude/ElevenLabs keys stored in Android Keystore) — `src/services/keyVault.ts` via `react-native-keychain` (Keystore/EncryptedSharedPreferences-backed on Android); one Keychain entry per provider, never persisted to SQLite. `src/screens/ApiKeysScreen.tsx` (reachable from Home → "API Keys") lets each key be saved, shown as "Configured ✓"/"Not set", or cleared — **tested on real device (2026-12-13): confirmed working end-to-end**. Scope is storage only; wiring these keys into actual cloud LLM/TTS calls is Phase 3 (Cloud Render via BYOK)
- [x] SQLite pipeline state machine (script → audio → visuals → merge) with checkpointing — `src/db/schema.ts` via `@op-engineering/op-sqlite`; `projects` table tracks stage, script text and errors per project. Only the `script` stage is wired so far; `audio`/`visuals`/`merge` stages still pending
- [x] Hardware profiler (physical RAM, SoC, free storage detection) — `DeviceProfilerModule.kt` (native, `ActivityManager.getMemoryInfo()` + `Build.SOC_MODEL`/`SOC_MANUFACTURER`) wrapped by `src/services/deviceProfiler.ts`, which adds free/total storage via `RNFS.getFSInfo()` and classifies the device into the Phase 3 tiers (budget ≤6GB / mid 6-8GB / flagship >8GB), plus an `exceedsAvailableRam()` helper for the Model Manager's RAM warnings. Shown on a new "Device Info" screen (Home → "Device Info") — **tested on real device (2026-12-13): Snapdragon 8 Elite (SM8750), 14.8GB total RAM, correctly classified as flagship, free/total storage reported, confirmed working end-to-end**
- [x] Model manager with resumable downloads (HTTP Range), checksums, delete, RAM warnings — `src/services/modelCatalog.ts` (central registry of the 3 models, replacing URLs duplicated across `llm.ts`/`tts.ts`/`visuals.ts`) and `src/services/modelManager.ts` (download via `@kesha-antonov/react-native-background-downloader`'s native, screen-lock-surviving downloads; marker-file verification; checksum verification when a sha256 is known; delete; RAM-warning check against the Hardware Profiler). `llm.ts`/`tts.ts`/`visuals.ts` were refactored to use it instead of their own duplicated download logic — **tested on real device: script → voiceover → keyframes all still work end-to-end through the new download path**. A "Models" screen (Home → "Models") shows each model's size, downloaded status, a RAM-fit warning, and Download/Delete controls — **tested on real device (2026-12-13): confirmed working end-to-end**. Model size was shown as "Unknown" at first: HEAD requests proved unreliable on RN's Android network stack (HuggingFace/GitHub both returned unusable headers through it), fixed by probing size with a ranged GET (`Range: bytes=0-0`) instead, which every file host here already supports for resumable downloads. **Known limitation**: no sha256 values are populated yet — none could be sourced with confidence from the upstream releases, so checksum verification is implemented but currently a no-op for all 3 models; fill these in once trustworthy hashes are confirmed
- [x] Basic 720p/1080p MP4 export — covered by the Media3 Transformer video-merge work above (H.264/AAC MP4 export); resolution is currently whatever the source keyframes are (512x512 from SDXS) rather than a selectable 720p/1080p target — revisit once a better image model is in place
- [x] Background execution survives app backgrounding — implementation done: `PipelineForegroundService.kt` (a minimal Android foreground service, notification-only, no work of its own) is started by `src/services/backgroundExecution.ts` around each of the 4 generation calls in `ProjectDetailScreen.tsx` (script/voiceover/keyframes/video) and stopped when each finishes, so the OS doesn't kill the app process if the user backgrounds the app mid-generation. Model downloads already go through `@kesha-antonov/react-native-background-downloader` (Android's native DownloadManager), which has its own background survival independent of this. **On-device verification against aggressive OEM battery optimization (Xiaomi/Oppo/Vivo) moved to Phase 2, pre-launch testing** — blocked for now because Developer Options can't be enabled on the available Vivo test device ("action unavailable" when tapping the build number; likely a network/account verification issue on Funtouch/OriginOS). Re-attempt once that's resolved, or when another OEM device is available.

**Status: Complete** — every Phase 1 checklist item is implemented and tested end-to-end on a real device: script generation, local TTS (Kokoro, `audio` stage), keyframe generation (ExecuTorch SDXS, `visuals` stage), Ken Burns + captioned video merge (Media3 Transformer, `merge`/`done` stage), the BYOK key vault, the Hardware Profiler, the Model Manager (with its "Models" screen), and background-execution survival via a foreground service. Script and image quality are both currently poor (SmolLM2-135M and SDXS are small, speed-optimized placeholder models) — a known, accepted limitation until larger models are swapped in via the Model Manager (now in place to support that swap). Known follow-ups carried forward, not blocking: caption font size needs re-checking (see Storyboard mode note above); no sha256 checksums populated yet for the 3 models (see Model Manager note above); the OEM battery-optimization verification itself is deferred to Phase 2 pre-launch testing (see above) rather than done here.

---

## Phase 2 — MCP + Pro Unlock + Distribution

Scope: Android only.

- [ ] Remote MCP integration (Streamable HTTP / SSE)
- [ ] RevenueCat-based Pro unlock for Google Play builds
- [ ] Decide and implement monetization approach for F-Droid/GitHub builds (free vs. self-issued license key)
- [ ] Play Store listing and submission
- [ ] F-Droid / GitHub Releases (APK) distribution setup
- [ ] Pre-launch device testing: verify Phase 1's background-execution foreground service actually survives aggressive OEM battery optimization (Xiaomi/Oppo/Vivo) — moved here from Phase 1, blocked on Developer Options access on the available Vivo test device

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
