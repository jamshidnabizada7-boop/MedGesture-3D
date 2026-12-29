# MedGesture 3D — Touchless Gesture-Controlled 3D Medical Imaging Workspace

**Course:** CS-315 — Human-Computer Interaction and Computer Graphics  
**Institution:** NUST SEECS (BS Computer Science, 5th Semester)  
**Project Category:** Project No. 6 — Real-Time Hand Gesture-Controlled Virtual Workspace

> **Disclaimer:** This software is an educational HCI and Computer Graphics visualization prototype. It is **not** a certified clinical imaging, radiological, or diagnostic product.

---

## 1. Project Overview & Problem Statement

In sterile clinical settings such as operating rooms and interventional radiology suites, healthcare professionals frequently need to inspect 3D anatomical reconstructions and 2D radiological scans (X-rays, CT slices, MRIs) while wearing surgical gloves. Touching a shared keyboard or mouse risks breaking sterility, slows down workflow, or requires relying on an assistant to manipulate the screen.

**MedGesture 3D** explores a practical, fully client-side touchless workstation powered by a standard laptop webcam, **MediaPipe Tasks Vision (`HandLandmarker`)**, and **Three.js (WebGL)**. Users can inspect five real, open-licensed 3D anatomical models and four de-identified 2D medical scans using a small, deliberately distinguishable gesture vocabulary—with complete mouse and keyboard fallbacks for accessibility and comparative usability evaluation.

---

## 2. Key Features

- **Real-Time 3D Anatomical Visualization & Interactive Dissection (Three.js + WebGL):**
  - **6 realistic, licensed GLB anatomical models:** **Human Brain** (BodyParts3D 4.0, 19 color-coded lobes, limbic, ventricles & brainstem), **Human Heart** (BodyParts3D 4.0, 11 chambers, great vessels & coronary arteries), **Human Lungs** (BodyParts3D 4.3, 20 FMA pulmonary segments & bronchial trees), **Human Skull** (CC0), **Human Skeleton** (BodyParts3D 3.0, 242 named bones), and **Thoracic Ribcage** (TotalSegmentator CT, 25 parts).
  - **Interactive Anatomy Learning:** Clipping-aware 3D `THREE.Raycaster` picking highlights sub-structures on hover and opens a sleek floating **Anatomy Info Card** displaying clinical name, layer, function, description, and single-structure **Isolate / Show all** controls.
  - **Anatomy Dissection Panel (`X`):** Smoothly damped **Exploded Views** (radial anatomical displacement for all multi-part models), real-time **Cross-Sectional Slicing** (WebGL local clipping plane across Axial, Sagittal, and Coronal axes with depth slider), and dynamic **Anatomical Layer Visibility** toggles.
  - **Touchless Anatomy Identification Quiz (`Q`):** Curated quizzes for Brain, Heart, Lungs, Ribcage, and Skeleton playable completely via hand gestures (`Index finger` → `Pinch` to select → `Thumbs up` to confirm / restart), with immediate emerald/crimson 3D mesh flashes, live score tracking, results breakdown, and restart support.
  - Full-bleed studio viewport with **Medical Light Theme** (default) and **Refined Charcoal Dark Theme**, procedural studio IBL reflections (`RoomEnvironment` + `PMREMGenerator`), soft PCF grounded contact shadows, explicit 4×4 model matrix ($M = T \cdot R \cdot S$), 6 anatomical views, and an optional **Developer & Graphics Inspector** (`D`).
- **2D Medical Image Viewer (Same Primary Workspace):**
  - 4 de-identified educational scans: Chest Radiograph (PA), Thoracic CT Slice, Brain MRI (FLAIR Axial), and Brain MRI (T2 Axial).
  - Smooth zoom, pan, real-time brightness and contrast windowing, reset, and previous/next scan navigation via gestures, mouse, sliders, or keyboard.
- **100% Local Real-Time Webcam Hand Tracking (MediaPipe):**
  - Locally bundled WebAssembly runtime (`public/wasm/`) and `hand_landmarker.task` model (`public/models/`) — zero cloud upload, zero footage storage, works offline once installed.
  - Supports 1-hand and 2-hand detection, left- and right-handed users, live 21-point landmark skeleton preview, mirror toggle, GPU-to-CPU fallback, and automatic tracking-loss recovery with jump prevention.
- **Stabilized Gesture Interaction Engine:**
  - Scale-invariant geometric classification, confidence filtering, temporal confirmation holds, hysteresis, cooldowns, EMA smoothing, calibrated dead zones, and an explicit Active/Paused safety lock.
- **Studio UI, Draggable Camera PiP, Interactive Tutorial & HCI Evaluation:**
  - Full-bleed Complete Anatomy / Sketchfab-inspired viewport with collapsible system-filtered **Library Drawer (`L`)**, compact bottom floating toolbar, draggable & collapsible webcam PiP, and an optional **Developer Inspector (`D`)** displaying live 4×4 matrix values, FPS, triangle count, and CV diagnostics.
  - **Interactive Gesture Tutorial (`?`)** with 1-second palm calibration and live gesture verification cards.
  - Built-in **Usability Evaluation Sheet (`E`)** with live stopwatch, trial logging (zero fabricated data), and CSV/JSON export.

---

## 3. Supported Gesture Vocabulary

| Gesture | Hold / Condition | 3D Anatomy Action | 2D Imaging Action |
|---|---|---|---|
| **Index Finger (`POINTING`)** | Continuous (fast 35ms confirm) | Move smoothed virtual cursor; hover 3D structures & UI controls | Move virtual cursor over UI controls |
| **Pinch (`PINCH`)** (Thumb + Index) | Rising edge (65ms confirm, 450ms cooldown) | Select hovered 3D structure or click UI buttons/sliders (with pre-pinch cursor freeze) | Click UI buttons & sliders |
| **Closed Fist (`CLOSED_FIST`)** | Continuous (70ms confirm) | Grab and smoothly rotate 3D model | Adjust Brightness (vertical) & Contrast (horizontal) |
| **Two-Hand Spread (`TWO_HAND_SPREAD`)** | Continuous (2 hands, anti-conflict guard) | Zoom in / out smoothly | Zoom in / out smoothly |
| **Open Palm (`OPEN_PALM`)** | Stationary hold (~0.5s) | Pause touchless control (or resume when paused) | Pause / resume touchless control |
| **Thumbs Up (`THUMBS_UP`)** | Sustained hold (~0.42s) | Confirm quiz answer, restart completed quiz, or confirm/isolate structure | Resume if paused |
| **Two-Finger Drag** (Index + Middle) | Continuous | Pan / translate 3D model | Pan medical image |
| **Fast Horizontal Swipe** (Open hand) | Discrete brisk sweep (1050ms cooldown) | Switch next / previous 3D specimen | Switch next / previous medical scan |

### Conventional Mouse & Keyboard Alternatives

- **3D Mode:** Click structure = Inspect / Stage Quiz answer · Left-drag = Rotate · Right-drag or `Shift`+drag = Pan · Scroll wheel = Zoom · Double-click = Reset · Keys `1`–`6` = Front/Rear/Left/Right/Top/Bottom views.
- **2D Mode:** Left-drag = Pan · Right-drag or `Shift`+drag = Brightness/Contrast · Scroll wheel = Zoom · Double-click = Reset.
- **Global Shortcuts:** `L` = Anatomy Library · `X` = Dissect panel (Explode/Slice/Layers) · `Q` = Anatomy Quiz · `Enter` = Confirm selection/quiz · `T` = Light/Dark theme · `D` = Developer & Graphics Inspector · `M` = Switch 3D/2D · `[` / `]` or `Left`/`Right` arrows = Prev/Next specimen · `+`/`-` = Zoom · `R` = Reset · `C` = Calibrate · `E` = HCI Evaluation Sheet · `F` = Fullscreen · `Space` = Pause/Resume gestures · `?` = Interactive tutorial · `Esc` = Close overlays.

---

## 4. Requirements

- **Node.js** v18+ (tested on Node v24.19.0) and **npm** v9+
- Modern Chromium-based, Firefox, or Edge browser with WebGL2 and WebAssembly support
- Standard USB or built-in laptop webcam (optional: full mouse/keyboard fallback works without a webcam)

---

## 5. Installation & Running

```powershell
# 1. Open the project directory
cd "D:\HCI PROJECT"

# 2. Install dependencies
npm install

# 3. Start the development server
npm run dev
```

Open the URL displayed by Vite (typically **`http://localhost:5173`**) in Chrome or Edge.

### Production Build & Preview

```powershell
npm run build
npm run preview
```

### Automated Unit Tests

```powershell
npm test
```

---

## 6. Technology Stack & Architecture

- **Frontend:** Vanilla ES2020 Modules, HTML5, CSS3, Vite 6
- **3D Computer Graphics:** Three.js (`WebGLRenderer`, `PerspectiveCamera`, `GLTFLoader`, `MeshoptDecoder`, `Matrix4`)
- **Computer Vision:** `@mediapipe/tasks-vision` (`HandLandmarker`) + Browser `getUserMedia` Webcam API
- **Testing:** Vitest + jsdom (31 automated tests covering gestures, virtual cursor pre-pinch freeze, bimanual conflict guards, anatomy metadata, quiz lifecycle, and 3D transforms) + Headless Chrome CDP E2E visual audit

```text
D:\HCI PROJECT\
├── index.html
├── package.json
├── vite.config.js
├── public/
│   ├── wasm/                   # Local MediaPipe WebAssembly runtime
│   ├── models/                 # Local hand_landmarker.task float16 model
│   └── assets/
│       ├── models/             # 6 licensed anatomical GLB models
│       └── images/             # 4 de-identified educational medical scans
├── src/
│   ├── main.js                 # Application coordinator & virtual cursor DOM/3D bridge
│   ├── workspace/
│   │   ├── scene.js            # Three.js WebGL scene, raycast picking, explode, clipping, layers
│   │   ├── modelLoader.js      # GLB/Meshopt loading, material cloning, explode vector setup
│   │   ├── anatomyData.js      # Clinical structure metadata, layer groups, and quiz banks
│   │   ├── quizManager.js      # Gesture-first Anatomy Identification Quiz state machine
│   │   ├── transformations.js  # Explicit 4x4 M = T*R*S matrices, clamping, presets
│   │   └── imageViewer.js      # 2D HTML5 Canvas medical image viewer
│   ├── vision/
│   │   ├── handTracker.js      # Webcam API, MediaPipe HandLandmarker, overlay drawing
│   │   ├── gestureRecognizer.js# Scale/chirality-invariant classifier + conflict-free FSM
│   │   └── calibration.js      # Neutral hand sampling & dead-zone adaptation
│   ├── interaction/
│   │   ├── gestureController.js# Virtual cursor, pre-pinch freeze, smoothing, action mapping
│   │   └── mouseController.js  # Full mouse, wheel, and keyboard fallback
│   ├── ui/
│   │   ├── controls.js         # Library, Dissect, Quiz, Inspector, PiP, & HCI Evaluation Sheet
│   │   ├── feedback.js         # Virtual cursor, Info Card, gesture pill, status & toasts
│   │   └── onboarding.js       # 4-step interactive gesture tutorial & calibration
│   └── styles/
│       └── main.css            # Dual Medical Light & Refined Dark clinical studio theme
└── tests/                      # Vitest automated unit & regression test suite
```

---

## 7. Troubleshooting

- **Camera permission denied:** Click the camera/lock icon in your browser address bar, allow camera access for `localhost`, and click **Enable camera** (or switch to **Mouse** mode).
- **Webcam fails on non-localhost HTTP:** Browsers restrict `getUserMedia` to `https://` or `http://localhost` / `http://127.0.0.1`. Always run via `npm run dev` or `npm run preview` locally.
- **Jittery or overly sensitive hand control:** Run **Calibrate (`C`)** while holding your hand ~50 cm from the camera, ensure front lighting (avoid bright windows directly behind you), and lower the **Sensitivity** slider in the left rail.
- **No GPU acceleration / slow WebGL:** MediaPipe automatically falls back from GPU delegate to CPU delegate if WebGL acceleration is restricted.

---

## 8. Known Limitations

- Single-camera 2D RGB tracking is sensitive to severe backlighting, motion blur, or occluded hands.
- Surgical glove colors that closely match skin or extreme specular reflections can occasionally reduce landmark confidence under poor lighting.
- The 2D viewer supports standard de-identified PNG/JPEG educational slices rather than full multi-frame clinical DICOM (`.dcm`) parsing.
- Physical live webcam gesture trials must be performed interactively by a human operator at demo/evaluation time.

---

## 9. Credits & Documentation

- Complete asset and library attributions: [LICENSES_AND_CREDITS.md](./LICENSES_AND_CREDITS.md)
- Detailed viva Q&A and code explanation: [VIVA_GUIDE.md](./VIVA_GUIDE.md)
- Live instructor demonstration script: [DEMO_SCRIPT.md](./DEMO_SCRIPT.md)
- Formal academic report: [PROJECT_REPORT.md](./PROJECT_REPORT.md)
