// Thermobanko Client-side JavaScript
const printForm = document.getElementById("printForm");
const printButton = document.getElementById("printButton");
const confettiOverlay = document.getElementById("confettiOverlay");
const errorMessage = document.getElementById('errorMessage');
const CONFETTI_ANIMATION_DURATION = 3000;

// Limits will be loaded from backend /api/limits. Defaults kept for resilience.
let MAX_LINES = 24;
let MAX_COLS = 48;
let MAX_MESSAGE_CHARS = MAX_LINES * MAX_COLS;

async function loadLimits() {
  try {
    const res = await fetch('/api/limits');
    if (!res.ok) throw new Error('no limits');
    const data = await res.json();
    if (data && typeof data.maxLines === 'number') MAX_LINES = Number(data.maxLines);
    if (data && typeof data.maxCols === 'number') MAX_COLS = Number(data.maxCols);
    // Prefer server-calculated maxChars when available to avoid client/server mismatch
    if (data && typeof data.maxChars === 'number') {
      MAX_MESSAGE_CHARS = Number(data.maxChars);
    } else {
      MAX_MESSAGE_CHARS = MAX_LINES * MAX_COLS;
    }
    
    if (data && data.colors && typeof data.colors === 'object') {
      const root = document.documentElement;
      const colorMap = {
        'primary': '--primary-color',
        'primaryHover': '--primary-hover-color',
        'text': '--text-color',
        'bg': '--bg-color',
        'cardBg': '--card-bg-color',
        'border': '--border-color',
        'shadow': '--shadow-color',
        'warning': '--warning',
        'warningBg': '--warningBg',
        'warningBorder': '--warningBorder',
        'errorFill': '--errorFill',
        'muted': '--muted',
        'mutedDark': '--mutedDark',
        'secondary': '--secondary',
        'textareaBg': '--textareaBg',
        'textareaTxt': '--textareaTxt',
        'disabled': '--disabled',
        'confettiRed': '--confettiRed',
        'confettiGreen': '--confettiGreen',
        'confettiYellow': '--confettiYellow',
        'confettiBlue': '--confettiBlue',
        'confettiPurple': '--confettiPurple',
        'inputBg': '--inputBg',
        'progressBg': '--progressBg',
        'labelText': '--labelText'
      };
      
      Object.keys(colorMap).forEach(key => {
        if (data.colors[key]) {
          root.style.setProperty(colorMap[key], data.colors[key]);
        }
      });
    }
    
    console.log('Loaded limits', { MAX_LINES, MAX_COLS, MAX_MESSAGE_CHARS, colors: data.colors ? 'applied' : 'not provided' });
  } catch (e) {
    console.warn('Could not load limits from server, using defaults', e);
  }
}

function normalizeMessageForSend(s) {
  if (typeof s !== 'string') return '';
  let str = s.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  try {
    str = str.replace(/[^\t\n\x20-\x7E\xA0-\u{10FFFF}]/gu, '');
  } catch (e) {
    str = str.replace(/\u0000/g, '');
  }
  return str;
}

const linesFill = document.getElementById('linesFill');
const charsFill = document.getElementById('charsFill');
const linesLabel = document.getElementById('linesLabel');
const charsLabel = document.getElementById('charsLabel');
const messageEl = document.querySelector('textarea[name="message"]');

if (messageEl && linesFill && charsFill) {
  const updateCount = () => {
    const normalized = messageEl.value.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    const lines = normalized.split('\n');
    const printableChars = lines.reduce((acc, l) => acc + l.length, 0);

    if (linesFill) {
      const pct = (MAX_LINES > 0) ? Math.min(100, Math.round((lines.length / MAX_LINES) * 100)) : (lines.length ? 100 : 0);
      linesFill.style.width = pct + '%';
      linesFill.classList.toggle('over', lines.length > MAX_LINES);
      const pr = linesFill.parentElement;
      if (pr) {
        pr.setAttribute('aria-valuenow', String(pct));
        pr.setAttribute('title', `${lines.length} / ${MAX_LINES} lines`);
      }
      if (linesLabel) linesLabel.textContent = `${lines.length} / ${MAX_LINES}`;
    }

    if (charsFill) {
      const pctC = (MAX_MESSAGE_CHARS > 0) ? Math.min(100, Math.round((printableChars / MAX_MESSAGE_CHARS) * 100)) : (printableChars ? 100 : 0);
      charsFill.style.width = pctC + '%';
      charsFill.classList.toggle('over', printableChars > MAX_MESSAGE_CHARS);
      const prc = charsFill.parentElement;
      if (prc) {
        prc.setAttribute('aria-valuenow', String(pctC));
        prc.setAttribute('title', `${printableChars} / ${MAX_MESSAGE_CHARS} chars`);
      }
      if (charsLabel) charsLabel.textContent = `${printableChars} / ${MAX_MESSAGE_CHARS}`;
    }
  };

  const enforceGridLimits = () => {
    let orig = messageEl.value;
    let normalized = orig.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    let lines = normalized.split('\n');

    lines = lines.map(l => (l.length > MAX_COLS ? l.slice(0, MAX_COLS) : l));

    if (lines.length > MAX_LINES) {
      lines = lines.slice(0, MAX_LINES);
    }

    let printableTotal = lines.reduce((acc, l) => acc + l.length, 0);
    if (printableTotal > MAX_MESSAGE_CHARS) {
      let remaining = MAX_MESSAGE_CHARS;
      const kept = [];
      for (const l of lines) {
        if (remaining <= 0) break;
        if (l.length <= remaining) {
          kept.push(l);
          remaining -= l.length;
        } else {
          kept.push(l.slice(0, remaining));
          remaining = 0;
        }
      }
      lines = kept;
    }

    let newVal = lines.join('\n');

    if (newVal !== orig) {
      const pos = messageEl.selectionStart;
      messageEl.value = newVal;
      const safePos = Math.min(pos, newVal.length);
      messageEl.selectionStart = messageEl.selectionEnd = safePos;
    }
  };

  messageEl.addEventListener('input', (e) => {
    enforceGridLimits();
    updateCount();
  });

  messageEl.addEventListener('paste', (ev) => {
    setTimeout(() => {
      enforceGridLimits();
      updateCount();
    }, 0);
  });

  enforceGridLimits();
  updateCount();
}

function renderRuler() {
  const ticksEl = document.getElementById('rulerTicks');
  if (!ticksEl) return;
  const parts = [];
  for (let i = 1; i <= MAX_COLS; i++) {
    const display = (i % 10).toString();
    parts.push(display);
  }
  ticksEl.textContent = parts.join('');
}

window.addEventListener('DOMContentLoaded', () => {
  loadLimits().finally(() => {
    loadWhoami();
    if (messageEl && MAX_LINES) {
      messageEl.setAttribute('rows', String(MAX_LINES));
    }
    if (messageEl) messageEl.dispatchEvent(new Event('input'));
    try { renderRuler(); } catch (e) { }
  });
});

async function loadWhoami() {
  try {
    const res = await fetch('/whoami');
    if (!res.ok) throw new Error('Failed to fetch whoami');
    const data = await res.json();
    const greetingEl = document.getElementById('greeting');
    const whoamiDiv = document.getElementById('whoami');

    const userLabel = data.alias || data.ip || 'there';
    if (greetingEl) greetingEl.textContent = `Hi ${userLabel}!`;
    whoamiDiv.innerText = `Prints: ${data.count}`;

    const aliasWrap = document.getElementById('aliasWrap');
    const aliasInput = document.getElementById('alias');
    if (data.alias) {
      if (aliasWrap) aliasWrap.style.display = 'none';
      if (aliasInput) { aliasInput.value = data.alias; aliasInput.disabled = true; }
    } else {
      if (aliasWrap) aliasWrap.style.display = 'block';
      if (aliasInput) { aliasInput.value = ''; aliasInput.disabled = false; try { aliasInput.focus(); } catch (e) {} }
    }
  } catch (err) {
    console.error('loadWhoami error', err);
    const greetingEl = document.getElementById('greeting');
    if (greetingEl) greetingEl.textContent = 'Hi there';
    const whoamiDiv = document.getElementById('whoami');
    whoamiDiv.innerText = `Your IP: unknown  •  Prints: ?`;
  }
}

function createConfetti() {
  const confettiCount = 80;
  for (let i = 0; i < confettiCount; i++) {
    const confetti = document.createElement("div");
    confetti.classList.add("confetti");
    confettiOverlay.appendChild(confetti);

    const startX = 50 + (Math.random() - 0.5) * 40;
    const startY = 50 + (Math.random() - 0.5) * 40;

    confetti.style.left = `${startX}vw`;
    confetti.style.top = `${startY}vh`;

    confetti.style.setProperty('--confetti-duration', `${2 + Math.random() * 2}s`);
    confetti.style.animationDelay = `${Math.random() * 0.8}s`;
  }
}

async function sendPayload(text) {
  printButton.disabled = true;
  const origPrintText = printButton.textContent;
  printButton.textContent = "Sending...";

  if (errorMessage) {
    errorMessage.style.display = 'none';
    errorMessage.textContent = '';
  }

  confettiOverlay.classList.add("show");

  confettiOverlay
    .querySelectorAll(".confetti")
    .forEach((c) => c.remove());
  createConfetti();

  let formSubmitComplete = false;
  let animationComplete = false;

  try {
    const prepared = normalizeMessageForSend(text);

    if (!prepared || prepared.replace(/[\s\n\t]/g, '') === '') {
      throw new Error('Validation error: Message cannot be empty or only whitespace.');
    }

    const lines = prepared.split('\n');
    if (lines.length > MAX_LINES) {
      throw new Error(`Validation error: Too many lines (${lines.length}). Maximum ${MAX_LINES}.`);
    }
    for (const l of lines) {
      if (l.length > MAX_COLS) {
        throw new Error(`Validation error: A line is too long (${l.length}). Max ${MAX_COLS} columns.`);
      }
    }

    const preparedLines = prepared.split('\n');
    const printablePrepared = preparedLines.reduce((acc, l) => acc + l.length, 0);
    if (printablePrepared > MAX_MESSAGE_CHARS) {
      throw new Error(`Validation error: Message too long (${printablePrepared} printable chars). Maximum ${MAX_MESSAGE_CHARS}.`);
    }

    let hidden = printForm.querySelector('input[name="_normalized_message"]');
    if (!hidden) {
      hidden = document.createElement('input');
      hidden.type = 'hidden';
      hidden.name = '_normalized_message';
      printForm.appendChild(hidden);
    }
    hidden.value = prepared;

    const formData = new FormData(printForm);
    const urlEncoded = new URLSearchParams(formData);
    const response = await fetch(printForm.action, {
      method: printForm.method,
      headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
      body: urlEncoded,
    });

    if (!response.ok) {
      let errorBody = null;
      try {
        errorBody = await response.json();
      } catch (e) {
        try { errorBody = await response.text(); } catch (e2) { errorBody = String(e2); }
      }

      const errorDetail = (typeof errorBody === 'string') ? errorBody : (errorBody && typeof errorBody === 'object' ? JSON.stringify(errorBody) : String(errorBody));
      throw new Error(`HTTP error! status: ${response.status} - ${errorDetail}`);
    }

    const json = await response.json().catch(() => null);
    formSubmitComplete = true;

    if (text === messageEl.value) {
      printForm.reset();

      try { if (messageEl) messageEl.dispatchEvent(new Event('input')); } catch (e) { /* ignore */ }
    }

    if (json && typeof json.count === 'number') {
      const whoamiDiv = document.getElementById('whoami');
      const identity = json.alias ? `${json.alias} (${json.ip || 'unknown'})` : (json.ip || 'unknown');
      whoamiDiv.innerText = `You: ${identity}  •  Prints: ${json.count}`;

      const greetingEl = document.getElementById('greeting');
      const displayLabel = json.alias || json.ip || 'there';
      if (greetingEl) greetingEl.textContent = `Hi ${displayLabel}!`;

      if (json.alias) {
        const aliasWrap = document.getElementById('aliasWrap');
        const aliasInput = document.getElementById('alias');
        if (aliasWrap) aliasWrap.style.display = 'none';
        if (aliasInput) { aliasInput.value = json.alias; aliasInput.disabled = true; }
      }
    }

  } catch (error) {
    console.error("Error submitting form:", error);
    printButton.disabled = false;
    printButton.textContent = origPrintText || "Print Message";
    confettiOverlay.classList.remove("show");

    if (errorMessage) {
      let userMsg = "Failed to send message.";
      const match = error.message.match(/status:\s*(\d+)\s*-\s*(\{.*\})/);
      if (match) {
        const status = match[1];
        let details;
        try { details = JSON.parse(match[2]); } catch { }
        if (status === "429" && details && details.error === "Too many requests") {
          userMsg = `⏳ Too many requests. Please wait ${details.retry_after_seconds || '?'} seconds and try again.`;
        } else if (details && details.error) {
          userMsg = `Error: ${details.error}`;
        }
      } else if (error.message && error.message.startsWith('Validation error:')) {
        userMsg = error.message;
      }
      errorMessage.textContent = userMsg;
      errorMessage.style.display = 'block';
    } else {
      console.error('Failed to send message (no error UI):', error.message);
    }

    return;
  }

  await new Promise(resolve => setTimeout(resolve, CONFETTI_ANIMATION_DURATION));
  animationComplete = true;

  if (formSubmitComplete && animationComplete) {
    confettiOverlay.classList.remove('show');
    printButton.disabled = false;
    printButton.textContent = origPrintText || 'Print Message';
    loadWhoami();
  }
}

printForm.addEventListener("submit", async function (event) {
  event.preventDefault();
  await sendPayload(messageEl.value);
});
