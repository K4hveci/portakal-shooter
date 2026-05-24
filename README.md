# Portakal Hunter 🎯🍊

A high-fidelity, Aimlabs-style fruit shooter game built as a parody of a video streaming website. The site adapts a dark-themed layout, parody comments, related "video" recommendations, and verified uploader profiles around a fully interactive 2D canvas shooting arena.

## 🎮 Gameplay & Rules

* **Start State**: You begin the game with **3 lives**.
* **Good Targets (Portakals)**: Shoot the orange fruit (Portakals) to score **+10 points**.
* **Decoy Targets**: Avoid shooting other fruits (apples, bananas, strawberries, grapes). Shooting a decoy fruit deducts **1 life**.
* **Miss Penalty**: If a Portakal shrinks and fades away completely without being shot, you lose **1 life**. Decoy fruits can be safely ignored; they disappear without penalty.
* **Game Over**: The round ends when your lives drop to `0`. The game checks and updates your **High Score** (stored locally).

---

## ⚡ Key Features

* **HTML5 Canvas Engine**: Responsive, high-performance rendering featuring dynamic juice particle explosions, fading background splat decals, and miss/hit markings.
* **Parody Aesthetic**: Includes custom headers, search bars, verified creators (`PortakalLover69`), mock video player controls, likes/dislikes ratio, and funny community comments.
* **Web Audio API Synthesizer**: Fully integrated sound effects (clicks for gunshots, squishy pops for splats, error buzzers, and a level-down game-over sound sequence) generated programmatically without loading heavy external audio files.
* **Aimlabs-Style Controls**:
  * **Pointer Lock API**: Lock your mouse to the canvas for a true aim-training experience.
  * **Mouse Sensitivity**: Dynamically scale cursor tracking using the custom slider.
  * **Crosshair Customization**: Adjust your custom crosshair's color and diameter from the dashboard.
* **Multiple Game Modes**:
  * **Classic**: Standard spawn speed and target sizes.
  * **Speedrun**: Fast spawning and rapid target shrinking to test reflexes.
  * **Precision**: Tiny target spawns to test micro-adjustments.
* **Local Storage Integration**: Saves and displays your top high scores persistently.

---

## 🛠️ Project Structure

```
portakal-shooter/
├── index.html       # Primary page structure, layout, and settings panels
├── styles.css       # Custom dark-theme stylings and responsive design layouts
├── game.js          # Main game loop, rendering vectors, audio synth, and HUD
└── icon.png         # Tab favicon logo custom asset
```

---

## 🚀 Running Locally

Because the game uses **Pointer Lock API** and security configurations on modern browsers, it is recommended to run the project using a local HTTP server instead of opening the HTML file directly:

1. Navigate to the project folder:
   ```bash
   cd portakal-shooter
   ```
2. Start a lightweight server (e.g., Python):
   ```bash
   python3 -m http.server 8000
   ```
3. Open your browser and go to:
   ```
   http://localhost:8000
   ```

---

## ⚙️ Customization Dashboard

Adjust these controls inside the **Game Settings & Customization** panel beneath the player to fit your style:
* **Mouse Sensitivity**: Range `0.1` to `5.0`.
* **Game Mode**: Toggle between *Classic*, *Speedrun*, and *Precision*.
* **Crosshair Color & Size**: Use the color picker and range slider.
* **Synthesizer sound effects**: Checkbox to toggle audio.
* **Fullscreen**: Press the expand icon on the video player control bar to play in fullscreen. Press `Esc` to exit.
