# Project Report: Touchless Gesture-Controlled 3D Medical Imaging Workspace

**Course:** CS-315 — Human-Computer Interaction and Computer Graphics  
**Degree Program:** BS Computer Science (5th Semester)  
**Institution:** School of Electrical Engineering and Computer Science (SEECS), NUST  
**Project Category:** Project No. 6 — Real-Time Hand Gesture-Controlled Virtual Workspace  
**Application Title:** MedGesture 3D

---

## 1. Abstract

Interacting with 3D anatomical models and 2D radiological scans inside sterile or gloved clinical workflows poses a well-documented human-computer interaction challenge: touching a conventional keyboard or mouse can interrupt sterile technique or force clinicians to relay verbal instructions to an assistant. This report presents **MedGesture 3D**, a fully client-side, touchless 3D medical imaging and interactive anatomy learning workspace built with Vite, Three.js (WebGL), and Google MediaPipe Tasks Vision (`HandLandmarker`). The system captures real-time video from a standard laptop webcam, detects 21-point hand landmarks locally via WebAssembly, and classifies a conflict-free gesture vocabulary (**Index finger** virtual cursor, **Pinch** structure/UI selection with pre-pinch cursor freeze, **Closed fist** grab & rotate, **Two-hand spread** zoom, **Open palm** steady pause/resume, **Thumbs up** confirmation, plus **Two-finger drag** pan and **Horizontal swipe** switching). Users explore six open-licensed anatomical 3D models (19-part Human Brain, 11-part Human Heart, 20-part Human Lungs, Human Skull, 242-bone Human Skeleton, and 25-part Thoracic Ribcage) with clipping-aware 3D raycast picking, clinical Structure Info Cards, Exploded Views, adjustable Axial/Sagittal/Coronal Cross-Sectional Slicing, Anatomical Layer Visibility, and a touchless **Anatomy Identification Quiz** alongside four de-identified 2D medical scans. Automated unit testing (31 tests across 5 suites) and headless Chrome WebGL E2E verification confirm stable transformation math, conflict-free gesture disambiguation, interactive anatomy dissection, full quiz completion/restart, and zero console errors.

---

## 2. Problem Statement

Modern medical education and clinical visualization rely heavily on interactive 3D anatomical meshes and multi-modal 2D scans (X-ray, CT, MRI). However, standard WIMP (Windows, Icons, Menus, Pointer) interaction assumes clean, ungloved hands operating a mouse and keyboard at a desk. When users wear surgical gloves, work around laboratory specimens, or stand away from a console, physical input peripherals introduce contamination risks and workflow friction. Conversely, naive camera-based gesture prototypes frequently suffer from three severe usability flaws:

1. **The Midas Touch problem:** Casual hand movement accidentally rotates or zooms the viewport.
2. **Gesture ambiguity and jitter:** Overlapping posture definitions and camera noise cause sudden jumps, uncontrolled rotations, or unintended zoom drift.
3. **High cognitive load and arm fatigue ("Gorilla Arm"):** Large gesture vocabularies are difficult to memorize, and sustained mid-air arm extension causes rapid physical discomfort.

---

## 3. Objectives

1. Design and build a complete, original, fully client-side web workstation combining real-time 3D anatomical visualization and 2D medical image viewing in a single workspace.
2. Implement real-time webcam hand landmark tracking using MediaPipe Tasks Vision running locally (no cloud upload, no simulated tracking).
3. Engineer a small, reliable, mutually exclusive gesture vocabulary featuring explicit activation/locking, temporal confirmation, hysteresis, cooldowns, EMA smoothing, dead zones, calibration, and jump-free tracking-loss recovery.
4. Demonstrate foundational Computer Graphics concepts explicitly in code: 3D Cartesian coordinate systems, 4×4 homogeneous transformation matrices ($M = T \cdot R \cdot S$), perspective projection, GLB/Meshopt mesh loading, bounding-box normalization, lighting, shading, and real-time WebGL rendering.
5. Apply core HCI principles (visibility of system status, immediate feedback, error prevention, user control, learnability, recognition rather than recall, accessibility, cognitive load reduction, and ergonomics).
6. Provide an objective, instrumented usability evaluation protocol comparing Mouse and Gesture interaction without fabricating participant data.

---

## 4. Existing Systems & Related Work

- **Clinical PACS / 3D Slicer / OsiriX / Horos:** Industry-grade radiology workstations offering high-contrast darkroom interfaces, 3D volume/surface rendering, and drag-based Window/Level contrast controls, but dependent on mouse/keyboard hardware.
- **Dedicated Depth-Sensor Surgical Systems (e.g., Leap Motion / Kinect-based OR prototypes):** Demonstrated feasibility of touchless intraoperative image control, but require specialized external infrared hardware and custom drivers unavailable on ordinary laptops.
- **Open-Source Webcam Prototypes (`threejs-handtracking-101`, `Gesture-Controlled-Virtual-Mouse`):** Demonstrate how MediaPipe landmarks can control WebGL meshes or OS cursors, yet typically omit medical asset pipelines, activation safety locks, tracking-loss anchor resets, calibration, and dual 3D/2D clinical viewing workflows.

---

## 5. Proposed Solution

**MedGesture 3D** bridges these gaps by delivering a zero-backend, standard-webcam touchless workstation with five core design pillars:

1. **Single-Screen Dark Radiology Workstation:** Inspired by PACS consoles (`#090d12` viewport void, `#111821` instrument rail, `#38bdf8` diagnostic cyan active states), keeping over 80% of the screen dedicated to the active 3D specimen or 2D radiograph.
2. **Authentic Open-Licensed Medical Assets:** Integrates 5 real anatomical GLB meshes (a CC0 high-detail human skull from Khronos glTF Sample Assets and four CC-BY-4.0 CT-segmented organs derived from University Hospital Basel's TotalSegmentator dataset) plus 4 de-identified educational 2D scans (NIH ChestX-ray8 PA radiograph, axial thoracic CT, and two CC0 brain MRI slices).
3. **100% Local Computer Vision Pipeline:** MediaPipe's WebAssembly runtime (`public/wasm/`) and float16 model (`public/models/hand_landmarker.task`) run locally in the browser with automatic GPU-to-CPU fallback.
4. **Safety-First Gesture Engine:** Starts paused (`Paused — hold open palm`), uses palm-scale normalization and chirality-agnostic geometry so both left- and right-handed users operate naturally, and resets anchors immediately upon tracking loss or gesture transitions.
5. **Complete Accessibility & Built-in HCI Evaluation:** Every gesture action has an equivalent mouse, slider, and keyboard control, alongside a live stopwatch evaluation sheet exporting CSV and JSON.

---

## 6. System Architecture

The application is organized into four cleanly decoupled client-side layers:

```text
+-----------------------------------------------------------------------+
|                       UI & HCI Feedback Layer                         |
|  controls.js (Rail & Eval Sheet) | feedback.js | onboarding.js        |
+-----------------------------+-----------------------------------------+
                              |
                              v
+-----------------------------------------------------------------------+
|                       Application Coordinator                         |
|                             main.js                                   |
+--------------------+---------------------------------+----------------+
                     |                                 |
                     v                                 v
+--------------------------------------+  +-----------------------------+
|  Computer Vision & Interaction Layer |  | Computer Graphics Layer     |
|  - handTracker.js (MediaPipe+Webcam) |  | - scene.js (Three.js WebGL) |
|  - gestureRecognizer.js (FSM+Rules)  |  | - modelLoader.js (GLB+MOpt) |
|  - calibration.js (Palm Sampling)    |  | - transformations.js (4x4)  |
|  - gestureController.js (EMA+Lock)   |  | - imageViewer.js (2D Canvas)|
|  - mouseController.js (Mouse+Keys)   |  +-----------------------------+
+--------------------------------------+
```

---

## 7. Implementation Details

### 7.1 Computer Graphics Pipeline (`src/workspace/`)
- **Explicit 4×4 Matrix Composition (`transformations.js`):** `composeModelMatrix()` constructs homogeneous Translation ($T$), YXZ Euler Rotation ($R$), and Uniform Scale ($S$) `THREE.Matrix4` matrices and multiplies them in strict order $M = T \cdot R \cdot S$. `scene.js` disables auto-matrix updates on the specimen pivot (`modelPivot.matrixAutoUpdate = false`) and copies `M` directly every animation frame.
- **Canonical Bounding-Box Normalization (`normalizeObjectToCanonicalBounds`):** Upon loading any GLB file, `modelLoader.js` computes its `THREE.Box3` extent, scales uniformly so the largest dimension equals `~2.1–2.3` world units, recomputes the post-scale bounding box, and translates the mesh so its exact geometric center sits at `(0, 0, 0)`. This handles mixed millimeter/meter coordinate systems and nested glTF transforms cleanly.
- **Perspective Projection & Lighting (`scene.js`):** `THREE.PerspectiveCamera(42, aspect, 0.1, 100)` positioned at `(0, 0, 4.6)` renders through `WebGLRenderer` with antialiasing, sRGB color space, ACES Filmic tone mapping, a `HemisphereLight`, and three directional lights (key, cool fill, posterior rim). An optional `AxesHelper` and floor grid allow explicit visual inspection of the right-handed Cartesian coordinate system.
- **2D Medical Image Viewer (`imageViewer.js`):** Renders de-identified scans onto a HiDPI `<canvas>` with clamped zoom (`0.5x–4.5x`), clamped pan, and real-time GPU-composited brightness (`30%–220%`) and contrast (`30%–250%`) windowing.

### 7.2 Real-Time Hand Tracking & Gesture Engine (`src/vision/`, `src/interaction/`)
- **Webcam & Landmark Inference (`handTracker.js`):** Requests `640×480` 30 FPS video via `navigator.mediaDevices.getUserMedia`, runs `HandLandmarker.detectForVideo()` throttled to ~33 Hz, renders mirrored 21-point skeletons onto the PiP overlay canvas, and translates `NotAllowedError` / `NotFoundError` / `NotReadableError` into clear recovery guidance.
- **Scale & Chirality-Invariant Posture Classifier (`gestureRecognizer.js`):** Normalizes all spatial thresholds by `palmSize = ||Wrist[0] - MiddleMCP[9]||`. Uses wrist-radial extension ratios and thumb-to-pinky-MCP comparisons so left and right hands produce identical classifications. Enforces mutually exclusive rules across 7 postures (`OPEN_PALM`, `CLOSED_FIST`, `PINCH`, `TWO_HAND_PINCH`, `TWO_FINGER_DRAG`, `THUMBS_UP_RESET`, `SWIPE_LEFT/RIGHT`).
- **Temporal Stabilization & Safety (`gestureRecognizer.js`, `gestureController.js`):** Combines pinch hysteresis (`0.36` engage / `0.46` release), sustained hold timers (`420ms` activate, `280ms` lock, `650ms` reset), cooldown timers (`900ms` swipe, `1500ms` reset), EMA anchor smoothing (`α = 0.38`), calibrated dead zones, and automatic anchor clearing after tracking loss (`> 250ms`).

---

## 8. HCI Principles Applied

| Principle | Concrete Implementation in MedGesture 3D |
|---|---|
| **Visibility of System Status** | Color-coded status pill, live PiP skeleton overlay, recognized gesture HUD, hold-progress bar, numeric rotation/zoom/brightness telemetry |
| **Immediate Feedback** | Non-intrusive toast confirmation on activation, lock, view preset, specimen switch, and reset |
| **Error Prevention** | Safe locked startup state, sustained hold confirmation for destructive/mode transitions, mutually exclusive postures, dead zones, cooldowns, jump-free re-anchoring |
| **User Control & Freedom** | Fist lock, pause/resume button, one-click reset (`R`), sensitivity slider, one-click camera shutoff, instant Mouse mode switch |
| **Learnability** | Minimal 7-gesture vocabulary + skippable 5-step onboarding wizard |
| **Recognition Rather Than Recall** | Persistent, mode-aware Gesture Guide in the sidebar |
| **Accessibility** | Complete mouse, wheel, slider, and keyboard shortcut alternatives for every action; focus-visible outlines; `prefers-reduced-motion` support |
| **Cognitive Load Reduction** | Single primary workspace; restrained dark PACS styling; no decorative clutter or unused buttons |
| **Ergonomics** | Relative high-gain wrist movement, easy fist-lock resting posture, adjustable sensitivity |

---

## 9. Testing Methodology & Verification Results

### 9.1 Automated Unit Testing (`npm test` — Vitest + jsdom)
31 automated unit & regression tests across 5 test suites (`tests/gestureRecognizer.test.js`, `tests/gestureController.test.js`, `tests/quizAndAnatomy.test.js`, `tests/transformations.test.js`, `tests/imageViewer.test.js`) all pass:
- Disjoint single-hand and two-hand posture classification (`POINTING`, precision/relaxed/pointer `PINCH`, `CLOSED_FIST`, `TWO_HAND_SPREAD`, `TWO_FINGER_DRAG`, `OPEN_PALM`, `THUMBS_UP`) across left/right hands and varying camera distances.
- Single-frame glitch guard & rising-edge debounce for discrete `PINCH` `SELECT` clicks (`450ms` cooldown), plus Pre-Pinch Cursor Freeze (`110ms` lookback buffer) proving downward finger dip during `POINTING → PINCH` does not shift click targets.
- Strict separation between relaxed mid-transition hands and clenched `CLOSED_FIST` grab/rotate, bimanual anti-conflict guards during and after `TWO_HAND_SPREAD` zoom, velocity-gated stationary `OPEN_PALM` pause/resume vs. fast horizontal swipes, `THUMBS_UP` confirm hold, and jump-free tracking-loss recovery.
- Clinical anatomical metadata & layer coverage across all 6 models (`anatomyData.js`) and full `AnatomyQuizManager` lifecycle (staging, grading, score & accuracy tracking, auto-advance guard, results, and `Thumbs Up` restart).
- 4×4 Model Matrix `M = T * R * S` element verification, zoom/pan/pitch bounds clamping, damped preset convergence, and post-scale nested bounding-box centering.

### 9.2 Automated Headless Browser E2E & Visual Verification (Chrome CDP + WebGL)
Tested against the production build (`npm run build` + `vite preview`) with visual screenshot inspection:
- Verified full-bleed **Medical Light Theme** and **Refined Dark Studio Theme**, all **6 anatomical GLB models**, and all **4 de-identified 2D medical images**.
- Verified accurate **3D Raycaster structure picking** (selecting Brain structures opens the floating **Anatomy Info Card** with clinical Function, Anatomy, and working **Isolate / Show all layers** controls).
- Verified left-docked **Anatomy Dissection** panel (`X`) keeping the 3D specimen unobstructed: **Exploded View** radially separates all 19 brain structures, **Anatomical Layers** toggles Cerebral Lobes off to expose deep Ventricles/Hippocampi/Brainstem, and **Cross-Section Slice** (`Sagittal`/`Axial`/`Coronal`) cleanly slices geometry in real time.
- Verified **Virtual Cursor + Pinch UI click** hovering and clicking controls, and completed a full 5/5 (100%) left-docked **Human Heart Anatomy Quiz** (`Q`) including immediate feedback, results breakdown, and **Restart Quiz** reset.
- Verified **0 console errors** and **0 uncaught page exceptions**.

### 9.3 Pending Human-in-the-Loop Manual Verification
- Live physical webcam hand-tracking ergonomics under the evaluator's actual room lighting (verifying each physical gesture live via the camera and conducting comparative Mouse vs. Gesture participant trials using the built-in Evaluation Sheet).

---

## 10. Comparative HCI Usability Evaluation Procedure

To objectively evaluate touchless vs. conventional interaction, the integrated **Evaluation (`E`)** panel supports a structured within-subjects protocol comparing **Mouse** vs. **Gesture** modalities across 5 standardized tasks:
1. **T1:** Rotate the Human Skull to the Left Lateral orientation.
2. **T2:** Zoom into the Human Heart (~180% magnification).
3. **T3:** Switch from the Human Heart to the Human Lungs.
4. **T4:** Pan the Chest Radiograph in 2D Imaging mode.
5. **T5:** Adjust Brain MRI brightness and contrast.

For each trial, the tool records: **Task completion time (s)**, **Completion success (Pass/Fail)**, **Interaction errors**, **Accidental gestures**, **Number of attempts**, and **User satisfaction (1–5)**, with one-click **CSV** and **JSON** export. Consistent with scientific integrity, the dataset ships empty and makes no unmeasured comparative performance claims.

---

## 11. Limitations & Future Work

- **Lighting & Occlusion:** Monocular RGB webcams degrade under harsh backlighting, extreme low light, or rapid hand motion blur.
- **2D Imaging Format:** Current 2D scans are pre-rendered de-identified PNG/JPEG slices rather than volumetric multi-slice DICOM (`.dcm`) or NIfTI (`.nii.gz`) stacks.
- **Clinical Scope:** Designed strictly as an educational HCI and Computer Graphics prototype, not a certified diagnostic platform.
- **Future Enhancements:** Volumetric DICOM/MPR slice scrubbing, interactive 3D cross-sectional clipping planes, voice-assisted hands-free shortcuts, and a formal multi-participant usability study.

---

## 12. Conclusion

**MedGesture 3D** successfully demonstrates that real-time, privacy-preserving touchless interaction with complex 3D anatomical models and 2D radiological scans is achievable on standard laptop hardware entirely inside a web browser. By combining mathematically explicit 3D matrix transformations with a calibrated, safety-locked MediaPipe gesture engine and thoughtful darkroom HCI design, the workstation achieves predictable, learnable, and accessible touchless visualization ready for live demonstration and empirical evaluation.
