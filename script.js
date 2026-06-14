const STORAGE_KEY = "canvas-to-calendar:credentials";

const form = document.getElementById("canvas-form");
const domainInput = document.getElementById("canvas-domain");
const tokenInput = document.getElementById("canvas-token");
const rememberMeInput = document.getElementById("remember-me");
const statusEl = document.getElementById("status");
const loadBtn = document.getElementById("load-btn");

const assignmentsCard = document.getElementById("assignments-card");
const assignmentsList = document.getElementById("assignments-list");
const selectAllBtn = document.getElementById("select-all-btn");
const selectNoneBtn = document.getElementById("select-none-btn");
const hideCompletedInput = document.getElementById("hide-completed");

const exportCard = document.getElementById("export-card");
const downloadBtn = document.getElementById("download-btn");

let fetchedAssignments = []; // { id, courseName, name, dueAt, htmlUrl, submitted, description }

init();

function init() {
  const saved = loadCredentials();
  if (saved) {
    domainInput.value = saved.domain;
    tokenInput.value = saved.token;
  }
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();

  const domain = normalizeDomain(domainInput.value.trim());
  const token = tokenInput.value.trim();

  if (!domain || !token) return;

  if (rememberMeInput.checked) {
    saveCredentials(domain, token);
  } else {
    clearCredentials();
  }

  await loadAssignments(domain, token);
});

selectAllBtn.addEventListener("click", () => setAllCheckboxes(true));
selectNoneBtn.addEventListener("click", () => setAllCheckboxes(false));
hideCompletedInput.addEventListener("change", renderAssignments);

downloadBtn.addEventListener("click", () => {
  const selected = getSelectedAssignments();
  if (selected.length === 0) {
    setStatus("Select at least one assignment to export.", "error");
    return;
  }
  const ics = buildICS(selected);
  downloadFile("canvas-assignments.ics", ics);
});

function normalizeDomain(domain) {
  return domain
    .replace(/^https?:\/\//, "")
    .replace(/\/+$/, "");
}

function setStatus(message, type = "") {
  statusEl.textContent = message;
  statusEl.className = "status" + (type ? " " + type : "");
}

function saveCredentials(domain, token) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ domain, token }));
}

function loadCredentials() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function clearCredentials() {
  localStorage.removeItem(STORAGE_KEY);
}

async function canvasFetch(domain, token, path) {
  const url = `https://${domain}${path}`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    throw new Error(`Canvas returned ${res.status} for ${path}`);
  }

  return res.json();
}

async function canvasFetchAllPages(domain, token, path) {
  let results = [];
  let url = `https://${domain}${path}`;

  while (url) {
    const res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      },
    });

    if (!res.ok) {
      throw new Error(`Canvas returned ${res.status} for ${url}`);
    }

    const data = await res.json();
    results = results.concat(data);

    const link = res.headers.get("Link") || "";
    const match = link.split(",").find((part) => part.includes('rel="next"'));
    url = match ? match.split(";")[0].trim().slice(1, -1) : null;
  }

  return results;
}

async function loadAssignments(domain, token) {
  loadBtn.disabled = true;
  setStatus("Loading courses…");
  assignmentsCard.classList.add("hidden");
  exportCard.classList.add("hidden");
  fetchedAssignments = [];

  try {
    const courses = await canvasFetchAllPages(
      domain,
      token,
      "/api/v1/courses?enrollment_state=active&per_page=50"
    );

    if (!courses.length) {
      setStatus("No active courses found.", "error");
      return;
    }

    setStatus(`Found ${courses.length} course(s). Loading assignments…`);

    for (const course of courses) {
      const courseName = course.name || `Course ${course.id}`;
      let assignments;
      try {
        assignments = await canvasFetchAllPages(
          domain,
          token,
          `/api/v1/courses/${course.id}/assignments?per_page=100&include[]=submission`
        );
      } catch {
        continue; // skip courses we don't have access to list assignments for
      }

      for (const a of assignments) {
        if (!a.due_at) continue; // skip assignments with no due date

        fetchedAssignments.push({
          id: `${course.id}-${a.id}`,
          courseName,
          name: a.name,
          dueAt: a.due_at,
          htmlUrl: a.html_url,
          submitted: !!(a.submission && a.submission.workflow_state !== "unsubmitted"),
          description: a.description || "",
        });
      }
    }

    fetchedAssignments.sort((x, y) => new Date(x.dueAt) - new Date(y.dueAt));

    if (!fetchedAssignments.length) {
      setStatus("No assignments with due dates were found.", "error");
      return;
    }

    setStatus(`Loaded ${fetchedAssignments.length} assignment(s).`, "success");
    renderAssignments();
    assignmentsCard.classList.remove("hidden");
    exportCard.classList.remove("hidden");
  } catch (err) {
    console.error(err);
    setStatus(
      "Couldn't load Canvas data. Double-check your domain and token. " +
        "Note: some Canvas instances block direct browser requests (CORS), " +
        "in which case this tool can't be used without a small backend proxy. " +
        `(${err.message})`,
      "error"
    );
  } finally {
    loadBtn.disabled = false;
  }
}

function renderAssignments() {
  const hideCompleted = hideCompletedInput.checked;
  assignmentsList.innerHTML = "";

  const byCourse = new Map();
  for (const a of fetchedAssignments) {
    if (hideCompleted && a.submitted) continue;
    if (!byCourse.has(a.courseName)) byCourse.set(a.courseName, []);
    byCourse.get(a.courseName).push(a);
  }

  for (const [courseName, assignments] of byCourse) {
    const group = document.createElement("div");
    group.className = "course-group";

    const heading = document.createElement("h3");
    heading.textContent = courseName;
    group.appendChild(heading);

    for (const a of assignments) {
      const row = document.createElement("label");
      row.className = "assignment-row";

      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = true;
      checkbox.dataset.id = a.id;

      const textWrap = document.createElement("div");
      const dueDate = new Date(a.dueAt);
      textWrap.innerHTML = `${escapeHtml(a.name)}${
        a.submitted ? " ✅" : ""
      }<div class="meta">Due ${dueDate.toLocaleString()}</div>`;

      row.appendChild(checkbox);
      row.appendChild(textWrap);
      group.appendChild(row);
    }

    assignmentsList.appendChild(group);
  }

  if (byCourse.size === 0) {
    assignmentsList.innerHTML = "<p>No assignments to show.</p>";
  }
}

function setAllCheckboxes(checked) {
  assignmentsList
    .querySelectorAll('input[type="checkbox"]')
    .forEach((cb) => (cb.checked = checked));
}

function getSelectedAssignments() {
  const selectedIds = new Set();
  assignmentsList
    .querySelectorAll('input[type="checkbox"]:checked')
    .forEach((cb) => selectedIds.add(cb.dataset.id));

  return fetchedAssignments.filter((a) => selectedIds.has(a.id));
}

function escapeHtml(str) {
  const div = document.createElement("div");
  div.textContent = str;
  return div.innerHTML;
}

function toICSDate(dateStr) {
  const d = new Date(dateStr);
  const pad = (n) => String(n).padStart(2, "0");
  return (
    `${d.getUTCFullYear()}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

function foldLine(line) {
  // iCal lines should be folded at 75 octets
  const chunks = [];
  let current = line;
  while (current.length > 75) {
    chunks.push(current.slice(0, 75));
    current = " " + current.slice(75);
  }
  chunks.push(current);
  return chunks.join("\r\n");
}

function escapeICSText(str) {
  return String(str)
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function buildICS(assignments) {
  const lines = [];
  lines.push("BEGIN:VCALENDAR");
  lines.push("VERSION:2.0");
  lines.push("PRODID:-//canvas-to-calendar//EN");
  lines.push("CALSCALE:GREGORIAN");

  const now = toICSDate(new Date().toISOString());

  for (const a of assignments) {
    const due = new Date(a.dueAt);
    const dueICS = toICSDate(a.dueAt);

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:${a.id}@canvas-to-calendar`);
    lines.push(`DTSTAMP:${now}`);
    lines.push(`DTSTART:${dueICS}`);
    lines.push(`DTEND:${dueICS}`);
    lines.push(foldLine(`SUMMARY:${escapeICSText(a.name)} (${escapeICSText(a.courseName)})`));
    if (a.htmlUrl) {
      lines.push(foldLine(`URL:${a.htmlUrl}`));
      lines.push(foldLine(`DESCRIPTION:${escapeICSText(a.htmlUrl)}`));
    }
    // Reminder 1 day before
    lines.push("BEGIN:VALARM");
    lines.push("ACTION:DISPLAY");
    lines.push("DESCRIPTION:Reminder");
    lines.push("TRIGGER:-P1D");
    lines.push("END:VALARM");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}

function downloadFile(filename, content) {
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  setStatus("Calendar file downloaded.", "success");
}
