// Runs before anything is drawn, on the website and in the clinic app. It settles light or dark, and gives a phone the desktop page when it asks for one.
{
  const root = document.documentElement, tag = document.querySelector<HTMLMetaElement>("meta[name=viewport]"), read = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };
  // A frame that shows the page on another screen carries the name "skin-view", and sometimes the colours it shall have.
  const inside = window.name.startsWith("skin-view"), look = window.name.split(":")[1] ?? read("look"), view = read("view");
  if (look) root.dataset["theme"] = look;
  // "Request Desktop Website" makes an iPhone say that it is a Mac, and an Android phone that it is a computer with Linux. No computer has a touch screen as small as a phone.
  const asked = !/Mobi|Android|iPhone|iPod/.test(navigator.userAgent) && navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) < 600;
  if (!inside && (view === "desktop" || (asked && view !== "phone"))) { if (self === top && tag) tag.content = "width=1280"; if (innerWidth < 860 || view === "desktop") root.dataset["wide"] = "1"; }
}
