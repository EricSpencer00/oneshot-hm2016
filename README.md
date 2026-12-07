<img width="1233" height="798" alt="Screenshot 2025-12-26 at 6 06 09 PM" src="https://github.com/user-attachments/assets/ea60df98-662b-44ea-abb2-5fbe11604ea3" />

Could one prompt produce a playable stealth game? This is a Hitman 2016-style demo in Three.js, generated in one shot by Claude Opus 4.5 and kept as it came out, with the conversation in `gpt-convo.md`.

- **Stealth.** `StealthSystem.js` tracks how enemies notice the player.
- **Enemy AI.** `EnemyAI.js` drives patrols and reactions.
- **Weapons and player.** `WeaponSystem.js` and `PlayerController.js` handle shooting and movement.
- **Levels and audio.** `LevelBuilder.js` builds the scene and `AudioManager.js` plays sound.

## Run it

```sh
python3 -m http.server 8000
# open http://localhost:8000
```

Claude Opus 4.5 gave me this oneshot Hitman 2016 demo with ThreeJS. Very impressed with what's possible now. 

<img width="1235" height="803" alt="Screenshot 2025-12-26 at 6 07 12 PM" src="https://github.com/user-attachments/assets/dd5df4bd-be28-445c-ac73-51690bca9050" />
<img width="1235" height="803" alt="Screenshot 2025-12-26 at 6 07 55 PM" src="https://github.com/user-attachments/assets/ef3553db-d8ac-4fa9-a3d8-14e063cd95d7" />
<img width="1235" height="803" alt="Screenshot 2025-12-26 at 6 08 19 PM" src="https://github.com/user-attachments/assets/6a8a6f41-fd22-4394-83b7-efe8efea3fda" />
