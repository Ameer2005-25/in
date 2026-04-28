const dayjs = require("dayjs");

function titleize(value = "") {
  return String(value)
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(value) {
  if (!value) return "Not set";
  return dayjs(value).format("DD MMM YYYY");
}

function formatDateTime(value) {
  if (!value) return "Not scheduled";
  return dayjs(value).format("DD MMM YYYY, hh:mm A");
}

function relativeDeadline(value) {
  if (!value) return "Deadline not set";
  const target = dayjs(value);
  if (target.isBefore(dayjs(), "day")) return "Closed";
  const diff = target.diff(dayjs(), "day");
  if (diff === 0) return "Closes today";
  if (diff === 1) return "1 day left";
  return `${diff} days left`;
}

function shortText(value = "", length = 180) {
  const normalized = String(value).trim();
  if (normalized.length <= length) return normalized;
  return `${normalized.slice(0, length).trim()}...`;
}

function statusTone(status) {
  const tones = {
    open: "success",
    active: "success",
    accepted: "success",
    shortlisted: "accent",
    interview_scheduled: "accent",
    applied: "info",
    under_review: "warning",
    closed: "warning",
    archived: "neutral",
    suspended: "danger",
    rejected: "danger",
    withdrawn: "neutral",
    resolved: "success",
    dismissed: "neutral"
  };

  return tones[status] || "neutral";
}

function isActivePath(currentPath, expectedPath) {
  if (!currentPath) return "";
  return currentPath === expectedPath || currentPath.startsWith(`${expectedPath}/`)
    ? "is-active"
    : "";
}

module.exports = {
  formatDate,
  formatDateTime,
  isActivePath,
  relativeDeadline,
  shortText,
  statusLabel: titleize,
  statusTone,
  titleize
};
