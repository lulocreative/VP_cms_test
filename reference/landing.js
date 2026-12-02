const ticker = document.querySelector(".ticker");
const tickerToggle = ticker.querySelector(".ticker-toggle");
const tickerList = ticker.querySelector(".ticker-list");
const tickerCopy = tickerList.cloneNode(true);
tickerCopy.setAttribute("aria-hidden", "true");
tickerList.after(tickerCopy);
ticker.dataset.ready = "";
tickerToggle.hidden = false;
tickerToggle.addEventListener("click", () => {
  const paused = ticker.toggleAttribute("data-paused");
  tickerToggle.setAttribute("aria-label", paused ? "Resume ticker" : "Pause ticker");
});

const topics = JSON.parse(document.querySelector("#cms-topics").textContent);

const tabs = [...document.querySelectorAll("[role=tab]")];
const panel = document.querySelector("#routine-panel");
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    for (const other of tabs) {
      other.setAttribute("aria-selected", String(other === tab));
      other.tabIndex = other === tab ? 0 : -1;
    }
    const topic = topics[tab.dataset.topic];
    panel.setAttribute("aria-labelledby", tab.id);
    document.querySelector("#routine-label").textContent = topic.label;
    document.querySelector("#routine-title").textContent = topic.title;
    document.querySelector("#routine-text").textContent = topic.text;
    const image = document.querySelector("#routine-image");
    if (topic.image) image.src = topic.image;
    else image.removeAttribute("src");
    image.hidden = !topic.image;
    image.alt = topic.alt;
  });
  tab.addEventListener("keydown", (event) => {
    const nextIndex = {
      ArrowLeft: (tabs.indexOf(tab) + tabs.length - 1) % tabs.length,
      ArrowRight: (tabs.indexOf(tab) + 1) % tabs.length,
      Home: 0,
      End: tabs.length - 1,
    }[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    tabs[nextIndex].focus();
    tabs[nextIndex].click();
  });
}

const menu = document.querySelector(".menu");
const navigation = document.querySelector("#navigation");
function closeMenu() {
  menu.setAttribute("aria-expanded", "false");
}
menu.addEventListener("click", () => {
  menu.setAttribute("aria-expanded", String(menu.getAttribute("aria-expanded") === "false"));
});
navigation.addEventListener("click", closeMenu);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && menu.getAttribute("aria-expanded") === "true") {
    closeMenu();
    menu.focus();
  }
});

if (topics.previewSection) {
  if (topics.previewTab) tabs.find(tab => tab.dataset.topic === topics.previewTab)?.click();
  window.addEventListener("load", () => {
    const section = document.getElementById(topics.previewSection) || document.querySelector("." + topics.previewSection);
    if (section && topics.previewSection !== "hero") {
      window.scrollTo({top:Math.max(0,section.getBoundingClientRect().top + window.scrollY - 74),behavior:"instant"});
    }
  }, {once:true});
}
