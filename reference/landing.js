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

const planLabels = [...document.querySelectorAll(".plans label")];
const names = Object.fromEntries(planLabels.map(label => [label.querySelector("input").value,label.querySelector("span").textContent]));
const prices = Object.fromEntries(planLabels.map(label => [label.querySelector("input").value,Number(label.querySelector("strong").textContent.trim().match(/\d+$/)?.[0] || 0)]));
const productTitle = document.querySelector(".shop-copy h2").textContent;
const storageKey = "vitaepro-demo-bag";
let storedBag = {};
try {
  if (!topics.isPreview) storedBag = JSON.parse(sessionStorage.getItem(storageKey)) || {};
} catch {
  // The demo bag also works in memory when browser storage is unavailable.
}
const bag = {
  once: Number.isSafeInteger(storedBag.once) ? Math.max(0, storedBag.once) : 0,
  monthly: Number.isSafeInteger(storedBag.monthly) ? Math.max(0, storedBag.monthly) : 0,
};
const dialog = document.querySelector("#bag");
const items = document.querySelector("#bag-items");
const total = document.querySelector("#bag-total");
const checkout = document.querySelector("#demo-checkout");
const message = document.querySelector("#checkout-message");
const countBadge = document.querySelector("#bag-count");

function renderBag() {
  const count = bag.once + bag.monthly;
  countBadge.textContent = count;
  document.querySelector("[data-open-cart]").setAttribute("aria-label", `Open bag, ${count} items`);
  message.textContent = "";
  items.replaceChildren();
  for (const plan of Object.keys(prices)) {
    if (!bag[plan]) continue;
    const row = document.createElement("div");
    row.className = "bag-row";
    row.innerHTML = '<div><strong></strong><p></p></div><div class="quantity"><button type="button">−</button><span aria-label="Quantity"></span><button type="button">+</button></div>';
    row.querySelector("strong").textContent = productTitle;
    row.querySelector("p").textContent = names[plan] + " · kr " + prices[plan];
    row.querySelector(".quantity span").textContent = bag[plan];
    const controls = [...row.querySelectorAll("button")];
    controls.forEach((button,index) => {
      button.dataset.plan = plan;
      button.dataset.change = index === 0 ? "-1" : "1";
      button.setAttribute("aria-label",(index === 0 ? "Decrease" : "Increase") + " quantity for " + names[plan]);
    });
    items.append(row);
  }
  if (!count) items.textContent = "Your bag is empty.";
  total.textContent = `Subtotal · kr ${bag.once * prices.once + bag.monthly * prices.monthly}`;
  total.hidden = checkout.hidden = !count;
  try {
    if (!topics.isPreview) sessionStorage.setItem(storageKey, JSON.stringify(bag));
  } catch {
    // Keep the current bag usable if browser storage is unavailable.
  }
}

document.querySelector("[data-open-cart]").addEventListener("click", () => dialog.showModal());
document.querySelector("#add-to-bag").addEventListener("click", () => {
  bag[document.querySelector("input[name=plan]:checked").value]++;
  renderBag();
  dialog.showModal();
});
items.addEventListener("click", (event) => {
  const control = event.target.closest("[data-change]");
  if (!control) return;
  bag[control.dataset.plan] += Number(control.dataset.change);
  renderBag();
  const replacement = [...items.querySelectorAll("[data-change]")].find(
    (button) => button.dataset.plan === control.dataset.plan && button.dataset.change === control.dataset.change,
  );
  (replacement || dialog.querySelector(".bag-close")).focus();
});
checkout.addEventListener("click", () => {
  message.textContent = "You’ve reached the end of the demo. Orders and payments are disabled.";
});
dialog.addEventListener("click", (event) => {
  if (event.target === dialog) dialog.close();
});
renderBag();

if (topics.previewSection) {
  if (topics.previewTab) tabs.find(tab => tab.dataset.topic === topics.previewTab)?.click();
  window.addEventListener("load", () => {
    const section = document.getElementById(topics.previewSection) || document.querySelector("." + topics.previewSection);
    if (section && topics.previewSection !== "hero") {
      window.scrollTo({top:Math.max(0,section.getBoundingClientRect().top + window.scrollY - 74),behavior:"instant"});
    }
  }, {once:true});
}
