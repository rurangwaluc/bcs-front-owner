"use client";

function normalizeBase(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  return s.endsWith("/") ? s.slice(0, -1) : s;
}

const BASE = normalizeBase(process.env.NEXT_PUBLIC_API_BASE);

async function readBodySafe(res) {
  const ct = res.headers.get("content-type") || "";

  if (ct.includes("application/json")) {
    try {
      return await res.json();
    } catch {
      return {};
    }
  }

  try {
    const text = await res.text();
    return text ? { error: text } : {};
  } catch {
    return {};
  }
}

function buildQuery(params = {}) {
  const qs = new URLSearchParams();

  Object.entries(params || {}).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    qs.set(key, String(value));
  });

  const s = qs.toString();
  return s ? `?${s}` : "";
}

export async function apiFetch(path, opts = {}) {
  if (!BASE) {
    throw new Error(
      "Missing NEXT_PUBLIC_API_BASE in .env.local. Restart dev server after setting it.",
    );
  }

  const hasBody =
    Object.prototype.hasOwnProperty.call(opts, "body") &&
    opts.body !== undefined &&
    opts.body !== null;

  const res = await fetch(`${BASE}${path}`, {
    method: opts.method || "GET",
    headers: {
      ...(opts.headers || {}),
      ...(hasBody ? { "Content-Type": "application/json" } : {}),
    },
    credentials: "include",
    body: hasBody ? JSON.stringify(opts.body) : undefined,
  });

  const data = await readBodySafe(res);

  if (!res.ok) {
    const details = data?.details;
    const fields = details?.fieldErrors && typeof details.fieldErrors === "object"
      ? Object.entries(details.fieldErrors).flatMap(([field, messages]) =>
          Array.isArray(messages)
            ? messages.filter(Boolean).map((message) => `${field}: ${message}`)
            : []
        )
      : [];
    const formIssues = Array.isArray(details?.formErrors)
      ? details.formErrors.filter(Boolean)
      : [];
    const issues = Array.isArray(data?.issues)
      ? data.issues.filter((issue) => issue && typeof issue.message === "string")
          .map((issue) => `${Array.isArray(issue.path) ? issue.path.join(".") : "input"}: ${issue.message}`)
      : [];
    const fieldDetails = [...fields, ...formIssues, ...issues].slice(0, 6);
    const message = fieldDetails.length
      ? fieldDetails.join("; ")
      : (data?.error || `Request failed (${res.status})`);
    const err = new Error(message);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

/**
 * Expenses API
 */
export function listExpenses(params = {}) {
  return apiFetch(`/cash/expenses${buildQuery(params)}`);
}

export function createExpense(payload) {
  return apiFetch("/cash/expenses", {
    method: "POST",
    body: payload,
  });
}

export function voidExpense(expenseId, reason) {
  return apiFetch(`/cash/expenses/${expenseId}/void`, {
    method: "POST",
    body: { reason },
  });
}

export function listExpenseRequests(params = {}) {
  return apiFetch(`/cash/expense-requests${buildQuery(params)}`);
}

export function approveExpenseRequest(requestId, payload = {}) {
  return apiFetch(`/cash/expense-requests/${requestId}/approve`, {
    method: "POST",
    body: payload,
  });
}

export function rejectExpenseRequest(requestId, payload = {}) {
  return apiFetch(`/cash/expense-requests/${requestId}/reject`, {
    method: "POST",
    body: payload,
  });
}

/**
 * Owner given-out loans API
 */
export function listOwnerLoans(params = {}) {
  return apiFetch(`/owner/payments/owner-loans${buildQuery(params)}`);
}

export function getOwnerLoansSummary(params = {}) {
  return apiFetch(`/owner/payments/owner-loans/summary${buildQuery(params)}`);
}

export function createOwnerLoan(payload) {
  return apiFetch("/owner/payments/owner-loans", {
    method: "POST",
    body: payload,
  });
}

export function repayOwnerLoan(loanId, payload) {
  return apiFetch(`/owner/payments/owner-loans/${loanId}/repayments`, {
    method: "POST",
    body: payload,
  });
}

export function voidOwnerLoan(loanId, payload) {
  return apiFetch(`/owner/payments/owner-loans/${loanId}/void`, {
    method: "POST",
    body: payload,
  });
}

export { buildQuery };
