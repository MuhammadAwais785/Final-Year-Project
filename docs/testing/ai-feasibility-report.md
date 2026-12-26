# AI Feasibility Gate & Benchmark Report (M-04 Speech & M-05 Vision)

**Owner:** Abdullah (AI Lead) · **Scope:** M-04 On-Device Whisper, M-05 Camera Attention, M-07 Break Trigger  
**SRS Links:** FR-4, FR-10 to FR-13, FR-15, FR-19 (CR), BR-16, BR-20 to BR-25, BR-27

---

## 1. Speech AI (M-04) — Offline Whisper Tiny Benchmark Summary

### 1.1 Measured Laptop / Offline Evaluation (Fine-Tuned `ggml-tiny-*-q5_1.bin`, ~31 MB each)
*(Source: `frontend/src/modules/m04_speech_ai/README.md` — transcribed without prompt biasing)*

| Dataset / Test | Model / Setup | Before (Multilingual + Prompt) | Now (Fine-Tuned EN + UR) |
|---|---|---|---|
| Urdu game words (75 noisy clips from dramas/vlogs) | `ggml-tiny-ur-q5_1.bin` | 29.3% | **85.3%** |
| Urdu game words (34 computer voice words) | `ggml-tiny-ur-q5_1.bin` | 73.5% | **88.2%** |
| Urdu 246 general words (4 adults, 984 clips) | `ggml-tiny-ur-q5_1.bin` | 55.4% | **86.7%** |
| English 16 game words (447 clips, mostly adults) | `ggml-tiny-en-q5_1.bin` | 57.5% | **88.8%** |
| English numbers 1–10 (11 children, mean age 4.9, 202 clips) | `ggml-tiny-en-q5_1.bin` | 55.9% | **82.7%** |
| Wrong pronunciations accepted (EN near misses) | `ggml-tiny-en-q5_1.bin` | 15.0% | 19.0% |
| Wrong pronunciations accepted (UR near misses) | `ggml-tiny-ur-q5_1.bin` | 20.7% | **15.5%** |
| Completely different word accepted | Both | 0.2% – 2.7% | **0% – 1.3%** |

### 1.2 Real-Phone Latency & Resource Gate (Infinix / Android Target <= 3.0 s, Battery < 15% per 30 min)

| Metric | Target (SRS / Gate) | Measured Value | Status | Notes |
|---|---|---|---|---|
| Speech latency (word → result) | `<= 3000 ms` (FR-13) | `3350–3500 ms` (Infinix phone, 6s clip) | ⚠️ Needs tuning / re-test | Test `maxThreads` / `END_SILENCE_MS` trimming |
| Model bundle size (APK) | Minimal APK impact | ~31 MB EN + ~31 MB UR (`62 MB` total) | ✅ Verified | Bundled offline (OE-5) |
| Peak RAM during inference | Safe for 4 GB Android | *Pending profiler run on device* | ⏳ Pending | Measure via Android Studio Profiler |
| Battery drain (30 min session) | `< 15%` over 30 min | *Pending 30-min phone run* | ⏳ Pending | Run continuous 30-min play test |
| Camera attention latency (4 fps) | `200–500 ms` per sample | *Pending device run* | ⏳ Pending | VisionCamera 4.7.3 + ML Kit 1.10.2 |

---

## 2. Children Voice Data Collection Protocol (Required Before Final Gate)

To validate accuracy with real target users (**ages 3–7**, BR-1) without violating privacy (BR-20):

1. **Consent:** Written signed consent from each parent/guardian before recording.
2. **Sample size:** Minimum **10 children** aged 3–7 (mix of English and Urdu speakers).
3. **Recording setup:** Record **outside the app** using a separate audio recorder (never saved by the app itself, BR-20).
4. **Script per child:**
   - Each target word recorded **2 times**
   - A few **wrong/near-miss words**
   - A few **silence / ambient noise** clips
5. **Storage & Security:** Store recordings locally offline for evaluation scripts only. **NEVER commit or push recordings to GitHub.**
6. **Accuracy run:** Run Fasih's evaluation scripts on the collected clips and paste final numbers into Section 1.1 & Chapter 6.

### Measured Children Dataset Results *(Fill After Recording & Script Run)*
- **Children count:** `0 / 10` *(Pending collection)*
- **Correct words accepted (Urdu children):** *Pending*
- **Correct words accepted (English children):** *Pending*
- **Near-miss / wrong words rejected:** *Pending*
- **Silence / noise false-accept rate:** *Pending*

---

## 3. Proposed SRS Change Request (FR-19 — Game-Based Calming Break)

- **Current FR-19:** Calming break only triggers via M-05 camera stress detection; if camera consent is off, break never triggers automatically.
- **Proposed Change (Kaam 4):** Because `cameraAllowed` defaults to `false` (BR-24), `shouldStartBreak()` now also checks game attempts:
  - **3 consecutive `no_response`** attempts → trigger calming break
  - **4 consecutive `incorrect`** attempts → trigger calming break (`inconclusive` does not count per BR-22)
- **Action needed:** Supervisor sign-off on updating FR-19 in SRS.
