/** YouTube chapters: paste a timestamp outline → format → check → copy or download. */
import { chaptersResult, formatSeconds, type ChapterIssue } from '../../lib/chapters';
import { parseOffset } from '../../lib/subtitle/time';
import { announce, button, copyText, downloadFile, h, t, toast } from '../ui';
import { actionsBar, messages, summary } from '../results';
import { codeView } from '../preview';
import { StickyBar } from '../sticky';

const card = document.querySelector<HTMLElement>('[data-chapters]')!;
const input = card.querySelector<HTMLTextAreaElement>('#ch-input')!;
const durationInput = card.querySelector<HTMLInputElement>('#ch-duration')!;
const inputErr = card.querySelector<HTMLElement>('[data-ch-err]')!;
const durationErr = card.querySelector<HTMLElement>('#ch-duration-err')!;
const durationWrap = card.querySelector<HTMLElement>('.ch-duration .field-wrap')!;
const runBtn = card.querySelector<HTMLButtonElement>('[data-run]')!;
const resultEl = card.querySelector<HTMLElement>('[data-result]')!;
/** The phone action bar above the tab bar, as on the file tools. */
const sticky = new StickyBar(document.querySelector<HTMLElement>('[data-sticky]')!);

/** Video length in ms, null when left empty, or "bad" when the field cannot be read. */
function readDuration(): number | null | 'bad' {
  const text = durationInput.value.trim();
  if (!text) return null;
  const ms = parseOffset(text);
  return ms === null || ms <= 0 ? 'bad' : ms;
}

function showDurationError(bad: boolean) {
  durationErr.hidden = !bad;
  durationErr.textContent = bad ? t('ch.durationErr') : '';
  durationWrap.classList.toggle('has-error', bad);
  durationInput.setAttribute('aria-invalid', bad ? 'true' : 'false');
}

/** The preview scrolls; give it a tab stop and an accessible name. */
function focusablePreview(el: HTMLElement, label: string): HTMLElement {
  el.querySelectorAll<HTMLElement>('.code').forEach((box) => {
    box.tabIndex = 0;
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', label);
  });
  return el;
}

function issueText(i: ChapterIssue): string {
  return t(i.code, { ...(i.params ?? {}), line: i.line });
}

function render(text: string, durationMs: number | null) {
  const r = chaptersResult(text, { durationMs });
  const errors = r.issues.filter((i) => i.level === 'error');
  const warnings = r.issues.filter((i) => i.level === 'warning');
  const notes = r.issues.filter((i) => i.level === 'info');
  const status = errors.length ? 'error' : warnings.length ? 'warning' : 'success';
  const headline = errors.length
    ? t('ch.headline.fail', { count: errors.length })
    : warnings.length
      ? t('ch.headline.warn', { count: warnings.length })
      : t('ch.headline.ok');
  const last = r.chapters[r.chapters.length - 1];
  const metrics: { label: string; value: string | number }[] = [{ label: t('ch.m.chapters'), value: r.chapters.length }];
  if (last) {
    const seen = durationMs === null ? null : durationMs - last.timeMs;
    // A last chapter at or past the end has no length to show; "0 s" read as "this chapter is 0 seconds".
    metrics.push({
      label: t('ch.m.last'),
      value: seen === null ? t('ch.lastUnknown') : seen > 0 ? t('ch.lastKnown', { seconds: formatSeconds(seen) }) : t('ch.lastBeyond'),
    });
  }
  const msgs = [
    ...errors.map((i) => ({ status: 'error' as const, text: issueText(i) })),
    ...warnings.map((i) => ({ status: 'warning' as const, text: issueText(i) })),
    ...notes.map((i) => ({ status: 'info' as const, text: issueText(i) })),
  ];
  resultEl.replaceChildren(
    summary(status, headline, metrics),
    ...(r.output
      ? [
          actionsBar(
            button({
              label: t('ch.download'), variant: 'primary', size: 'lg', icon: 'download', attrs: { 'data-download-btn': '' },
              onClick: () => {
                downloadFile(r.output, 'subrick-chapters.txt');
                toast(t('toast.downloaded', { name: 'subrick-chapters.txt' }));
              },
            }),
            [button({ label: t('ch.copy'), variant: 'tonal', icon: 'copy', onClick: async () => toast((await copyText(r.output)) ? t('ch.copied') : t('act.copyFailed')) })],
          ),
        ]
      : []),
    messages(msgs) ?? '',
    ...(r.output ? [h('h3', { class: 'ch-out-title' }, t('ch.output')), focusablePreview(codeView(r.output), t('ch.output'))] : []),
  );
  resultEl.hidden = false;
  announce(headline);
  const head = resultEl.querySelector<HTMLElement>('[data-result-heading]');
  (head ?? resultEl).focus({ preventScroll: false });
  const action = resultEl.querySelector<HTMLButtonElement>('.result-actions .btn-primary');
  // Phones have the sticky bar; everywhere, when the action row (download and copy) does not fit
  // below the fold, bring the result heading to the top so both are on screen without scrolling back.
  const bar = resultEl.querySelector<HTMLElement>('.result-actions');
  if (head && bar && bar.getBoundingClientRect().bottom > innerHeight) head.scrollIntoView({ block: 'start' });
  sticky.set(action);
}

runBtn.addEventListener('click', () => {
  const text = input.value;
  if (!text.trim()) {
    inputErr.hidden = false;
    input.focus();
    return;
  }
  inputErr.hidden = true;
  const duration = readDuration();
  showDurationError(duration === 'bad');
  if (duration === 'bad') {
    durationInput.focus();
    return;
  }
  render(text, duration);
});

input.addEventListener('input', () => {
  if (!inputErr.hidden && input.value.trim()) inputErr.hidden = true;
});
durationInput.addEventListener('input', () => showDurationError(false));
