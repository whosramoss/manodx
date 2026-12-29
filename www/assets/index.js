const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const navLinks = [...document.querySelectorAll(".nav-links button")];
const indicator = document.querySelector(".nav-indicator");
const menu = document.querySelector(".mobile-menu");
const menuToggle = document.querySelector(".menu-toggle");
const drawer = document.querySelector(".drawer");
const sections = ["product", "benefits", "flow", "use"].map((id) => document.getElementById(id));

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function pinProgress(element) {
  const total = element.offsetHeight - window.innerHeight;
  if (total <= 0) return 0;
  return clamp(-element.getBoundingClientRect().top / total, 0, 1);
}

function closeMenu() {
  menu.classList.remove("is-open");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.textContent = "Menu";
}

function openDrawer() {
  drawer.classList.add("is-open");
  drawer.setAttribute("aria-hidden", "false");
  closeMenu();
  document.body.style.overflow = "hidden";
}

function closeDrawer() {
  drawer.classList.remove("is-open");
  drawer.setAttribute("aria-hidden", "true");
  document.body.style.overflow = "";
}

function moveIndicator(button) {
  if (!button) {
    indicator.style.opacity = "0";
    return;
  }
  indicator.style.opacity = "1";
  indicator.style.width = `${button.offsetWidth}px`;
  indicator.style.transform = `translateX(${button.offsetLeft}px)`;
}

function updateNav() {
  let active = null;
  const mark = window.innerHeight * 0.35;
  sections.forEach((section, index) => {
    const rect = section.getBoundingClientRect();
    if (rect.top <= mark && rect.bottom > mark) active = navLinks[index];
  });
  navLinks.forEach((link) => link.classList.toggle("is-active", link === active));
  moveIndicator(active);
}

function fitTraceText() {
  const box = document.querySelector(".trace-window");
  const phrases = [...document.querySelectorAll(".trace-phrases p")];
  const maxWidth = box.clientWidth;
  const maxHeight = reducedMotion ? Infinity : box.clientHeight;
  phrases.forEach((phrase) => {
    const fixedHeight = phrase.style.height;
    phrase.style.height = "auto";
    let low = 12;
    let high = Math.max(maxWidth, box.clientHeight, 48);
    while (high - low > 0.4) {
      const mid = (low + high) / 2;
      phrase.style.fontSize = `${mid}px`;
      const fits = phrase.scrollWidth <= maxWidth + 1 && phrase.scrollHeight <= maxHeight + 1;
      if (fits) low = mid;
      else high = mid;
    }
    phrase.style.fontSize = `${low}px`;
    phrase.style.height = fixedHeight;
  });
}

function updateTrace() {
  if (reducedMotion) return;
  const progress = pinProgress(document.querySelector(".trace"));
  const phrases = document.querySelector(".trace-phrases");
  const item = phrases.children[0]?.offsetHeight || 0;
  const steps = [...document.querySelectorAll(".trace-steps li")];
  const last = steps.length - 1;
  const index = Math.round(progress * last);
  document.querySelector(".trace-fill").style.transform = `scaleX(${progress})`;
  phrases.style.transform = `translateY(${-index * item}px)`;
  steps.forEach((step, stepIndex) => {
    const center = stepIndex / last;
    const near = 1 - Math.min(1, Math.abs(progress - center) * last);
    step.style.opacity = String(0.28 + near * 0.72);
  });
}

function updateServices() {
  if (reducedMotion) return;
  const pin = document.querySelector(".services-pin");
  const track = document.querySelector(".services-track");
  const sticky = document.querySelector(".services-sticky");
  const pad = Number.parseFloat(getComputedStyle(sticky).paddingLeft) || 0;
  const distance = Math.max(0, track.scrollWidth - sticky.clientWidth + pad * 2);
  track.style.transform = `translateX(${-distance * pinProgress(pin)}px)`;
}

function cycleWords(node, words) {
  if (!node || reducedMotion) return;
  let index = 0;
  window.setInterval(() => {
    node.classList.add("is-out");
    window.setTimeout(() => {
      index = (index + 1) % words.length;
      node.textContent = words[index];
      node.classList.remove("is-out");
    }, 280);
  }, 1800);
}

function bindHeroWord() {
  const node = document.querySelector(".hero-word");
  if (!node) return;
  if (reducedMotion) {
    node.parentElement.textContent = "for people, models, and agents.";
    return;
  }
  cycleWords(node, ["people", "models", "agents"]);
}

function bindRotator() {
  const node = document.querySelector(".rotator b");
  if (!node) return;
  cycleWords(node, [
    "a static site",
    "a local index",
    "a sourced search",
    "a package for agents",
    "a retrieval score"
  ]);
}

document.querySelectorAll("[data-target]").forEach((control) => {
  control.addEventListener("click", () => {
    document.querySelector(control.dataset.target)?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth"
    });
    closeMenu();
  });
});

document.querySelectorAll("[data-start]").forEach((control) => {
  control.addEventListener("click", openDrawer);
});

menuToggle.addEventListener("click", () => {
  const open = menu.classList.toggle("is-open");
  menuToggle.setAttribute("aria-expanded", String(open));
  menuToggle.textContent = open ? "Close" : "Menu";
});

drawer.querySelector(".drawer-overlay").addEventListener("click", closeDrawer);
drawer.querySelector(".drawer-close").addEventListener("click", closeDrawer);

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") {
    closeDrawer();
    closeMenu();
  }
});

function onScroll() {
  updateNav();
  updateTrace();
  updateServices();
}

function setYear() {
  const year = document.querySelector(".year");
  if (year) year.textContent = String(new Date().getFullYear());
}

bindHeroWord();
bindRotator();
fitTraceText();
setYear();
onScroll();
window.addEventListener("scroll", onScroll, { passive: true });
window.addEventListener("resize", () => {
  fitTraceText();
  onScroll();
});
document.fonts?.ready.then(() => {
  fitTraceText();
  onScroll();
});
