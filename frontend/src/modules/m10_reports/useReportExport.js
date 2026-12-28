import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { canUseMood } from '../../../../backend/src/shared/moodPolicy';
import { loadConsent, subscribeConsent } from '../m01_onboarding/consentStore';
import { loadCompletedHistory } from '../m01_onboarding/baselineStore';
import { compileReport } from './reportData';
import { discard, generate, handoff, reportHistory } from './reportCache';
import { reportPages } from './reportPages';
import { formatWeeklyReportText } from './weeklyReport';

// The component is keyed by child and language. A late native result cannot
// reopen a preview after a profile change, PIN lock or permission change.
export default function useReportExport(child, language, clearMood) {
  const id = child._id;
  const [allowed, setAllowed] = useState(false);
  const [busy, setBusy] = useState(null);
  const [notice, setNotice] = useState(null);
  const [file, setFile] = useState(null);
  const [history, setHistory] = useState([]);
  const draft = useRef(null);
  const retained = useRef(false);
  const version = useRef(null);
  const generation = useRef(0);
  const lock = useRef(null);
  const active = useRef(false);

  const release = useCallback(() => {
    generation.current++;
    const entry = draft.current;
    draft.current = null;
    if (entry && !retained.current) discard(entry.name).catch(() => {});
    retained.current = false;
  }, []);

  const edit = useCallback(() => {
    release();
    setFile(null);
    setNotice(null);
  }, [release]);

  useEffect(() => {
    active.current = true;
    let reading = true;
    function update(consent) {
      version.current = consent?.version;
      setAllowed(canUseMood(consent));
    }
    loadConsent(id).then((c) => { if (reading) update(c); }).catch(() => {});
    const stop = subscribeConsent(id, (consent) => {
      reading = false;
      update(consent);
      clearMood();
      if (draft.current?.mood || lock.current === 'generate') {
        edit();
        setNotice({ error: 'CONSENT' });
      }
    });
    reportHistory(id).then((rows) => {
      if (active.current) setHistory(rows);
    }).catch(() => { if (active.current) setNotice({ error: 'HISTORY' }); });
    return () => {
      reading = false;
      active.current = false;
      stop();
      release();
    };
  }, [id, clearMood, edit, release]);

  async function run(action, work) {
    if (lock.current || !active.current) return;
    lock.current = action;
    const ticket = generation.current;
    const current = () => active.current && ticket === generation.current && AppState.currentState !== 'background';
    setBusy(action);
    setNotice(null);
    try {
      await work(current);
    } catch (err) {
      if (current()) setNotice({ error: err?.code || 'RENDER' });
    } finally {
      lock.current = null;
      if (active.current) setBusy(null);
    }
  }

  async function verifyMood(expected) {
    const actual = await loadConsent(id);
    if (!canUseMood(actual) || actual.version !== expected) {
      throw Object.assign(new Error('Report permission changed'), { code: 'CONSENT' });
    }
  }

  function create(source, sections, incomplete) {
    return run('generate', async (current) => {
      const consentVersion = version.current;
      const screenings = sections.baseline ? await loadCompletedHistory(id) : [];
      if (sections.mood) await verifyMood(consentVersion);
      if (!current()) return;
      const data = compileReport(source, { child, language, sections, incomplete, screenings });
      const { name, count, events } = await generate(id, reportPages(data), data, current);
      if (!current()) return discard(name);
      const entry = { name, count, days: data.days, mood: sections.mood, consentVersion };
      draft.current = entry;
      setHistory(events);
      setFile(entry);
    });
  }

  function share(action, report, warning) {
    return run(action, async (current) => {
      const text = action === 'text';
      const entry = text ? { days: report.periodDays } : draft.current;
      if (!entry) return;
      if (entry.mood) await verifyMood(entry.consentVersion);
      if (!current()) return;
      // A native picker can background the app and unmount this screen before
      // it finishes reading the file. Only a handoff needs the full cache TTL.
      const alreadyShared = retained.current;
      if (!text) retained.current = true;
      const message = text ? [formatWeeklyReportText(report, language), warning].filter(Boolean).join('\n') : null;
      const result = await handoff(id, entry, action, current, message);
      if (!text && !alreadyShared && !['started', 'draft'].includes(result.outcome)) {
        if (entry === draft.current) retained.current = false;
        else await discard(entry.name).catch(() => {});
      }
      if (!current()) return;
      setHistory(result.events);
      if (result.failure) throw result.failure;
      setNotice({ outcome: result.outcome });
    });
  }

  return { allowed, busy, history, notice, file, create, share, edit };
}
