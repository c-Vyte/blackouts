# Operation Blackout

A self-contained browser FPS prototype built with Three.js and synthesized Web Audio. No asset downloads or build step are required.

## Run

Open `index.html` through a local HTTP server (recommended; pointer lock requires a secure context):

```bash
python3 -m http.server 8000 --bind 0.0.0.0
```

## Included

- First-person 3D arena with cover, containers, buildings, stairs, fog, lighting, and collision
- Opening parachute insertion: steer your drop with WASD, land in the arena, then enter combat
- Team Deathmatch, Free-for-All, and Survival modes
- AI opponents that patrol, navigate around cover, investigate/engage, strafe, fire, reload, and respawn
- Five weapons: assault rifle, SMG, shotgun, sniper rifle with scope, and pistol
- ADS zoom, recoil, reloads, weapon switching, crouch, sprint, jump, melee, and frag grenades
- Health, regeneration, damage feedback, killfeed, radar/UAV, killstreaks, and end-of-match stats
- Procedural sound effects, HUD/menu settings, quality/shadow options

## Controls

WASD move · Mouse look · Left click fire · Right click aim · Shift sprint · Shift+C/Ctrl while moving forward to slide · Space jump · C/Ctrl crouch · R reload · 1/2 or Q switch weapon · G grenade · F melee · Esc/P pause · M mute

**Scope:** This is an offline, single-player game with AI-controlled opponents, not networked multiplayer. It borrows familiar FPS mechanics but is an original prototype and is not an official Call of Duty product.
