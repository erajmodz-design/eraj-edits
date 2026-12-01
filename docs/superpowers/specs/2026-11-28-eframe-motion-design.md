# Eframe 0.13: motion and smoothness (design)

Owner: "Не хватает плавность" (screen recording `Ошибки.mp4`, 2026-11-28), reference: Telegram's smoothness, Alight Motion.
Status: approved by the owner 2026-11-28 ("Да, делай"), built in 0.13.0.

## Intent
Every move in the app must feel like Telegram: fast, continuous, nothing appears or disappears in one frame, nothing jumps.

## Goals
1. **Opening a project / settings (Telegram push).** The new screen slides in from the right (0.25 s, ease-out);
   the menu slides ~25 % to the left and dims under it. Back = the same in reverse. Swipe from the left edge drags the
   screen back with the finger; let go past ~35 % or with a quick flick and it closes, otherwise it snaps back.
2. **Bottom windows (Новый проект, project menu, sort, "+").** Slide up with a soft spring (~0.32 s, slight overshoot),
   the background darkens smoothly; closing is animated too (today they vanish in one frame). Drag the window down
   with the finger to close it.
3. **Keyboard never makes windows jump.** "Переименовать" and "Новый проект" appear already above the keyboard and
   follow it smoothly (fixes 17→18 s and 118→119 s in the recording).
4. **Drop-down lists don't move the window** (Частота кадров / Фон made the whole sheet jump, 125 s / 128 s).
5. **Search:** the keyboard's search key hides the keyboard and keeps the results (48-92 s).
6. **Toasts** ("Копия создана") appear above the dock, never over the tools (21 s).
7. Card press stays as in 0.12.2 (lift after a short hold, no glow).

## Non-goals
- The launch (logo drawing) - approved, untouched. The 3 s graphite in the recording was a warm start (owner).
- Editor tools, timeline, new features (auto-subtitles etc.).

## Anti-goals
- Animations that make the app feel slower: nothing longer than ~0.35 s, every motion interruptible.
- Stutter on the owner's Redmi Note 13: animate only position and transparency (GPU), never layout.

## Approaches
- **A. Animate inside the web app (chosen, the only sensible way).** All screens live in one WebView, so the
  transitions are CSS/JS: transforms + opacity, finger tracking with pointer events.
- B. Native Android screen transitions - not possible without splitting the editor into separate Android screens
  (a full rewrite, already declined by the owner).

## Left to the builder
Exact curves and durations within the limits above; keep `prefers-reduced-motion` working; check every step in a
browser at phone size, then one APK (0.13.0) for the owner's phone.
