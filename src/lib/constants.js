const applicationStatuses = [
  "applied",
  "under_review",
  "shortlisted",
  "interview_scheduled",
  "accepted",
  "rejected",
  "withdrawn"
];

const internshipStatuses = ["open", "closed", "archived"];
const workModes = ["On-site", "Remote", "Hybrid"];

const reportTargetTypes = ["internship", "application", "message"];
const reportStatuses = ["open", "resolved", "dismissed"];

module.exports = {
  applicationStatuses,
  internshipStatuses,
  workModes,
  reportTargetTypes,
  reportStatuses
};
