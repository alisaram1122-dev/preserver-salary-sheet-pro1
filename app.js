
"use strict";

const $ = id => document.getElementById(id);
const DB_KEY = "PRESERVER_PAYROLL_DATABASE_V1";

const defaultDB = {
  password: "admin123",
  rate: 0.52,

  settings: {
    company: "Preserver Trans LLC",
    manager: "Saim Ali",
    designation: "Administrator",
    theme: "navy",
    font: "Inter",
    fontSize: "15px",
    fontStyle: "normal"
  },

  drivers: [],
  salaries: [],
  deleted: []
};

let db;

try {
  db = Object.assign(
    {},
    defaultDB,
    JSON.parse(localStorage.getItem(DB_KEY) || "{}")
  );
} catch {
  db = JSON.parse(JSON.stringify(defaultDB));
}

db.settings = Object.assign({}, defaultDB.settings, db.settings);
db.drivers = Array.isArray(db.drivers) ? db.drivers : [];
db.salaries = Array.isArray(db.salaries) ? db.salaries : [];
db.deleted = Array.isArray(db.deleted) ? db.deleted : [];

let reportResults = [];

const money = n =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD"
  }).format(Number(n) || 0);

const number = id => Number($(id).value) || 0;

const uid = () =>
  window.crypto?.randomUUID?.() ||
  "ID-" + Date.now() + "-" + Math.random().toString(36).slice(2);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function saveDB() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    return true;
  } catch (error) {
    toast("Storage error. Export your records and check browser storage.");
    console.error(error);
    return false;
  }
}

function toast(message) {
  $("toast").textContent = message;
  $("toast").classList.add("show");

  clearTimeout(toast.timer);

  toast.timer = setTimeout(() => {
    $("toast").classList.remove("show");
  }, 2500);
}

function getDriver(id) {
  return db.drivers.find(d => d.id === id);
}

function getTotals(records = db.salaries) {
  return records.reduce((total, r) => {
    total.miles += Number(r.miles) || 0;
    total.gross += Number(r.gross) || 0;
    total.fine += Number(r.fine) || 0;
    total.advance += Number(r.advance) || 0;
    total.net += Number(r.net) || 0;
    return total;
  }, {
    miles: 0,
    gross: 0,
    fine: 0,
    advance: 0,
    net: 0
  });
}

/* LOGIN */

$("loginForm").addEventListener("submit", event => {
  event.preventDefault();

  if ($("loginPassword").value !== db.password) {
    $("loginError").textContent = "Incorrect password.";
    return;
  }

  $("loginScreen").classList.add("hidden");
  $("application").classList.remove("hidden");

  applySettings();
  renderAll();

  $("loginError").textContent = "";
  $("loginPassword").value = "";
});

$("logoutBtn").addEventListener("click", () => {
  $("application").classList.add("hidden");
  $("loginScreen").classList.remove("hidden");
  $("loginPassword").value = "";
});

/* NAVIGATION */

function openPage(page) {
  document.querySelectorAll(".page").forEach(section => {
    section.classList.remove("active");
  });

  $(page).classList.add("active");

  document.querySelectorAll(".nav").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === page
    );
  });

  const titles = {
    dashboard: "Dashboard",
    salary: "Create Salary",
    drivers: "Drivers",
    history: "Salary History",
    reports: "Payroll Reports",
    deleted: "Deleted Records",
    settings: "Settings"
  };

  $("pageTitle").textContent = titles[page] || page;

  if (page === "salary") populateDrivers();
  if (page === "reports") generateReport();
  if (page === "deleted") {
    $("deletedContent").classList.add("hidden");
  }
}

document.querySelectorAll(".nav").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.page);
  });
});

document.querySelectorAll("[data-open]").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.open);
    if (button.dataset.open === "salary") clearSalaryForm();
  });
});

/* DRIVER OPTIONS */

function populateDrivers() {
  const activeDrivers = db.drivers.filter(
    d => d.status === "Active"
  );

  const previous = $("salaryDriver").value;

  $("salaryDriver").innerHTML =
    '<option value="">Select Driver</option>' +
    activeDrivers.map(d =>
      `<option value="${escapeHTML(d.id)}">
        ${escapeHTML(d.name)}${d.truck ? " - " + escapeHTML(d.truck) : ""}
      </option>`
    ).join("");

  if (activeDrivers.some(d => d.id === previous)) {
    $("salaryDriver").value = previous;
  }

  $("reportDriver").innerHTML =
    '<option value="">All Drivers</option>' +
    db.drivers.map(d =>
      `<option value="${escapeHTML(d.id)}">${escapeHTML(d.name)}</option>`
    ).join("");
}

/* MILEAGE HISTORY */

function previousDriverMiles(driverId, excludeId = "") {
  const records = db.salaries
    .filter(r =>
      r.driverId === driverId &&
      r.id !== excludeId
    )
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!records.length) return 0;

  return Number(records[records.length - 1].current) || 0;
}

/* SALARY CALCULATOR */

function calculateSalary() {
  const previous = number("previousMiles");
  const current = number("currentMiles");

  const miles = Math.max(0, current - previous);
  const rate = number("mileRate");

  const base = miles * rate;
  const layover = number("layover");
  const bonus = number("bonus");
  const fine = number("fine");
  const advance = number("advance");

  const gross = base + layover + bonus;
  const net = gross - fine - advance;

  $("calculatedMiles").value = miles.toFixed(2);

  $("baseSalary").textContent = money(base);
  $("grossAmount").textContent = money(gross);
  $("netAmount").textContent = money(net);
}

[
  "currentMiles",
  "mileRate",
  "layover",
  "bonus",
  "fine",
  "advance"
].forEach(id => {
  $(id).addEventListener("input", calculateSalary);
});

$("salaryDriver").addEventListener("change", () => {
  const d = getDriver($("salaryDriver").value);

  if (!d) {
    $("previousMiles").value = 0;
    $("mileRate").value = db.rate;
  } else {
    $("previousMiles").value = previousDriverMiles(
      d.id,
      $("salaryId").value
    );

    $("mileRate").value = d.rate;
  }

  calculateSalary();
});

function clearSalaryForm() {
  $("salaryForm").reset();

  $("salaryId").value = "";
  $("salaryDate").value = new Date().toISOString().slice(0, 10);

  $("previousMiles").value = 0;
  $("calculatedMiles").value = 0;

  $("mileRate").value = db.rate;

  ["layover", "bonus", "fine", "advance"].forEach(id => {
    $(id).value = 0;
  });

  calculateSalary();
}

$("clearSalary").addEventListener("click", clearSalaryForm);

/* SAVE SALARY */

$("salaryForm").addEventListener("submit", event => {
  event.preventDefault();

  const d = getDriver($("salaryDriver").value);

  if (!d) {
    toast("Please select a driver.");
    return;
  }

  const date = $("salaryDate").value;
  const previous = number("previousMiles");
  const current = number("currentMiles");

  if (!date) {
    toast("Please enter salary date.");
    return;
  }

  if (current < previous) {
    toast("Current miles cannot be less than previous miles.");
    return;
  }

  const miles = current - previous;
  const rate = number("mileRate");

  const base = miles * rate;
  const layover = number("layover");
  const bonus = number("bonus");
  const fine = number("fine");
  const advance = number("advance");

  const gross = base + layover + bonus;
  const net = gross - fine - advance;

  if (net < 0 && !confirm(
    "Remaining salary is negative. Do you want to save?"
  )) return;

  const existingId = $("salaryId").value;

  const record = {
    id: existingId || uid(),
    driverId: d.id,
    driverName: d.name,
    truck: d.truck || "",
    date,
    previous,
    current,
    miles,
    rate,
    base,
    layover,
    bonus,
    fine,
    advance,
    gross,
    net,
    notes: $("salaryNotes").value
  };

  const index = db.salaries.findIndex(
    r => r.id === record.id
  );

  if (index >= 0) {
    db.salaries[index] = record;
  } else {
    db.salaries.push(record);
  }

  if (!saveDB()) return;

  clearSalaryForm();
  renderAll();
  openPage("history");

  toast("Salary record saved successfully.");
});

/* DRIVER MANAGEMENT */

$("addDriverBtn").addEventListener("click", () => {
  $("driverForm").reset();
  $("driverId").value = "";
  $("driverForm").classList.remove("hidden");
});

$("cancelDriver").addEventListener("click", () => {
  $("driverForm").classList.add("hidden");
});

$("driverForm").addEventListener("submit", event => {
  event.preventDefault();

  const id = $("driverId").value || uid();

  const driver = {
    id,
    name: $("driverName").value.trim(),
    truck: $("truckNumber").value.trim(),
    phone: $("driverPhone").value.trim(),
    address: $("driverAddress").value.trim(),
    rate: $("driverRate").value === ""
      ? db.rate
      : number("driverRate"),
    status: $("driverStatus").value
  };

  if (!driver.name) {
    toast("Driver name is required.");
    return;
  }

  const old = getDriver(id);

  if (old) {
    Object.assign(old, driver);
  } else {
    db.drivers.push(driver);
  }

  if (!saveDB()) return;

  $("driverForm").classList.add("hidden");

  renderAll();
  toast("Driver profile saved.");
});

function renderDrivers() {
  const query = $("driverSearch").value.toLowerCase();

  const records = db.drivers.filter(d =>
    `${d.name} ${d.truck} ${d.phone}`
      .toLowerCase()
      .includes(query)
  );

  $("driverRecords").innerHTML = records.length
    ? records.map(d => `
      <tr>
        <td><b>${escapeHTML(d.name)}</b><br>
        ${escapeHTML(d.address)}</td>
        <td>${escapeHTML(d.truck || "-")}</td>
        <td>${escapeHTML(d.phone || "-")}</td>
        <td>${money(d.rate)}</td>
        <td><span class="status">${escapeHTML(d.status)}</span></td>
        <td>
          <button class="action-btn" data-edit-driver="${escapeHTML(d.id)}">Edit</button>
          <button class="action-btn danger" data-delete-driver="${escapeHTML(d.id)}">Delete</button>
        </td>
      </tr>
    `).join("")
    : '<tr><td colspan="6" class="empty">No drivers found.</td></tr>';
}

$("driverSearch").addEventListener("input", renderDrivers);

/* HISTORY */

function renderHistory() {
  const query = $("historySearch").value.toLowerCase();

  const records = [...db.salaries]
    .filter(r =>
      `${r.driverName} ${r.date}`
        .toLowerCase()
        .includes(query)
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  $("historyRecords").innerHTML = records.length
    ? records.map(r => `
      <tr>
        <td>${escapeHTML(r.date)}</td>
        <td><b>${escapeHTML(r.driverName)}</b></td>
        <td>${escapeHTML(r.truck || "-")}</td>
        <td>${r.miles}</td>
        <td>${money(r.gross)}</td>
        <td>${money(r.fine)}</td>
        <td>${money(r.advance)}</td>
        <td><b>${money(r.net)}</b></td>
        <td>
          <button class="action-btn" data-print="${escapeHTML(r.id)}">Print</button>
          <button class="action-btn" data-edit-salary="${escapeHTML(r.id)}">Edit</button>
          <button class="action-btn danger" data-delete-salary="${escapeHTML(r.id)}">Delete</button>
        </td>
      </tr>
    `).join("")
    : '<tr><td colspan="9" class="empty">No salary records.</td></tr>';
}

$("historySearch").addEventListener("input", renderHistory);

/* EDIT AND DELETE ACTIONS */

document.addEventListener("click", event => {

  const editDriver = event.target.closest("[data-edit-driver]");

  if (editDriver) {
    const d = getDriver(editDriver.dataset.editDriver);

    if (!d) return;

    $("driverId").value = d.id;
    $("driverName").value = d.name;
    $("truckNumber").value = d.truck;
    $("driverPhone").value = d.phone;
    $("driverAddress").value = d.address;
    $("driverRate").value = d.rate;
    $("driverStatus").value = d.status;

    $("driverForm").classList.remove("hidden");
  }

  const deleteDriver = event.target.closest("[data-delete-driver]");

  if (deleteDriver) {
    const did = deleteDriver.dataset.deleteDriver;

    const hasRecords = db.salaries.some(r => r.driverId === did);

    if (hasRecords) {
      toast("Driver has salary records. Keep this profile or change status to Inactive.");
      return;
    }

    if (!confirm("Delete this driver profile?")) return;

    db.drivers = db.drivers.filter(d => d.id !== did);

    saveDB();
    renderAll();
    toast("Driver deleted.");
  }

  const editSalary = event.target.closest("[data-edit-salary]");

  if (editSalary) {
    const r = db.salaries.find(
      x => x.id === editSalary.dataset.editSalary
    );

    if (!r) return;

    openPage("salary");

    $("salaryId").value = r.id;
    $("salaryDriver").value = r.driverId;
    $("salaryDate").value = r.date;
    $("previousMiles").value = r.previous;
    $("currentMiles").value = r.current;
    $("mileRate").value = r.rate;
    $("layover").value = r.layover;
    $("bonus").value = r.bonus;
    $("fine").value = r.fine;
    $("advance").value = r.advance;
    $("salaryNotes").value = r.notes || "";

    calculateSalary();
  }

  const deleteSalary = event.target.closest("[data-delete-salary]");

  if (deleteSalary) {
    if (!confirm("Move this salary record to Deleted Records?")) return;

    const index = db.salaries.findIndex(
      r => r.id === deleteSalary.dataset.deleteSalary
    );

    if (index < 0) return;

    const record = db.salaries.splice(index, 1)[0];

    db.deleted.unshift({
      id: record.id,
      record,
      deletedAt: new Date().toLocaleString()
    });

    if (!saveDB()) return;

    renderAll();
    toast("Record moved to Deleted Records.");
  }

  const printButton = event.target.closest("[data-print]");

  if (printButton) {
    printSalary(printButton.dataset.print);
  }

  const restore = event.target.closest("[data-restore]");

  if (restore) {
    const index = db.deleted.findIndex(
      x => x.id === restore.dataset.restore
    );

    if (index < 0) return;

    const item = db.deleted.splice(index, 1)[0];

    db.salaries.push(item.record);

    saveDB();
    renderDeleted();
    renderAll();
    toast("Salary restored.");
  }

  const permanent = event.target.closest("[data-permanent]");

  if (permanent) {
    if (!confirm("Permanently delete this record? This cannot be undone.")) return;

    db.deleted = db.deleted.filter(
      x => x.id !== permanent.dataset.permanent
    );

    saveDB();
    renderDeleted();
    toast("Permanently deleted.");
  }
});

/* PRINT SALARY STATEMENT */

function printSalary(id) {
  const r = db.salaries.find(x => x.id === id);

  if (!r) return;

  const w = window.open("", "_blank");

  if (!w) {
    toast("Please allow pop-ups to print.");
    return;
  }

  const fields = [
    ["Driver Name", r.driverName],
    ["Truck Number", r.truck],
    ["Salary Date", r.date],
    ["Previous Miles", r.previous],
    ["Current Miles", r.current],
    ["Total Miles", r.miles],
    ["Rate Per Mile", money(r.rate)],
    ["Base Salary", money(r.base)],
    ["Layover", money(r.layover)],
    ["Other Earnings", money(r.bonus)],
    ["Fine / Deduction", money(r.fine)],
    ["Advance", money(r.advance)]
  ];

  w.document.write(`
    <!DOCTYPE html>
    <html>
    <head>
      <title>Driver Salary Statement</title>
      <style>
        body{font-family:Arial;padding:35px;color:#172235}
        h1{border-bottom:3px solid #d8ad58;padding-bottom:15px}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}
        .item{border:1px solid #ddd;padding:13px}
        .item small{display:block;color:#777;margin-bottom:6px}
        .total{background:#f3f5f8;padding:20px;margin-top:20px}
        .sign{display:flex;justify-content:space-between;margin-top:85px}
        .sign span{width:220px;border-top:1px solid #555;text-align:center;padding-top:8px}
      </style>
    </head>
    <body>
      <h1>${escapeHTML(db.settings.company)}
      <br><small>Driver Salary Statement</small></h1>

      <div class="grid">
        ${fields.map(([label, value]) => `
          <div class="item">
            <small>${escapeHTML(label)}</small>
            <b>${escapeHTML(value)}</b>
          </div>
        `).join("")}
      </div>

      <div class="total">
        <b>REMAINING PAY</b>
        <h2>${money(r.net)}</h2>
      </div>

      <p>Notes: ${escapeHTML(r.notes || "-")}</p>

      <div class="sign">
        <span>Driver Signature</span>
        <span>Authorized Signature</span>
      </div>

      <script>
        window.onload = () => window.print();
      <\/script>
    </body>
    </html>
  `);

  w.document.close();
}

/* DELETED RECORDS */

$("unlockDeleted").addEventListener("click", () => {
  const password = prompt("Enter administrator password:");

  if (password === null) return;

  if (password !== db.password) {
    toast("Incorrect password.");
    return;
  }

  $("deletedContent").classList.remove("hidden");
  renderDeleted();
});

function renderDeleted() {
  $("deletedRecords").innerHTML = db.deleted.length
    ? db.deleted.map(x => `
      <tr>
        <td>${escapeHTML(x.deletedAt)}</td>
        <td>${escapeHTML(x.record.driverName)}</td>
        <td>${escapeHTML(x.record.date)}</td>
        <td>${money(x.record.net)}</td>
        <td>
          <button class="action-btn" data-restore="${escapeHTML(x.id)}">Restore</button>
          <button class="action-btn danger" data-permanent="${escapeHTML(x.id)}">Delete Forever</button>
        </td>
      </tr>
    `).join("")
    : '<tr><td colspan="5" class="empty">No deleted records.</td></tr>';
}

/* REPORTS */

function generateReport() {
  const from = $("reportFrom").value;
  const to = $("reportTo").value;
  const driverId = $("reportDriver").value;

  reportResults = db.salaries.filter(r =>
    (!from || r.date >= from) &&
    (!to || r.date <= to) &&
    (!driverId || r.driverId === driverId)
  );

  const totals = getTotals(reportResults);

  $("reportSummary").innerHTML = `
    <div class="calculation">
      <div>Total Records <b>${reportResults.length}</b></div>
      <div>Total Miles <b>${totals.miles}</b></div>
      <div>Gross Salary <b>${money(totals.gross)}</b></div>
      <div>Remaining Pay <b>${money(totals.net)}</b></div>
    </div>
  `;

  $("reportRecords").innerHTML = reportResults.length
    ? reportResults.map(r => `
      <tr>
        <td>${escapeHTML(r.date)}</td>
        <td>${escapeHTML(r.driverName)}</td>
        <td>${r.miles}</td>
        <td>${money(r.gross)}</td>
        <td>${money(r.fine)}</td>
        <td>${money(r.advance)}</td>
        <td>${money(r.net)}</td>
      </tr>
    `).join("")
    : '<tr><td colspan="7" class="empty">No matching records.</td></tr>';
}

$("generateReport").addEventListener("click", generateReport);

/* CSV EXPORT */

$("exportCSV").addEventListener("click", () => {
  generateReport();

  const rows = [
    [
      "Date", "Driver", "Truck", "Miles",
      "Rate", "Base Salary", "Layover",
      "Bonus", "Fine", "Advance",
      "Gross", "Remaining"
    ],

    ...reportResults.map(r => [
      r.date, r.driverName, r.truck, r.miles,
      r.rate, r.base, r.layover, r.bonus,
      r.fine, r.advance, r.gross, r.net
    ])
  ];

  const csv = rows.map(row =>
    row.map(value =>
      '"' + String(value ?? "").replace(/"/g, '""') + '"'
    ).join(",")
  ).join("\r\n");

  const blob = new Blob(
    ["\ufeff" + csv],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "Preserver_Payroll_Report.csv";
  link.click();

  URL.revokeObjectURL(url);
});

/* SETTINGS */

function applySettings() {
  const s = db.settings;

  document.documentElement.style.setProperty(
    "--font",
    '"' + s.font + '", Arial'
  );

  document.body.style.fontFamily = '"' + s.font + '", Arial';
  document.body.style.fontSize = s.fontSize;
  document.body.style.fontStyle = s.fontStyle;

  document.body.classList.remove("forest", "slate");

  if (s.theme !== "navy") {
    document.body.classList.add(s.theme);
  }

  $("sidebarManager").textContent = s.manager;
}

function loadSettings() {
  const s = db.settings;

  $("companyName").value = s.company;
  $("managerName").value = s.manager;
  $("designation").value = s.designation;
  $("defaultRate").value = db.rate;
  $("theme").value = s.theme;
  $("fontFamily").value = s.font;
  $("fontSize").value = s.fontSize;
  $("fontStyle").value = s.fontStyle;
}

$("settingsForm").addEventListener("submit", event => {
  event.preventDefault();

  const password = $("newPassword").value;

  if (password && password.length < 6) {
    toast("Password must contain at least 6 characters.");
    return;
  }

  db.settings = {
    company: $("companyName").value.trim(),
    manager: $("managerName").value.trim(),
    designation: $("designation").value.trim(),
    theme: $("theme").value,
    font: $("fontFamily").value,
    fontSize: $("fontSize").value,
    fontStyle: $("fontStyle").value
  };

  db.rate = number("defaultRate");

  if (password) {
    db.password = password;
  }

  if (!saveDB()) return;

  applySettings();
  loadSettings();

  $("newPassword").value = "";

  toast("Settings updated successfully.");
});

/* DASHBOARD */

function renderDashboard() {
  const totals = getTotals();

  $("totalDrivers").textContent = db.drivers.length;
  $("totalMiles").textContent = totals.miles.toLocaleString();
  $("grossSalary").textContent = money(totals.gross);
  $("totalAdvance").textContent = money(totals.advance);
  $("totalFine").textContent = money(totals.fine);
  $("remainingPay").textContent = money(totals.net);

  const recent = [...db.salaries]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 7);

  $("recentRecords").innerHTML = recent.length
    ? recent.map(r => `
      <tr>
        <td>${escapeHTML(r.date)}</td>
        <td><b>${escapeHTML(r.driverName)}</b></td>
        <td>${escapeHTML(r.truck || "-")}</td>
        <td>${r.miles}</td>
        <td>${money(r.gross)}</td>
        <td><b>${money(r.net)}</b></td>
      </tr>
    `).join("")
    : '<tr><td colspan="6" class="empty">No records available.</td></tr>';
}

/* REFRESH ALL */

function renderAll() {
  renderDashboard();
  renderDrivers();
  renderHistory();
  populateDrivers();
  loadSettings();

  $("year").textContent = new Date().getFullYear();
}

/* INITIALIZATION */

$("salaryDate").value = new Date().toISOString().slice(0, 10);

saveDB();

