# FLOCKERS

FLOCKERS turns scattered browser screens into one continuous scene. One controller scans the displays from above, and each calibrated display renders the part of the scene at its position on the table.

## Run a session

1. Open [FLOCKERS](https://gramaziokohler.github.io/flockers/) on the controller, ideally the iPhone, and choose **Create a session**. Keep that tab open while using the room.
2. On each display, scan the QR code, or open FLOCKERS and type the six-character code from the controller under **Got a code?**. Then tap **Join as a display**. Raise brightness enough for the camera and place the displays face up. Start with the Mac as one display and add phones once the first scan works.
3. On the controller, tap **Open camera**, hold it nearly perpendicular to the screens, and tap **Scan frame**. Move closer or change the angle slightly if glare hides a marker. **Scan from photo** runs the same detector on a still image of the arrangement.
4. Check the outlines against the drawable areas and uncheck any bad detection. **Apply layout** reveals the scene on the recognized displays. Other devices stay on their markers until a new scan. If a display moves or resizes, use **Recalibrate**.
Guests who are not displays can still send pictures: switch the controller's join card to **Photo drop** and share that QR or link, or have them enter the code on the home page and tap **drop a photo**. Dropped photos wait in a queue under the scene controls until the controller taps **Show** (or turns on **Show new drops straight away**). Nothing is uploaded to a server; photos travel straight to the controller's browser.

5. Use **Test grid** to check alignment, **Contours** for ambient visuals, **Photograph** for shared stills, or **Particles** for a simulation that travels through the gaps. Tap a calibrated display to spawn a particle. **Live camera** is experimental and sends low-resolution frames while broadcasting.
6. **Clear photo** removes the shared still and **End session** clears the room. Calibration images stay in the controller browser. Only share photographs or video with the consent of the people in view.

The layout matches the camera viewpoint. A near-overhead scan gives the best approximation of the tabletop. If a display dims its marker, raise brightness and check its screen-lock settings.

## How devices connect

GitHub Pages serves the static app. Trystero uses Nostr relays to introduce browsers, and then WebRTC carries session state, scene timing, photographs and video directly between the controller and displays. Keep the controller's URL private and share the join link. The controller tab holds the room in memory, so reloading it clears its layout and media. [Trystero](https://github.com/dmotz/trystero)

Start on the same Wi-Fi if possible. Discovery needs Internet access and may take several seconds. Networks that block peer connections can prevent displays from joining. Using another network or a phone hotspot can help.

Two tabs on one Mac always connect, so they do not test this. Phones on mobile data, or on Wi-Fi that isolates clients (eduroam, many bar and guest networks), need a TURN relay. To use one, set the repository Actions variables `FLOCKERS_TURN_URLS` (comma-separated, e.g. `turn:host:3478,turns:host:443?transport=tcp`) and `FLOCKERS_TURN_USERNAME`, and the secret `FLOCKERS_TURN_CREDENTIAL`, then rerun the Pages workflow. The credential is part of the public bundle, so use one with a usage cap. For local builds, set `VITE_TURN_URLS`, `VITE_TURN_USERNAME` and `VITE_TURN_CREDENTIAL`. If a display finds the session but cannot connect, it shows a message instead of waiting silently.

## Development and deployment

Use Node.js 22.18 or later. Install, test, and run the static development server locally.

```sh
npm ci
npm test
npm run dev
```

For a production build, run `npm run build`. The [Pages workflow](.github/workflows/pages.yml) tests and publishes `dist` on pushes to `main`. Browser camera access uses HTTPS, with `localhost` available for testing on the Mac itself.

## Code map

- `src/shared/geometry.ts` maps normalized display coordinates to an image-derived world.
- `src/client/markers.ts`, `calibration.ts`, and `camera.ts` handle fiducials and camera input.
- `src/client/renderer.ts` applies the same world transform for every mode. `scenes.ts` supplies the scene shaders. Photograph and video use one texture sampling path.
- `src/client/peers.ts` discovers peers, verifies the controller's identity, and exchanges room data. `src/shared/session.ts` owns layout revisions, validates calibration, and schedules scene changes. `physics.ts` runs the simulation in the controller tab.

Join codes are derived from the controller's public key, and the session room is derived from the code. A display that joins by code accepts the controller only if the key it presents hashes to that code and signs the handshake. Long links that include the key still work.
