# LIFE-LINK platform guide

## Open the training demo

Extract the project ZIP and open `docs/index.html` in a browser. This self-contained edition runs the dashboard, drone inspector and rescue scenarios using training data. Refreshing the tab resets the exercise. The 3D views require WebGL 2.

![LIFE-LINK overview](home.webp)

## Open the demo on a phone

After uploading the project, go to **Settings → Pages → Deploy from a branch** in GitHub. Select the branch containing the project and the **/docs** folder, then save. Once GitHub provides a **Visit site** link, open it in your phone browser. GitHub Pages hosts the training edition. To register browser GPS alerts, run the full platform using the instructions below.

![Flood rescue simulation](flight.webp)

## Full platform features

- A test SOS handset requests browser location permission, displays latitude and longitude and supports cancellation. The server assigns the alert ID and timestamp.
- The dashboard refreshes every four seconds. Select a marker or alert, filter by priority or status, review flagged reports, verify a report or resolve it.
- Flood, earthquake and network-failure scenarios have different terrain conditions. You control the simulated SOS, camera focus, aircraft, relay and command delivery.
- The drone lab supports orbit, zoom, rotor motion, camera presets and an exploded view with ten selectable assemblies.

## 1. Set up on Windows

Install **Python 3.10+** and **Node.js 22.12+** with npm. Download the project ZIP, extract it, and open a terminal in the folder containing this README.

```powershell
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm ci
```

On macOS or Linux, create the environment with `python3 -m venv .venv`, then use `.venv/bin/python` in place of the Windows Python path. Run the same npm command.

## 2. Run the platform

Start the Flask API in the first terminal. It creates the SQLite database and demo records on the first run.

```powershell
.\.venv\Scripts\python.exe backend/app.py
```

Open a **second terminal in the same project folder** and start the frontend.

```sh
npm run dev
```

Open **http://localhost:3000**. Vite forwards requests under `/api` to Flask at `127.0.0.1:5050`. Keep both terminals running. Use Ctrl+C in each terminal to stop. An occupied port can cause Vite to print a different frontend address.

## 3. Run the checks

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
npm run build
```

The Python tests use temporary databases and fixture coordinates. They cover validation, device access, retry deduplication, repeated reports, cancellation, operator updates, nodes and simulation delivery.

## 4. Try an emergency response

1. **For a presentation**, open **3D simulation** and choose **Flood rescue**. Press **Trigger SOS**, then **Locate person**. The rooftop marker pulses and the fixture coordinates appear beside the scene.
2. Press **Launch drone**. When it reaches the resident, activate the relay and send the alert to the command centre. Open the dashboard to see its delivery status and SOS ID. Reset starts a new scene. Completed training reports stay in the database.
3. Select **Earthquake rescue** for rubble and blocked roads, or **Network failure** for a simulated buffered message. Open **Drone lab**, switch to **Exploded**, and select a part to inspect it.
4. **To test browser GPS**, open **SOS Demo**, press the handset button and allow location access. The receipt appears after Flask confirms registration. Open the dashboard in the same browser, select the GPS report, then verify or resolve it. The handset also provides **Cancel SOS**.
5. Test refusal by denying location permission. Test an outage by stopping Flask after the handset loads. If permission is granted, the browser can queue the unsent report. Restart Flask and use **Retry** or keep the page open for automatic retry. Browser location requires localhost or HTTPS.

## 5. How reports are processed

A random browser registration key identifies the demo device. Each tap gets a new request UUID. Retries reuse that UUID so the same request produces one server receipt. The server validates the coordinates, creates the record and returns its timestamp in UTC.

Nearby unresolved reports within 200 metres and 30 minutes can share an incident ID. After three recent requests in a minute, additional nearby reports from the same device can be grouped with a report count and flagged for a human. Distinct locations remain separate. A flag asks for human review.

## 6. Technology and files

| Path | Purpose |
| --- | --- |
| `src/main.jsx`, `src/style.css` | React entry point, navigation, project overview, future architecture and styling |
| `src/sos/`, `src/api.js` | Permission handling, handset, device registration and retry queue |
| `src/dashboard/` | Operator dashboard, map, filters and verification |
| `src/simulation/` | Three scenarios, generated city, aircraft movement and relay animation |
| `src/drone/` | Three.js aircraft geometry and component inspector |
| `backend/` | Flask REST API, SQLite schema, example records and validation |
| `tests/` | Python integration tests |
| `docs/` | GitHub visit banner, screenshots and platform tour |

React, Tailwind CSS, Lucide, Three.js, React Three Fiber and Drei run in the frontend. Python's SQLite support is built in. Exact frontend dependency versions are recorded in the npm lockfile.

## 7. Prototype limitations and next steps

The handset registers **test alerts only**. It does not contact emergency services. A browser without connectivity can preserve an unsent request on that device. It needs a reachable backend to deliver it. The simulation uses explicitly identified training locations. The drone flight, ground stations and relay transmissions are virtual.

The standard dashboard shows sample reports, simulation reports and the current device's GPS reports. A separately configured operator can access other devices' GPS through the API using a server-configured operator token. Keep local databases, tokens and location histories out of GitHub.

Future engineering milestones include physical radio testing, a drone and ground-node store-and-forward protocol, authenticated operator accounts and field validation.

## Update the documentation and demo

Edit the original source files. Run `python scripts/readme-source.py` to refresh the README listings and `npm run build:demo` to regenerate the standalone training page.
