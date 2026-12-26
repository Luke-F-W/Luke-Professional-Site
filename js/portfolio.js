const BASE = "https://raw.githubusercontent.com/Luke-F-W/Luke-F-W/refs/heads/main/LukeFW.dev/";
const README_URL = BASE + "lukeprof.md";
const PROJECTS_URL = BASE + "Projects.json";
const CONTACT_URL = BASE + "Contact.json";
const FEED_URL = BASE + "linkedinfeed.json";
const EMBED_PREFIX = "https://www.linkedin.com/embed/";

const $ = (id) => document.getElementById(id);
const el = (tag, props = {}, ...kids) => {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...kids);
  return node;
};
const fetchOk = async (url) => {
  const response = await fetch(url, { cache: "no-cache" });
  if (!response.ok) throw new Error(`${url} returned ${response.status}`);
  return response;
};
const fail = (box, message, error) => {
  console.error(message, error);
  box.replaceChildren(el("p", { className: "status", textContent: message }));
};

/* ---------- Tabs (the URL hash keeps links and the back button working) ---------- */
const TABS = ["about", "projects", "posts", "contact"];
const tabs = [...document.querySelectorAll(".tab")];
const panels = [...document.querySelectorAll(".panel")];

function show(name) {
  tabs.forEach((tab) => {
    const on = tab.dataset.tab === name;
    tab.setAttribute("aria-selected", String(on));
    tab.tabIndex = on ? 0 : -1;
  });
  panels.forEach((panel) => { panel.hidden = panel.id !== "panel-" + name; });
  const label = tabs.find((t) => t.dataset.tab === name).textContent;
  document.title = `${label} | Luke Walsh`;
  window.scrollTo(0, 0);
}
const current = () => (TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : "about");

tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => { location.hash = tab.dataset.tab; });
  tab.addEventListener("keydown", (event) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!step) return;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    next.focus();
    location.hash = next.dataset.tab;
  });
});
document.addEventListener("click", (event) => {
  const go = event.target.closest("[data-go]");
  if (go) location.hash = go.dataset.go;
});
window.addEventListener("hashchange", () => show(current()));
show(current());

/* ---------- Light / dark mode (the starting theme is set in the page head) ---------- */
const root = document.documentElement;
const themeToggle = $("theme-toggle");
const themeColor = document.querySelector('meta[name="theme-color"]');
function applyTheme(theme, save) {
  root.dataset.theme = theme;
  const label = theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  themeToggle.setAttribute("aria-label", label);
  themeToggle.title = label;
  themeColor.content = theme === "dark" ? "#3a4a33" : "#5d7650";
  if (save) {
    try { localStorage.setItem("portfolio-theme", theme); } catch (e) { /* storage blocked */ }
  }
}
applyTheme(root.dataset.theme === "dark" ? "dark" : "light", false);
themeToggle.addEventListener("click", () =>
  applyTheme(root.dataset.theme === "dark" ? "light" : "dark", true));

/* ---------- Local time ---------- */
const timeFormat = new Intl.DateTimeFormat("en-IE", { timeZone: "Europe/Dublin", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
function updateTime() { $("local-time").textContent = timeFormat.format(new Date()); }
updateTime();
setInterval(updateTime, 30000);

/* ---------- Markdown (escapes everything; only safe links allowed) ---------- */
const esc = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function inline(text) {
  let html = esc(text);
  const code = [];
  html = html.replace(/`([^`]+)`/g, (_, c) => (code.push(c), `\u0000${code.length - 1}\u0000`));
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) =>
    /^(https?:|mailto:|#|\/)/i.test(url) ? `<a href="${url}">${label}</a>` : label);
  html = html
    .replace(/\*\*\*(.+?)\*\*\*/g, "<strong><em>$1</em></strong>")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\*(.+?)\*/g, "<em>$1</em>");
  return html.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${code[i]}</code>`);
}

function markdown(src) {
  const out = [];
  let para = [], list = null, fence = null;
  const end = () => {
    if (para.length) out.push(`<p>${inline(para.join(" "))}</p>`);
    if (list) out.push(`</${list}>`);
    para = []; list = null;
  };
  const item = (tag, text) => {
    if (list !== tag) { end(); out.push(`<${tag}>`); list = tag; }
    out.push(`<li>${inline(text)}</li>`);
  };
  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trimEnd();
    if (fence) {
      if (line.startsWith("```")) { out.push(`<pre><code>${esc(fence.join("\n"))}</code></pre>`); fence = null; }
      else fence.push(raw);
      continue;
    }
    let m;
    if (line.startsWith("```")) { end(); fence = []; }
    else if (!line) end();
    else if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      end();
      const level = Math.min(6, m[1].length + 2); // the page already has an h1 and h2s
      out.push(`<h${level}>${inline(m[2])}</h${level}>`);
    }
    else if (/^(-{3,}|\*{3,}|_{3,})$/.test(line.trim())) { end(); out.push("<hr>"); }
    else if ((m = line.match(/^\s*[-*+]\s+(.*)$/))) item("ul", m[1]);
    else if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) item("ol", m[1]);
    else if ((m = line.match(/^>\s?(.*)$/))) { end(); out.push(`<blockquote><p>${inline(m[1])}</p></blockquote>`); }
    else { if (list) end(); para.push(line.trim()); }
  }
  if (fence) out.push(`<pre><code>${esc(fence.join("\n"))}</code></pre>`);
  end();
  return out.join("\n");
}

/* ---------- Loaders ---------- */
async function loadAbout() {
  const box = $("readme");
  try {
    const text = await (await fetchOk(README_URL)).text();
    // The old site's time-of-day greeting doesn't suit this one, so those lines are dropped.
    box.innerHTML = markdown(text.split(/\r?\n/).filter((l) => !l.includes("{{greeting}}")).join("\n"));
  } catch (error) {
    fail(box, "The about text could not be loaded. Refresh the page to try again.", error);
  }
  box.removeAttribute("aria-busy");
}

const themedImages = (light, dark) =>
  [[light, "logo-light"], [dark, "logo-dark"]].filter(([src]) => src)
    .map(([src, className]) => el("img", { src, className, alt: "" }));

function projectItem(project) {
  const isLogo = typeof project.image !== "string";
  const media = el("span", { className: "project-img" + (isLogo ? " logo" : "") });
  if (isLogo) media.append(...themedImages(project.image?.light, project.image?.dark));
  else media.append(el("img", { src: project.image, alt: "", loading: "lazy" }));

  const body = el("span", { className: "project-body" },
    el("h3", { textContent: project.name }),
    el("p", { textContent: project.description }));
  return el("li", {}, el("a", { className: "project", href: project.url, target: "_blank", rel: "noopener" }, media, body));
}

async function loadProjects() {
  const box = $("project-list");
  try {
    const data = await (await fetchOk(PROJECTS_URL)).json();
    box.replaceChildren(...data.projects.map(projectItem));
  } catch (error) {
    fail(box, "Projects could not be loaded. Refresh the page to try again.", error);
  }
  box.removeAttribute("aria-busy");
}

/* Posts stay as a plain card until the visitor asks for them, so LinkedIn's
   embed (and its cookie notice) only loads on request. */

function loadFrame(wrap, item) {
  if (wrap.querySelector("iframe")) return;

  wrap.querySelector(".post-gate")?.remove();

  wrap.append(el("iframe", {
    src: item.embed,
    height: Number(item.height) || 640,
    title: item.type === "repost"
      ? "Embedded LinkedIn repost"
      : "Embedded LinkedIn post",
    allowFullscreen: true,
    loading: "lazy",
  }));
}

function postItem(item) {
  const wrap = el("div", { className: "post" });

  const permalink = item.embed
    .replace("/embed/feed/update/", "/feed/update/")
    .split("?")[0];

  wrap.append(
    el("a", {
      href: permalink,
      target: "_blank",
      rel: "noopener",
      textContent: "Open on LinkedIn",
    })
  );

  loadFrame(wrap, item);

  return wrap;
}
function showPosts(box, posts, start = 0) {
  box.append(...posts.slice(start, start + 2).map(postItem));
  if (start + 2 >= posts.length) return;
  const more = el("button", { className: "btn", type: "button", textContent: "Show more posts" });
  more.onclick = () => { more.remove(); showPosts(box, posts, start + 2); };
  box.append(more);
}
async function loadPosts() {
  const box = $("posts-list");

  try {
    const items = await (await fetchOk(FEED_URL)).json();

    const posts = (Array.isArray(items) ? items : []).filter(
      (i) => i && typeof i.embed === "string" &&
        i.embed.startsWith(EMBED_PREFIX)
    );

    if (!posts.length) throw new Error("No posts in feed.");

    box.replaceChildren();
    showPosts(box, posts);
    $("posts-tools").hidden = true;

  } catch (error) {
    fail(box, "Posts could not be loaded. They are also on LinkedIn, or refresh to try again.", error);
  }

  box.removeAttribute("aria-busy");
}


function contactItem(contact) {
  const f = Object.fromEntries(Object.entries(contact).map(([k, v]) => [k.toLowerCase(), v]));
  return el("li", {}, el("a", { href: f.url }, ...themedImages(f.lightimage, f.darkimage), el("span", { textContent: f.display })));
}

function heroLink(contact) {
  const f = Object.fromEntries(Object.entries(contact).map(([k, v]) => [k.toLowerCase(), v]));
  const link = el("a", { href: f.url, title: f.display }, ...themedImages(f.lightimage, f.darkimage));
  link.setAttribute("aria-label", f.display);
  return link;
}

async function loadContacts() {
  const box = $("contacts-list");
  try {
    const data = await (await fetchOk(CONTACT_URL)).json();
    const contacts = Object.values(data);
    box.replaceChildren(...contacts.map(contactItem));
    $("hero-links").replaceChildren(...contacts.map(heroLink));
  } catch (error) {
    fail(box, "Contact links could not be loaded. Refresh the page to try again.", error);
  }
  box.removeAttribute("aria-busy");
}

loadAbout();
loadProjects();
loadPosts();
loadContacts();