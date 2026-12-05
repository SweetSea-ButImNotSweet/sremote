# 🔮 Future of SRemote

This document outlines the evolutionary ideas, architectural vision, and roadmap milestones for the SRemote monorepo ecosystem (`@sremote/sdk`, `@sremote/ready2use`, `@sremote/userscript`, and future packages).

> 💡 **Core Philosophy**: Prioritize developer ergonomics (DX), bulletproof cross-origin security & UX clarity, rigorous end-to-end testing, and progressive desktop webview unification before stepping into competitive enterprise showcases.

---

## 🧪 Version 5.x – 6.x — Real-World E2E Test Suite & Comprehensive Documentation Audit

Ensure rock-solid stability and top-tier developer documentation before venturing onto desktop platforms.

- [ ] **Playwright Cross-Origin E2E Test Suite**:
  - Real browser automation running distinct origins (e.g. `http://localhost:3000` parenting `http://127.0.0.1:8080`).
  - Automated testing for `postMessage` handshakes, `MessagePort` lifecycle, disconnect recovery, and event emission without brittle mocks.
- [ ] **Provider Regression Suite**:
  - Continuous smoke testing against third-party player embeds to catch DOM/API changes from platforms early.
- [ ] **Full Documentation Audit & Polish**:
  - Systematically review, update, and align all multilingual guides, API references, recipes, and live demo sandboxes.
- [ ] **Revamp & Fix 11 Demo Showcase Apps (`demo/apps/`)**:
  - Refactor all 11 existing showcase demo apps (`01-simple-player` through `11-gym-ducking`) to adopt the latest unified v4+ Fluent API (`sremote(...)`), remove legacy trailing arguments, and verify cross-origin reliability and polished UX.

---

## 🖥️ Version 6.0 — Dedicated Desktop Environment (`@sremote/desktop`)

Expand SRemote beyond browser tabs into hybrid desktop applications.

- [ ] **`@sremote/desktop` Package**:
  - Dedicated helpers and adapters for desktop webview containers:
    - **Electron**: Interceptors and preload scripts leveraging `webContents.executeJavaScript` / `session.webRequest` to bypass CORS and iframe barriers natively (needs dedicated handling for PiP and Fullscreen cases later).
    - **Tauri**: IPC bridge leveraging custom Webview windows and native event emitters (needs dedicated handling for PiP and Fullscreen cases later).
- [ ] **Starter Templates & Recipes**:
  - Ready-to-use desktop dashboard examples managing multi-stream media playback.

---

## 🌐 Version 7.0 — B2B Expansion & Full Social Media Sweep

Complete broad-spectrum platform coverage and prepare for enterprise integrations.

- [ ] **Remaining Social & Media Platforms**:
  - Sweep and integrate remaining media platforms and specialized video players (e.g. niche streaming services, podcast networks, enterprise video hosts).
- [ ] **B2B & White-label Integration Tooling**:
  - Enhanced compliance, enterprise custom branding hooks for permission prompts, and headless configurations for business embeds.

---

## 🛠️ Version 7.1 — Real-Life Mock Use-Cases & Vertical Showcase Suite

Build a comprehensive suite of real-world end-user application mockups demonstrating SRemote as the core media coordination engine across distinct industries:

- [ ] **EduSync LMS (EdTech Showcase)**:
  - Mock interactive e-learning platform embedding YouTube/Vimeo lecture streams.
  - SRemote enforces study discipline: auto-pauses when students switch tabs to answer quizzes, synchronizes note timestamps, and prevents forward scrubbing until checkpoints are passed.
- [ ] **SyncTheater (Social & Watch Party Showcase)**:
  - Virtual cinema room synchronizing cross-origin player playback among multiple users via WebSockets/WebRTC.
  - SRemote captures frame-accurate playback events and rebroadcasts sub-100ms sync commands across viewer iframes.
- [ ] **LyricalFlow (Karaoke & Language Learning Showcase)**:
  - Real-time lyrics scrolling and singing coach app driven by Spotify, SoundCloud, or YouTube embeds.
  - SRemote provides frame-accurate `timeupdate` callbacks without cross-origin blockage to render word-by-word karaoke highlights.
- [ ] **FocusDeck (Productivity & Ambient Audio Showcase)**:
  - Desktop-style Pomodoro productivity dashboard with embedded Lo-fi streaming widgets.
  - Automatic audio ducking and auto-pause when timers expire without requiring focus on the source tab.
- [ ] **VoiceMedia / A11y Controller (Accessibility Showcase)**:
  - Hands-free, voice/shortcut-driven media controller designed for visually impaired or motor-disabled users.
  - Seamlessly translates global accessibility triggers into unified commands across any video provider on page.

---

## 🏆 Version 7.2 — Innovation Contests (Cuộc thi Sáng tạo KHCN), Commercial Outreach & Monetization

Once the platform is battle-tested, fully documented, and backed by the real-world mock showcases in v7.1:

- [ ] **Science & Tech Innovation Competitions (Cuộc thi Sáng tạo KHCN)**:
  - Prepare technical solution dossier & live presentation leveraging the v7.1 vertical showcases as living proof of concept (SOP handling, FSM MessagePort transport, Selective Event Fallback, accessibility & educational impact).
  - Submit SRemote to regional and national Science & Technology Innovation competitions.
- [ ] **Outreach & Client Acquisition**:
  - Actively pitch and onboard prospective enterprise clients, e-learning platforms, and accessibility software creators.
- [ ] **Open Source Sponsorship & Donation Channels**:
  - **Individual Backers**: GitHub Sponsors, Buy Me a Coffee, Ko-fi, and local payment methods (Momo / VNPay).
  - **Corporate & Open Collective**: Open Collective and Polar.sh for organizational grants and sponsorships.

---

## 🚀 Version 8.0 — Official Web Extension Companion

Graduate from userscript-only bridging to an official, store-distributed browser extension.

- [ ] **Manifest V3 Extension Package (Chrome Web Store & Firefox Add-ons)**:
  - One-click install for mainstream users without requiring Tampermonkey or Violentmonkey.
  - Native communication bridge using `externally_connectable` / extension messaging for enhanced security and tighter browser integration.

---

## 🎮 Side Quest / Satellite Projects

Independent applications and demo vessels in the ecosystem that fuel SRemote's development and serve as real-world origin stories:

- [ ] **Flagship Showcase & Origin Backstory (PJSK Music Player)**:
  - **Algorithm & Asset Adapter Update**: Refresh indexing and parser algorithms to adapt to the new `sekai.best` filesystem structure.
  - **Copyright & Compliance Hardening**: Strip proprietary internal assets and hide sensitive audio extraction/playback features to ensure strict copyright compliance for public competitions and showcases.
  - **Live Proof of Concept**: Serve as the flagship demonstration app proving SRemote's real-world power to sync and control third-party media embeds seamlessly.
