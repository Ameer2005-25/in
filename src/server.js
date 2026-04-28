const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const path = require("path");
const expressLayouts = require("express-ejs-layouts");
const { initializeDatabase } = require("./db");
const { appName, host, isProduction, port, sessionSecret } = require("./config/env");
const { attachUser } = require("./middleware/auth");
const { flashMiddleware } = require("./middleware/flash");
const helpers = require("./lib/helpers");
const constants = require("./lib/constants");

initializeDatabase();

const app = express();

app.set("view engine", "ejs");
app.set("views", path.join(process.cwd(), "views"));
app.set("layout", "layouts/main");

if (isProduction) {
  // Render forwards client information via proxy headers in production.
  app.set("trust proxy", 1);
}

app.use(
  helmet({
    contentSecurityPolicy: false
  })
);

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(expressLayouts);
app.use("/public", express.static(path.join(process.cwd(), "public")));

app.use(
  session({
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: isProduction,
      maxAge: 1000 * 60 * 60 * 8
    }
  })
);

app.use(flashMiddleware);
app.use(attachUser);
app.use((req, res, next) => {
  res.locals.helpers = helpers;
  res.locals.constants = constants;
  res.locals.appName = appName;
  next();
});

app.use("/", require("./routes/auth"));
app.use("/", require("./routes/main"));
app.use("/student", require("./routes/student"));
app.use("/industry", require("./routes/industry"));
app.use("/admin", require("./routes/admin"));

app.use((req, res) => {
  res.status(404).render("errors/404", {
    title: "Page Not Found"
  });
});

app.use((error, req, res, _next) => {
  console.error(error);

  if (error.message && error.message.includes("Only PDF, DOC, and DOCX")) {
    req.session.flash = {
      type: "error",
      message: error.message
    };
    res.redirect("back");
    return;
  }

  res.status(500).render("errors/500", {
    title: "Something Went Wrong",
    error
  });
});

app.listen(port, host, () => {
  console.log(`${appName} is running on http://${host}:${port}`);
});
