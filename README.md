# FLOCKERS

FLOCKERS turns scattered browser screens into one continuous scene. One controller scans the displays from above, and each calibrated display renders the part of the scene at its position on the table. The controller and displays are web pages. The session service keeps the registry, layout, timing, and shared media in memory.

## Try it on a Mac

Use Node.js 22.18 or later. The GitHub Pages workflow and container use Node.js 24.

```sh
npm ci
npm test
npm run build
npm run server
```

Open `http://localhost:4100` and create a session. Open the join link in another browser tab or window. For frontend development, run `npm run dev` beside the session service and open the Vite URL.

## GitHub Pages

1. Push the `main` branch to the GitHub repository. In **Settings → Pages**, choose **GitHub Actions** as the source. The included [workflow](.github/workflows/pages.yml) tests, builds, and publishes the static browser app on pushes to `main`. It builds with relative asset URLs so it works under a repository subpath.
2. Start one instance of the session service on a web host that supports WebSockets and HTTPS. The included [Dockerfile](Dockerfile) builds a deployable container. On a Node host use `npm ci && npm run build` to build and `npm run server` to start. The service reads `PORT` (default `4100`). For a dedicated backend, set `FRONTEND_ORIGIN` to the Pages origin, for example `https://YOUR-USER.github.io` without the repository path. Check that `GET /api/health` responds over HTTPS.
3. Set the repository Actions variable `FLOCKERS_API_URL` to the session service's HTTPS origin and rerun the Pages workflow. Alternatively, enter the service address under **Session service** on the Pages home screen. That address is carried in the links for that session.

The public Pages URL serves both roles. Keep the controller URL private and share the QR code or **Copy join link**. The session service uses a single instance because rooms and media are in memory. Restarting the service ends its sessions.

### Quick iPhone test

If the hosted service is still being set up, use a temporary HTTPS tunnel to the Mac. The same local service can serve both the built app and the session API for a test. Keep both processes running and stop the tunnel when done.

```sh
# Separate terminals, after npm ci and npm run build
HOST=127.0.0.1 npm run server
cloudflared tunnel --url http://127.0.0.1:4100
```

On the iPhone, open the HTTPS URL printed by the tunnel and create a session. If Pages is already deployed, you can open Pages instead and enter the tunnel URL as the session service. Open the join link on the Mac and click **Join as a display**. For a second display in this setup, open the join URL directly in another Mac browser window and tile the windows before scanning. Use separate physical screens to validate spatial alignment between devices.

## Run a session

1. Have guests open the join link, tap **Join as a display**, turn up brightness enough for the camera, and leave their screens face up and still. Start with a small cluster. Add displays once the scan succeeds.
2. In the controller, tap **Open camera**, hold it nearly perpendicular to the table, and tap **Scan frame**. Move closer or change the angle slightly if glare hides a marker. **Scan from photo** runs the same detector on a still image of the arrangement.
3. Check the outlines against the drawable areas and uncheck any bad detection. **Apply layout** reveals the selected scene on the recognized displays. Other devices stay on their markers until a new scan. If a display moves or resizes, use **Recalibrate**.
4. Use **Test grid** to check alignment, **Contours** for ambient visuals, **Photograph** for shared stills, or **Particles** for a simulation that travels through the gaps. Tap a calibrated display to spawn a particle. **Live camera** is experimental and sends low-resolution frames while broadcasting.
5. **Clear photo** removes the shared still and **End session** clears the room. Calibration images stay in the controller browser. Photographs and live camera are separate actions. Only share images with the consent of the people in view.

The layout matches the camera viewpoint. A near-overhead scan is the best approximation of the tabletop when viewed from above. If an iPhone dims the marker, raise brightness and check Auto-Lock. When in doubt, keep the first run on the grid or ambient scene over a small arrangement.

## Code map

- `src/shared/geometry.ts` maps normalized display coordinates to an image-derived world.
- `src/client/markers.ts`, `calibration.ts`, and `camera.ts` handle fiducials and camera input.
- `src/client/renderer.ts` applies the same world transform for every mode. `scenes.ts` supplies the scene shaders. Photograph and video use one texture sampling path.
- `src/server/sessions.ts` owns layout revisions, validates calibration, and schedules scene changes. `physics.ts` supplies the server-authoritative particle simulation.
