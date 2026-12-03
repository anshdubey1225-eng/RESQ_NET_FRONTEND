# RESQNET — Emergency Response Management System

**Tagline:** *"Every Second Counts."*  
**Team:** Electro Empire (`Ansh Dubey` | `Anshumaan Shankar` | `Aditya Pimparkar`)  
**Event:** DEV OR DIE – Web Development Track, MNNIT Allahabad  
**Problem Statement 01:** *Operation: Save New York – Emergency Response & Disaster Management*

> **Hackathon Simulation Disclaimer:** RESQNET is an educational prototype demonstrating centralized emergency coordination using simulated New York City data stored in the browser. It **never** contacts real emergency services (`911`), and browser-based `localStorage` login is simulated authentication—not production-grade security.

---

## 1. Quick Start (VS Code Live Server)

No Node.js build step, database installation, or paid API keys are required.

1. Open the project folder (`electro empire`) in **Visual Studio Code**.
2. Install the **Live Server** extension (`ritwickdey.LiveServer`).
3. Right-click `index.html` and choose **Open with Live Server**.
4. The app opens at `http://127.0.0.1:5500/index.html` and automatically seeds 18 fictional NYC incidents, 7 response teams, 4 demo accounts, initial notifications, and audit history on first launch.

*(Optional)* To run automated unit tests for core JS modules using Node.js:
```bash
node tests/run-tests.js
```

---

## 2. Demo Login Credentials

All three core roles are available on `login.html` with one-click **Fill** and **Sign In** controls:

| Role | Name | Email | Password | Permissions |
| :--- | :--- | :--- | :--- | :--- |
| **Citizen / Reporter** | Maya Lin | `citizen@resqnet.demo` | `Citizen@123` | Report emergencies & track submitted incidents |
| **Emergency Coordinator** | Alex Mercer | `coordinator@resqnet.demo` | `Coord@123` | Dashboard, Priority Board, Triage, Team Dispatch, Duplicate Merge, Analytics, CSV Export |
| **Response Team Member** | Capt. Elena Vance (`TM-01`) | `responder@resqnet.demo` | `Respond@123` | View dashboard/teams & update assigned incidents (`Dispatched → In Progress → Resolved`) |
| **Alt Responder** | Dr. Marcus Cole (`TM-02`) | `medic@resqnet.demo` | `Respond@123` | Update incidents assigned to `Metro Trauma Unit 7` |

---

## 3. System Architecture & File Structure

RESQNET uses a modular, framework-free client architecture built with HTML5, CSS3, and Vanilla JavaScript:

```text
electro empire/
├── index.html          # Public landing page, workflow overview, live stats
├── login.html          # Role-based demo login & visible credentials
├── dashboard.html      # Main Command Dashboard (KPIs, Leaflet map, charts, queue)
├── report.html         # Citizen/staff emergency form + clickable map picker
├── incidents.html      # Coordinator Priority Board (table/cards, triage, duplicate merge)
├── teams.html          # Response team readiness & specialization-matched dispatch
├── tracking.html       # 4-stage lifecycle tracker, progress notes, citizen lookup
├── analytics.html      # Chart.js analytics dashboard + date/borough filters + CSV export
├── notifications.html  # Local cross-tab alert feed & chronological audit trail
├── css/
│   ├── global.css      # CSS variables, dark navy/charcoal theme, badges, modals, toasts
│   ├── dashboard.css   # Page layouts (hero, KPI cards, map, stepper, timeline)
│   └── responsive.css  # Desktop, tablet, and mobile drawer breakpoints
├── js/
│   ├── utils.js        # HTML escaping, IDs, durations, Haversine distance, CSV export
│   ├── storage.js      # LocalStorage CRUD, JSON corruption recovery, cross-tab sync
│   ├── priority.js     # Smart Priority Score (0–100), lifecycle guards, duplicate matching
│   ├── seed.js         # First-launch seeding (18 NYC incidents, 7 teams) & Reset Data
│   ├── auth.js         # Simulated login, role guards, dynamic sidebar navigation shell
│   ├── notifications.js# Topbar bell, toast alerts, storage-event sync, audit view
│   ├── map.js          # Leaflet + OpenStreetMap NYC markers & NYC Borough Grid fallback
│   ├── dashboard.js    # Dynamic KPI calculation, top priority queue, summary charts
│   ├── report.js       # Form validation, map pin sync, duplicate preview, submission
│   ├── incidents.js    # Sorting, search/filters, severity override, merge workflow
│   ├── teams.js        # Team availability locking & category-to-specialisation matching
│   ├── tracking.js     # Strict Reported → Dispatched → In Progress → Resolved updates
│   └── analytics.js    # 6 dynamic Chart.js visualizations & empty-state handling
├── assets/
│   └── logo.svg        # Original RESQNET Shield + Pulse SVG logo
├── tests/
│   └── run-tests.js    # Node.js unit test suite for core logic
├── README.md
└── FEATURES.md
```

---

## 4. Smart Priority Scoring Formula

Every incident receives an automated, deterministic priority score from **0 to 100** calculated by `calculatePriorityScore()` in `js/priority.js`.

$$\text{Priority Score} = \min\Big(100,\; W_{\text{severity}} + \min\big(25,\; \text{round}(\sqrt{P} \times 3.5)\big) + \min\big(15,\; \lfloor T_{\text{wait}} / 8 \rfloor\big)\Big)$$

1. **Severity Weight ($W_{\text{severity}}$, max 60 pts — dominant factor):**
   - `Critical`: **60** · `High`: **42** · `Medium`: **24** · `Low`: **10**
2. **People Affected ($P$, max 25 pts):**
   - Square-root scaling so mass-casualty reports escalate rapidly without eclipsing small life-safety critical reports (1 person = +4, 15 = +14, 50+ = +25).
3. **Waiting Duration ($T_{\text{wait}}$, max 15 pts):**
   - Adds **+1 point every 8 minutes** while the incident remains active (`Reported`, `Dispatched`, or `In Progress`), capping at +15 after 2 hours. Recalculated automatically every 60 seconds.

*Disclaimer:* This is a transparent rule-based simulation formula for hackathon demonstration—**not** a medically validated or AI-powered triage system. Coordinators can manually override severity with a mandatory recorded reason.

---

## 5. Key JavaScript Functions Explained (For Judges)

- **`ResqStorage.readJson()` & `updateItem()` (`js/storage.js`):** Safely wraps `localStorage.getItem` / `setItem` in `try/catch` blocks so corrupted JSON never crashes the app, and dispatches a `resqnet:data-changed` event (alongside the browser `storage` event) so UI components and open tabs refresh automatically.
- **`ResqPriority.calculatePriorityScore()` (`js/priority.js`):** Computes the transparent 0–100 score using severity, affected count, and active waiting time, returning both the total score and a human-readable breakdown string shown in the coordinator modal.
- **`ResqPriority.findPotentialDuplicates()` (`js/priority.js`):** Compares a report against active incidents using emergency category match (+35), Haversine geographic proximity within 1.2 km (+30), time proximity (+15), and keyword overlap (+25) to surface suspected duplicates for coordinator review without deleting original reports.
- **`ResqTeamsPage.assignTeamToIncident()` (`js/teams.js`):** Enforces the no-double-booking rule by checking `team.availability === 'Available'` and `incident.status === 'Reported'` before atomically marking the team `Busy` and moving the incident to `Dispatched`.
- **`ResqTrackingPage.updateIncidentStatus()` (`js/tracking.js`):** Validates transitions against `VALID_TRANSITIONS` (`Reported → Dispatched → In Progress → Resolved`) so invalid jumps (like `Reported → Resolved`) are blocked, and automatically releases the assigned team back to `Available` when resolved.
- **`ResqUtils.escapeHtml()` (`js/utils.js`):** Escapes HTML special characters (`<`, `>`, `&`, `"`, `'`) before rendering any user-entered text into DOM templates, preventing XSS injection.

---

## 6. Three-Teammate Division of Work (Team Electro Empire)

1. **Teammate 1 — Frontend & UI/UX Architecture (`Ansh Dubey`):**
   - Design system (`css/global.css`, `css/dashboard.css`, `css/responsive.css`), `assets/logo.svg`, `index.html`, `login.html`, `report.html`, accessibility, mobile sidebar drawer, and form validation UX.
2. **Teammate 2 — Core State, Auth & Workflow Logic (`Anshumaan Shankar`):**
   - `js/storage.js`, `js/seed.js`, `js/auth.js`, `js/incidents.js`, `js/teams.js`, `js/tracking.js`, strict lifecycle state machine, team availability locking, and `tests/run-tests.js`.
3. **Teammate 3 — Advanced Analytics, Map & Scoring (`Aditya Pimparkar`):**
   - `js/map.js` (Leaflet + OpenStreetMap + NYC Borough Grid fallback), `js/priority.js` (Smart Priority Scoring + Duplicate Detection/Merge), `js/analytics.js` (Chart.js visualizations + CSV export), and `js/notifications.js` (real-time local cross-tab alerts & audit log).

---

## 7. Three-Minute Hackathon Demonstration Script

- **0:00 – 0:30 | Hook & Landing (`index.html`):** Introduce **RESQNET** (*"Every Second Counts."*) built for *Operation: Save New York*. Point out the dark command-center UI, the 5-stage workflow (`Report → Triage → Assign → Track → Resolve`), and live simulated stats.
- **0:30 – 1:05 | Citizen Reporting (`login.html` → `report.html`):** Sign in as Citizen `Maya Lin`. Show form validation, click the NYC map to auto-fill coordinates, and submit a **Critical Fire** emergency. Point out the instant Critical Alert toast and unique Incident ID.
- **1:05 – 1:55 | Coordinator Triage & Dispatch (`dashboard.html` → `incidents.html` → `teams.html`):** Switch to Coordinator `Alex Mercer`. Show dynamically computed KPIs, Leaflet map markers, and the Priority Board where the new Critical incident jumps to the top. Open **Manage** to show the Smart Priority Score breakdown and Duplicate Detection (e.g., `INC-1001` vs `INC-1005`). Dispatch **Manhattan Engine 42** (highlighted as *Recommended Match*) and show it automatically locks as **Busy**.
- **1:55 – 2:35 | Responder Field Updates (`tracking.html`):** Sign in as `Capt. Elena Vance`. Advance the incident `Dispatched → In Progress → Resolved` with timestamped notes. Switch to `teams.html` to prove the team automatically became **Available** again with +1 completed mission.
- **2:35 – 3:00 | Analytics, Persistence & Wrap (`analytics.html` → `notifications.html`):** Show the 6 live Chart.js charts, borough filter, CSV export, and full Audit History—then refresh the browser to confirm LocalStorage persistence.

---

## 8. Known Limitations

- **Single-Browser Persistence:** Data lives in `localStorage` on the user's browser; clearing site data resets it, and data is not shared across separate physical devices without a backend API.
- **Local Cross-Tab Alerts:** Notifications synchronize across tabs on the same browser origin via the native `storage` event rather than WebSockets or push servers.
- **Simulated Authentication:** Demo accounts validate client-side against `localStorage` for hackathon demonstration and must not be used with real passwords or personal data.
- **External CDN Assets:** Leaflet, Chart.js, Lucide Icons, and OpenStreetMap tiles load via public CDNs when online; if map tiles are unavailable offline, RESQNET switches automatically to its interactive NYC Borough Grid fallback.
