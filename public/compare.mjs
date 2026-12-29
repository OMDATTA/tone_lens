const button = document.querySelector('#remote');
const box = document.querySelector('#comparison');
const input = document.querySelector('#input');
let revision = 0;
function invalidate() {
  revision++;
  box.textContent = '';
}
input.addEventListener('input', invalidate);
document.querySelector('#examples').addEventListener('click', invalidate);
document.querySelector('#clear').addEventListener('click', invalidate);
button.onclick = async () => {
  const text = input.value.trim(),
    version = revision;
  if (!text) {
    box.textContent = 'Enter a message first.';
    return;
  }
  button.disabled = true;
  box.textContent = 'Waiting for BERTweet and RoBERTa…';
  try {
    const response = await fetch('/api/compare', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
      signal: AbortSignal.timeout(30000),
    });
    if (response.status === 503 || response.status === 404) throw Error('setup');
    if (!response.ok) throw Error();
    const { sentiment: s, sarcasm: a } = await response.json();
    if (version !== revision) return;
    const pct = (v) => (v * 100).toFixed(1) + '%';
    box.textContent =
      'BERTweet · ' +
      s.label +
      ' (' +
      pct(Math.max(...s.scores)) +
      ')   |   RoBERTa · ' +
      a.label +
      ' (sarcasm score ' +
      pct(a.scores[1]) +
      ', cutoff ' +
      pct(a.threshold) +
      '). Scores are uncalibrated.';
  } catch (e) {
    if (version === revision)
      box.textContent =
        e.message === 'setup'
          ? 'Transformer endpoint is not configured. Local models remain available.'
          : 'The service may be starting up. Retry in a minute. Local results remain available.';
  } finally {
    button.disabled = false;
  }
};

// No message content is included in this configuration check.
async function checkAvailability() {
  const availability = document.querySelector('#availability');
  try {
    const response = await fetch('/api/compare', { signal: AbortSignal.timeout(6000) });
    const configured = response.ok && (await response.json()).configured === true;
    if (!configured) throw Error('offline');
    availability.textContent = 'Optional remote inference';
    button.disabled = false;
  } catch {
    button.hidden = true;
    availability.innerHTML =
      'Local mode · <a href="https://github.com/OMDATTA/tone_lens/blob/main/ToneLens_Transformers.ipynb">View the training notebook</a>';
  }
}
void checkAvailability();
