// Runs before anything is drawn. It settles light or dark, and gives a phone the desktop page when it asks for one.
{
  const root = document.documentElement, tag = document.querySelector<HTMLMetaElement>("meta[name=viewport]"), read = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
  // A frame that shows the page on another screen carries the name "skin-view", and sometimes the colours it shall have.
  const inside = window.name.startsWith("skin-view"), look = window.name.split(":")[1] ?? read("look"), view = read("view");
  if (look) root.dataset["theme"] = look;
  // "Request Desktop Website" on an iPhone says it is a Mac. No Mac has a touch screen as small as a phone.
  const asked = /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 600;
  if (!inside && (view === "desktop" || (asked && view !== "phone"))) { if (self === top && tag) tag.content = "width=1280"; if (innerWidth < 860 || view === "desktop") root.dataset["wide"] = "1"; }
}
