const navToggle = document.querySelector("[data-nav-toggle]");
const navMenu = document.querySelector("[data-nav-menu]");
const flash = document.querySelector("[data-flash]");
const flashClose = document.querySelector("[data-flash-close]");

if (navToggle && navMenu) {
  navToggle.addEventListener("click", () => {
    navMenu.classList.toggle("is-open");
  });
}

if (flash && flashClose) {
  flashClose.addEventListener("click", () => {
    flash.remove();
  });

  setTimeout(() => {
    if (flash.isConnected) {
      flash.remove();
    }
  }, 6000);
}
