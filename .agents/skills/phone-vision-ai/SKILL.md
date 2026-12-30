---
name: phone-vision-ai
description: Evidence-ranked multi-photo smartphone identification pipeline for Logix on Cloudflare Workers AI (Gemma 4 26B + Llama 4 Scout dual-brain consensus, code/camera/ports/body hierarchy, modification guard, twin-model honesty, and confusion-pair self-learning).
---

# Logix Phone Vision AI Skill

Use this skill whenever tuning, auditing, or extending smartphone recognition in `apps/worker/src/routes/scans.ts`, `apps/worker/src/lib/scan-scoring.ts`, and `apps/worker/src/lib/ai-skills/`.

## Strict Evidence Hierarchy (Strongest to Weakest)

Never let phone color, reflections, or protective cases drive identification. Enforce this exact priority order:

1. **Tulisan & kode model (strongest):** Read Postel/KOMINFO stickers (`CPHxxxx`, `SM-xxxx`, `RMXxxxx`, `Vxxxx`, `22/23/24xxxxxx`, `Mxxxx`, `Xxxx`), tiny regulatory text at the bottom back, and text near camera lenses (`50MP`, `AI TRIPLE CAMERA`, `QUAD CAMERA`). A logo proves **brand only**, never model.
2. **Modul kamera:** Shape, position, real optical lens count (ignore LED flash & dummy rings), layout orientation (horizontal vs vertical), relative lens sizes (`lensSizePattern`), flash placement, and camera text.
3. **Bingkai & port (via optional extra photo):** Charging port (`USB-C` vs `Micro-USB` vs `Lightning` — ironclad separator!), 3.5mm audio jack position (`bawah` / `atas` / `tidak_ada`), side power-button fingerprint vs rear fingerprint, button/speaker/SIM layout.
4. **Bentuk & bahan (NEVER color):** Flat vs curved frame edge, glossy vs matte vs glass vs textured finish.
5. **Tanda modifikasi (confidence cap):** Protective case, skin/garskin, or non-original replacement back cover must cap confidence `<= 52%-56%` and trigger an honest `"Belum pasti"` warning.

## Multi-Photo Support & Honest Certainty

- **Photo 1 (required):** Full rear back, sharp, low glare, showing camera module through bottom regulatory text.
- **Photo 2 (optional):** Camera module close-up for lens sizes, bump shape, and MP text.
- **Photo 3 (optional):** Bottom/side frame for USB-C vs Micro-USB, audio jack, and side fingerprint.
- **Honesty ("Belum Pasti"):** Physical twin models (e.g. `OPPO A15/A15s`, `OPPO A18/A38`, `OPPO A58/A78`, `Vivo Y12/Y15/Y17`, `Samsung A14/A15/A16`, `Realme C51/C53/Note 50`) are capped `<= 66%` and flagged `certainty: "uncertain"` unless exact model code is read.

## Catalog Distinguishers & Confusion-Pair Testing

- Every model in `deriveHardwareProfile()` carries concrete distinguishing specs (`portType`, `audioJack`, `sideFingerprint`, `cameraStyle`, `lensSizePattern`, `frameEdge`, `backFinish`, `twinGroup`) injected into Stage-2 verification.
- `buildShopMemoryBriefing()` automatically injects exact hardware differences (`compareModelsDistinguishers`) for every pair previously confused in `model_confusions`.
- Always run `npx pnpm@10.34.6 --filter @logix/worker test` (including `scan-scoring.test.ts`, `ai-skills.test.ts`, and `confusion-pairs.test.ts`) after edits and bump the `photoHash` cache salt in `scans.ts` whenever prompts or scoring change.
