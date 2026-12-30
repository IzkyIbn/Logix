---
name: phone-vision-ai
description: Multi-skill smartphone back-camera & body identification pipeline for Logix on Cloudflare Workers AI (Gemma 4 26B + Llama 4 Scout dual-brain consensus, Indonesian brand field guide, forensic OCR, shop correction memory, and strict physics veto).
---

# Logix Phone Vision AI Skill

Use this skill whenever modifying, tuning, or expanding Logix's smartphone identification pipeline in `apps/worker/src/routes/scans.ts`, `apps/worker/src/lib/scan-scoring.ts`, and `apps/worker/src/lib/ai-skills/`.

## Active AI Skills Pipeline

1. **Brand Hardware Field Guide (`apps/worker/src/lib/ai-skills/brand-field-guide.ts`)**
   - Supplies concrete Indonesian repair-shop visual signatures per brand (`OPPO`, `Vivo`, `Xiaomi / Redmi`, `POCO`, `Samsung`, `Realme`, `Infinix`, `Tecno`, `itel`, `iPhone`).
   - Always keep distinctions explicit between:
     - Curved 2017-2021 bodies with rear fingerprint vs flat-edge 2022-2025 bodies with smooth backs.
     - Camera bump styles: `two_big_rings`, `slim_pill_horizontal`, `slim_pill_vertical`, `frameless_rings`, `square_island`, `rectangular_island`, `center_circle`, `wide_visor`.
2. **Forensic Sticker OCR & Camera-Text Skill (`apps/worker/src/lib/ai-skills/ocr-camera-text-skill.ts`)**
   - Extracts Postel/KOMINFO sticker model codes (`CPHxxxx`, `SM-xxxx`, `RMXxxxx`, `Vxxxx`, `22/23/24xxxxxx`, `Mxxxx`, `Xxxx`), including spaced variants like `CPH 2015`.
   - Extracts camera-module printed text clues (`AI TRIPLE CAMERA`, `QUAD CAMERA`, `DUAL CAMERA`, `50MP`) to cross-check lens counts.
3. **Active Shop Learning Memory (`apps/worker/src/lib/ai-skills/shop-memory-skill.ts`)**
   - Pulls past confusion pairs from Cloudflare D1 `model_confusions` and injects them into Vision AI prompts so the AI avoids repeating mistakes already corrected by technicians.
4. **Dual-Brain Vision Consensus (`apps/worker/src/lib/ai-skills/vision-ensemble-skill.ts`)**
   - **Stage 1 (Parallel Blind Inspection):** Runs `@cf/google/gemma-4-26b-a4b-it` (reasoning enabled) and `@cf/meta/llama-4-scout-17b-16e-instruct` in parallel on Cloudflare Workers AI with NO catalog anchoring.
   - Merges OCR from both models, boosts models independently recognized by both architectures, and flags disagreements honestly.
   - **Stage 2 (Strict Visual Cross-Verification):** Verifies the photo pixel-by-pixel against the top 10 richly-described D1 shortlist candidates using Gemma 4 26B (fallback Llama 4 Scout / Gemma 3 12B) to reject any model whose camera bump or body edge does not visually match.
5. **Hard Physics Veto & Honest Calibration (`apps/worker/src/lib/scan-scoring.ts`)**
   - Rear fingerprint presence mismatch, flat-vs-curved body mismatch, horizontal-vs-vertical orientation mismatch, stark camera style mismatch, or Stage-2 `mismatch` verdict strictly cap candidate confidence (`<= 30% - 46%`).
   - Ambiguous ties across 3+ similar models without OCR or strong Stage-2 distinction are capped honestly (`<= 64%`).

## Rules When Updating This Pipeline

- Keep `"ai": { "binding": "AI", "remote": true }` in `apps/worker/wrangler.jsonc` and never add `--local` to `apps/worker/package.json` `dev` script.
- Whenever improving prompt logic or scoring weights, bump the `photoHash` cache version salt in `apps/worker/src/routes/scans.ts` so re-scanning an existing photo re-runs the improved pipeline.
- Always run `npx pnpm@10.34.6 --filter @logix/worker test` (including `scan-scoring.test.ts` and `ai-skills.test.ts`) after any change.
