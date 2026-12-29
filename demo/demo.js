import { watch } from "../dist/index.js";

const duration = 20;
const elapsed = document.querySelector("#elapsed");
const savings = document.querySelector("#savings");
const stop = document.querySelector("#stop");
const code = document.querySelector("pre code");
const copy = document.querySelector("#copy");
const options = document.querySelectorAll("[data-step]");
let cancel, timer, feedback;

function counter(selector) {
  const panel = document.querySelector(selector);
  const label = panel.querySelector("strong");
  const count = panel.querySelector("b");
  const bars = Array.from({ length: duration + 1 }, () =>
    document.createElement("span"),
  );
  panel.querySelector(".track").replaceChildren(...bars);

  return {
    writes: 0,
    write(value, second) {
      label.textContent = value;
      count.textContent = ++this.writes;
      count.nextElementSibling.textContent =
        this.writes === 1 ? "write" : "writes";
      bars[second].className = "written";
    },
  };
}

function finish() {
  cancel?.();
  clearTimeout(timer);
  stop.disabled = true;
}

function start() {
  finish();
  const step = Number(
    document.querySelector('[aria-pressed="true"]').dataset.step,
  );
  code.textContent = `import { watch } from "good-until";

const posted = Date.now();
const stop = watch(
  now => {
    const age = now.since(posted, "second");
    return Math.floor(age / ${step}) * ${step} + "s ago";
  },
  label => console.log(label),
);

// Call stop() to unsubscribe.`;
  copy.textContent = "Copy code";
  stop.disabled = false;
  const poll = counter("#poll");
  const tracked = counter("#watch");
  const origin = Date.now();
  const label = (seconds) => Math.floor(seconds / step) * step + "s ago";
  let pollDone = false,
    watchDone = false;

  function record(counter, value, second) {
    counter.write(value, second);
    const diff = poll.writes - tracked.writes;
    savings.textContent =
      diff === 0
        ? "Same number of writes"
        : `${Math.abs(diff)} ${diff > 0 ? "fewer" : "more"} ${Math.abs(diff) === 1 ? "write" : "writes"} with good-until`;
    // Either timer can fire first at the final boundary.
    if (pollDone && watchDone) finish();
  }

  const secondNow = () =>
    Math.min(duration, Math.max(0, Math.floor((Date.now() - origin) / 1000)));

  // Align polls to the start time so a delayed tick won't shift later ones.
  function refresh(target) {
    const second = secondNow();
    if (second >= target) {
      elapsed.textContent = second + "s / " + duration + "s";
      pollDone = second === duration;
      record(poll, label(second), second);
      if (pollDone) return;
      target = second + 1;
    }
    const delay = origin + target * 1000 - Date.now();
    timer = setTimeout(() => refresh(target), Math.max(1, delay));
  }

  refresh(0);
  cancel = watch(
    (now) =>
      now.isBefore(origin + duration * 1000)
        ? label(now.since(origin, "second"))
        : label(duration),
    (value) => {
      watchDone = value === label(duration);
      record(tracked, value, secondNow());
    },
  );
}

for (const option of options) {
  option.onclick = () => {
    for (const button of options)
      button.setAttribute("aria-pressed", button === option);
    start();
  };
}
stop.onclick = finish;
document.querySelector("#restart").onclick = start;
copy.onclick = async () => {
  clearTimeout(feedback);
  try {
    await navigator.clipboard.writeText(code.textContent);
    copy.textContent = "Copied!";
  } catch {
    window.getSelection().selectAllChildren(code);
    copy.textContent = "Selected — copy manually";
  }
  feedback = setTimeout(() => (copy.textContent = "Copy code"), 2500);
};
start();
