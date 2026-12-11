(() => {
  "use strict";
  const courses = Array.from(document.querySelectorAll(".course"));
  const markers = Array.from(document.querySelectorAll(".chapters a"));
  const views = Array.from(document.querySelectorAll("[data-view]"));
  const specimen = document.querySelector(".specimen");
  const image = document.querySelector("#specimen-img");
  const caption = document.querySelector("#plate-caption");
  const numeral = document.querySelector("#specimen-number");
  const notes = [
    { numeral: "I.", liquor: "琥珀金", leaf: "条索微舒", alt: "琥珀金的茶汤，杯缘聚着细小的茶沫", leafAlt: "细长的褐绿叶条互相交叠，边缘仍略微卷起", seconds: 10 },
    { numeral: "II.", liquor: "赤铜色", leaf: "叶缘渐展", alt: "杯中茶汤加深为赤铜色，光落在杯沿", leafAlt: "茶叶的边缘渐渐舒展，能辨出细小锯齿", seconds: 15 },
    { numeral: "III.", liquor: "浅蜜色", leaf: "叶脉显露", alt: "浅蜜色茶汤沉在米色釉碗中", leafAlt: "两片舒展的水仙叶，浅金色侧脉清晰可见", seconds: 25 },
  ];
  let active = 0;
  let view = "liquor";
  function paint() {
    const note = notes[active];
    image.src = "./art/" + view + "-" + (active + 1) + ".webp";
    image.alt = view === "leaf" ? note.leafAlt : note.alt;
    image.classList.remove("fresh");
    image.getBoundingClientRect();
    image.classList.add("fresh");
    caption.textContent = note[view];
    numeral.textContent = note.numeral;
    specimen.dataset.view = view;
    markers.forEach((marker, i) => {
      if (i === active) marker.setAttribute("aria-current", "step");
      else marker.removeAttribute("aria-current");
    });
    views.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.view === view)));
  }
  function inspectScroll() {
    const mobile = window.matchMedia("(max-width: 700px) and (min-height: 461px)").matches;
    const readingLine = mobile ? specimen.offsetHeight + 36 : window.innerHeight * .44;
    let index = 0;
    courses.forEach((course, i) => {
      if (course.getBoundingClientRect().top <= readingLine) index = i;
    });
    if (active !== index) {
      active = index;
      paint();
    }
  }
  let pending = false;
  function syncScroll() {
    if (pending) return;
    pending = true;
    requestAnimationFrame(() => {
      pending = false;
      inspectScroll();
    });
  }
  function measure() {
    document.documentElement.style.setProperty("--specimen-height", specimen.offsetHeight + 4 + "px");
    syncScroll();
  }
  views.forEach(button => {
    button.addEventListener("click", () => {
      if (view === button.dataset.view) return;
      view = button.dataset.view;
      paint();
    });
  });
  // Move straight to the selected chapter, even with large gaps between chapters.
  markers.forEach((marker, index) => {
    marker.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      try { history.replaceState(null, "", marker.hash); } catch { location.hash = marker.hash; }
      courses[index].scrollIntoView({ behavior: "instant", block: "start" });
      courses[index].setAttribute("tabindex", "-1");
      courses[index].focus({ preventScroll: true });
      active = index;
      paint();
    });
  });
  window.addEventListener("scroll", syncScroll, { passive: true });
  window.addEventListener("resize", measure);
  if ("ResizeObserver" in window) new ResizeObserver(measure).observe(specimen);
  measure();

  const select = document.querySelector("#brew-course");
  const display = document.querySelector("#countdown");
  const status = document.querySelector("#status");
  const start = document.querySelector("#start");
  const reset = document.querySelector("#reset");
  let remaining = notes[0].seconds * 1000;
  let deadline = 0;
  let interval;
  let phase = "ready";
  function showTime() {
    display.textContent = "00:" + String(Math.ceil(remaining / 1000)).padStart(2, "0");
  }
  function setPhase(next) {
    phase = next;
    const states = {
      ready: ["待注水", "开始计时"], running: ["正在浸泡", "暂停"],
      paused: ["计时已暂停", "继续计时"], finished: ["时间到，请出汤。", "再泡一次"],
    };
    [status.textContent, start.textContent] = states[phase];
    reset.disabled = phase === "ready";
  }
  function tick() {
    remaining = Math.max(0, deadline - Date.now());
    showTime();
    if (remaining <= 0) {
      clearInterval(interval);
      setPhase("finished");
    }
  }
  function resetClock() {
    clearInterval(interval);
    remaining = notes[Number(select.value)].seconds * 1000;
    showTime();
    setPhase("ready");
  }
  start.addEventListener("click", () => {
    if (phase === "running") {
      tick();
      clearInterval(interval);
      if (remaining > 0) setPhase("paused");
      return;
    }
    if (phase === "finished") resetClock();
    deadline = Date.now() + remaining;
    setPhase("running");
    interval = setInterval(tick, 160);
  });
  reset.addEventListener("click", resetClock);
  select.addEventListener("change", resetClock);
  document.querySelectorAll("[data-brew]").forEach(link => {
    link.addEventListener("click", () => {
      if (select.value === link.dataset.brew) return;
      select.value = link.dataset.brew;
      resetClock();
    });
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && phase === "running") tick();
  });
})();
{
  const photo = document.querySelector("#cover-gaiwan");
  const cup = document.querySelector("#cover-cup");
  const label = document.querySelector("#cover-label");
  const plate = document.querySelector("#cover-plate");
  const note = document.querySelector("#pour-note");
  const controls = Array.from(document.querySelectorAll("[data-pour]"));
  const plates = [
    { name: "席上茶器", note: "点选一巡，试看汤色", plate: "I" },
    { name: "头巡 · 琥珀金", note: "焙火香里，带一点熟栗。", plate: "II", alt: "米色釉碗里的琥珀金茶汤" },
    { name: "二巡 · 赤铜色", note: "兰香绕着湿木的气息。", plate: "III", alt: "米色釉碗里的赤铜色茶汤" },
    { name: "三巡 · 浅蜜色", note: "茶味渐轻，蔗甜留在舌根。", plate: "IV", alt: "米色釉碗里的浅蜜色茶汤" },
  ];
  controls.forEach((control, index) => {
    control.addEventListener("click", () => {
      if (control.getAttribute("aria-pressed") === "true") return;
      controls.forEach(button => button.setAttribute("aria-pressed", String(button === control)));
      const selected = plates[index];
      cup.hidden = index === 0;
      photo.alt = index === 0 ? "牛皮纸上的象牙色盖碗，斜搭的碗盖下露出琥珀茶汤" : "";
      if (index) {
        cup.src = "./art/liquor-" + index + ".webp";
        cup.alt = selected.alt;
        cup.classList.remove("pouring");
        cup.getBoundingClientRect();
        cup.classList.add("pouring");
      }
      plate.textContent = "Plate " + selected.plate + ".";
      label.textContent = selected.name;
      note.textContent = selected.note;
    });
  });
}
