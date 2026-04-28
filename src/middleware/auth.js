const { db } = require("../db");
const { setFlash } = require("./flash");

function attachUser(req, res, next) {
  res.locals.currentPath = req.path;
  res.locals.currentUser = null;
  res.locals.unreadNotifications = 0;

  if (!req.session.userId) {
    next();
    return;
  }

  const user = db
    .prepare(
      `
        SELECT id, role, full_name, email, status, created_at
        FROM users
        WHERE id = ?
      `
    )
    .get(req.session.userId);

  if (!user || user.status !== "active") {
    req.session.destroy(() => next());
    return;
  }

  req.user = user;
  res.locals.currentUser = user;
  res.locals.unreadNotifications =
    db
      .prepare(
        `
          SELECT COUNT(*) AS count
          FROM notifications
          WHERE user_id = ? AND is_read = 0
        `
      )
      .get(user.id).count || 0;

  next();
}

function redirectAuthenticated(req, res, next) {
  if (!req.user) {
    next();
    return;
  }

  const destinations = {
    student: "/student/dashboard",
    industry: "/industry/dashboard",
    admin: "/admin/dashboard"
  };

  res.redirect(destinations[req.user.role] || "/");
}

function requireAuth(req, res, next) {
  if (req.user) {
    next();
    return;
  }

  setFlash(req, "error", "Please log in to continue.");
  res.redirect("/login");
}

function requireRole(...roles) {
  return function roleGuard(req, res, next) {
    if (!req.user) {
      setFlash(req, "error", "Please log in to continue.");
      res.redirect("/login");
      return;
    }

    if (!roles.includes(req.user.role)) {
      setFlash(req, "error", "You do not have access to that page.");
      res.redirect("/");
      return;
    }

    next();
  };
}

module.exports = {
  attachUser,
  redirectAuthenticated,
  requireAuth,
  requireRole
};
