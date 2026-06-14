# Canvas → Apple Calendar

A small static website that connects to your Canvas LMS account, lists your
upcoming assignments, and exports them as an `.ics` file you can import or
subscribe to in Apple Calendar (Mac, iPhone, iPad).

Everything runs in your browser — your Canvas access token is stored only in
your browser's `localStorage` and is sent only directly to your Canvas
domain's API. No backend, no third-party server.

## Usage

1. Open `index.html` (or the deployed GitHub Pages URL).
2. Enter your Canvas domain, e.g. `school.instructure.com`.
3. Generate a Canvas API access token:
   - Log in to Canvas → click your profile picture → **Account** → **Settings**
   - Scroll to **Approved Integrations** → click **+ New Access Token**
   - Give it a purpose name, leave the expiry blank (or set one), and click
     **Generate Token**
   - Copy the token immediately — Canvas only shows it once.
4. Paste the token into the site and click **Load Assignments**.
5. Select which assignments you want, then click **Download .ics file**.
6. Import the file into Apple Calendar:
   - **Mac**: double-click the file, or Calendar → File → Import.
   - **iPhone/iPad**: open the file from the Files app and tap "Add All".

Since this is a static site, the `.ics` file is a one-time snapshot. Re-run
the steps whenever you want updated due dates.

## A note on CORS

Some Canvas instances restrict cross-origin browser requests (CORS). If
"Load Assignments" fails with a network error even though your domain/token
are correct, your school's Canvas instance may not allow direct browser
access to its API. In that case a small server-side proxy would be needed —
this is not included in this static version.

## Deploying to GitHub Pages

1. Push this folder to a GitHub repository.
2. In the repo, go to **Settings → Pages**.
3. Under "Build and deployment", set **Source** to "Deploy from a branch",
   choose your branch (e.g. `main`) and root folder (`/`).
4. Save — your site will be published at
   `https://<username>.github.io/<repo-name>/`.

## Files

- `index.html` — page structure and form
- `style.css` — styling
- `script.js` — Canvas API calls, assignment list rendering, and `.ics`
  generation
