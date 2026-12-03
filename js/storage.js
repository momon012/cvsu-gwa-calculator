(function () {
  "use strict";
  const DATA = "gwaData";
  const DRAFT = "gwaDraft";
  const rules = window.CVSU_RULE_FUNCTIONS;
  const messages = {
    partial: "Some records are damaged. Recoverable entries are shown. Saving is paused.",
    invalid: "Stored text could not be read as JSON. Saving is paused.",
    structure: "The stored format is unexpected. Saving is paused.",
    future: "A different storage version was found. Use its original application to edit it.",
    denied: "Browser storage is unavailable. Check browser permissions.",
    quota: "Browser storage is full. The change could not be saved.",
    failed: "The change could not be verified in browser storage.",
    conflict: "Stored data changed elsewhere. Review your entries before reloading.",
    backup: "Migration paused because the original could not be backed up safely.",
    removed: "This semester may have been removed in another tab.",
    changed: "This semester changed. Review it and confirm deletion again."
  };
  const object = value => value !== null && typeof value === "object" && !Array.isArray(value);
  const named = value => typeof value === "string" && value.trim().length > 0;
  const numeric = value => typeof value === "number" || named(value);
  function validSubject(row) {
    return object(row) && named(row.name) && numeric(row.units) && rules.isValidUnits(row.units)
      && numeric(row.grade) && rules.isValidGrade(row.grade) && typeof row.countsTowardGWA === "boolean";
  }
  function validDraftRow(row) {
    return object(row) && (row.name === undefined || typeof row.name === "string")
      && [row.units, row.grade].every(v => v == null || typeof v === "string" || Number.isFinite(v))
      && (row.countsTowardGWA === undefined || typeof row.countsTowardGWA === "boolean");
  }
  function read(key) {
    const result = { state: "missing", raw: null, value: key === DATA ? { semesters: [] } : null };
    try { result.raw = localStorage.getItem(key); }
    catch { return { ...result, state: "denied" }; }
    if (result.raw === null) return result;
    let value;
    try { value = JSON.parse(result.raw); }
    catch { return { ...result, state: "invalid" }; }
    if (!object(value)) return { ...result, state: "structure" };
    if (["version", "schemaVersion"].some(k => k in value && value[k] !== 1))
      return { ...result, state: "future" };
    if (key === DRAFT) {
      if (!Array.isArray(value.subjects)) return { ...result, state: "structure" };
      const subjects = value.subjects.filter(validDraftRow);
      const partial = subjects.length !== value.subjects.length ||
        (value.semesterName !== undefined && typeof value.semesterName !== "string");
      return { ...result, state: partial ? "partial" : "valid", value: { ...value, subjects } };
    }
    if (!Array.isArray(value.semesters)) return { ...result, state: "structure" };
    const ids = new Set();
    let state = "valid";
    const semesters = [];
    for (const record of value.semesters) {
      if (!object(record) || !named(record.name) || !Array.isArray(record.subjects)) {
        state = "partial";
        continue;
      }
      const subjects = record.subjects.filter(validSubject);
      if (subjects.length !== record.subjects.length) state = "partial";
      if ((!named(record.id) || ids.has(record.id)) && state === "valid") state = "legacy";
      ids.add(record.id);
      semesters.push({ ...record, subjects });
    }
    return { ...result, state, value: { ...value, semesters } };
  }
  function id() {
    return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
  }
  async function locked(key, operation) {
    try {
      if (navigator.locks) return await navigator.locks.request(key, operation);
      return operation();
    } catch (error) {
      return error.name === "QuotaExceededError" ? "quota" : error.name === "SecurityError" ? "denied" : "failed";
    }
  }
  function write(key, expected, value) {
    if (localStorage.getItem(key) !== expected) return "conflict";
    const encoded = JSON.stringify(value);
    localStorage.setItem(key, encoded);
    return localStorage.getItem(key) === encoded ? "valid" : "conflict";
  }
  function migrate() {
    return locked(DATA, () => {
      const data = read(DATA);
      if (data.state !== "legacy") return data.state;
      const key = DATA + ".phase1.original";
      const backup = localStorage.getItem(key);
      if (backup === null) localStorage.setItem(key, data.raw);
      if (localStorage.getItem(key) !== data.raw) return "backup";
      const seen = new Set();
      const reserved = new Set(data.value.semesters.map(s => s.id));
      for (const semester of data.value.semesters) {
        if (!named(semester.id) || seen.has(semester.id)) {
          do { semester.id = id(); } while (reserved.has(semester.id) || seen.has(semester.id));
        }
        seen.add(semester.id);
      }
      return write(DATA, data.raw, data.value);
    });
  }
  function changeSemester(record, deleting) {
    return locked(DATA, () => {
      const data = read(DATA);
      if (!["valid", "missing"].includes(data.state)) return data.state;
      const list = data.value.semesters;
      if (deleting) {
        const index = list.findIndex(s => s.id === record.id);
        if (index < 0) return "removed";
        if (JSON.stringify(list[index]) !== JSON.stringify(record)) return "changed";
        list.splice(index, 1);
      } else {
        let next;
        do { next = id(); } while (list.some(s => s.id === next));
        list.push({ ...record, id: next });
      }
      return write(DATA, data.raw, data.value);
    });
  }
  function report(key, state) {
    const main = document.querySelector("main");
    let area = document.getElementById(key + "-notice");
    if (!area) {
      area = document.createElement("div");
      area.id = key + "-notice";
      area.setAttribute("role", "status");
      main.querySelector("h1").after(area);
    }
    if (area.dataset.state === state) return;
    area.dataset.state = state;
    area.replaceChildren();
    const message = messages[state] || (state === "legacy" ? "Identifier migration is pending. Editing is paused." : "");
    if (!message) return;
    const p = document.createElement("p");
    p.textContent = message;
    area.append(p);
    if (read(key).raw === null) return;
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = "Export stored " + (key === DATA ? "semesters" : "draft");
    button.addEventListener("click", () => {
      const snapshot = read(key);
      if (snapshot.raw === null) { report(key, snapshot.state); return; }
      const url = URL.createObjectURL(new Blob([snapshot.raw], { type: "text/plain" }));
      const link = document.createElement("a");
      link.href = url;
      link.download = key + "-original.txt";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    area.append(button);
  }
  function loadData() {
    const data = read(DATA);
    report(DATA, data.state);
    return data.value;
  }
  window.CVSU_STORAGE = { DATA, DRAFT, read, report, loadData, migrate, changeSemester,
    saveDraft(expected, draft) {
      return locked(DRAFT, () => {
        const current = read(DRAFT);
        if (!["valid", "missing"].includes(current.state)) return current.state;
        return write(DRAFT, expected, draft);
      });
    }
  };
})();
