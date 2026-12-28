import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { listInterventions } from '../../../api/interventions';
import { activeEpisodes } from '../../../../../backend/src/shared/interventionPolicy';
import { acknowledgeEpisodes, cacheBreakHistory, getBreakEvents } from '../breakStore';

export default function useParentAlerts(profiles, phase, onSync, openAlertId) {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const saving = useRef(false);
  const scope = profiles.map((profile) => profile._id).filter(Boolean).join(',');
  const online = phase !== 'offline' && phase !== 'syncing';
  useEffect(() => {
    let current = true;
    const ids = scope.split(',').filter(Boolean);
    // One unreadable profile must not hide a sibling's check-in.
    const readAll = async () => {
      const groups = await Promise.allSettled(ids.map(getBreakEvents));
      if (!current) return;
      if (groups.some((group) => group.status === 'rejected')) setError('error');
      setRows(groups.flatMap((group) => group.status === 'fulfilled' ? group.value : []));
    };
    async function load() {
      setError(null);
      await readAll();
      if (!current || !online) return;
      const { data } = await listInterventions({ inbox: true, openAlertId });
      if (!current || !Array.isArray(data?.breakEvents)) return;
      const writes = await Promise.allSettled(ids.map(async (id) => {
        const history = data.breakEvents.filter((row) => row.childId === id);
        if (history.length) await cacheBreakHistory(id, history, () => current, openAlertId);
      }));
      if (current && writes.some((write) => write.status === 'rejected')) setError('error');
      if (current) await readAll();
    }
    let timer;
    async function update() {
      try {
        if (AppState.currentState !== 'background') await load();
      } catch {
        if (current) setError('error');
      } finally {
        if (current && online) timer = setTimeout(update, 60000);
      }
    }
    update();
    return () => { current = false; clearTimeout(timer); };
  }, [scope, online, refresh, openAlertId]);

  async function dismiss({ latest, items }) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    const ids = items.map((row) => row.clientId);
    try {
      await acknowledgeEpisodes(latest.childId, ids);
      setError(null);
      setRows((old) => old.filter((row) => row.childId !== latest.childId || !ids.includes(row.clientId)));
      if (items.some((row) => !row.localOnly)) {
        Promise.resolve().then(() => onSync?.(latest.childId, true)).catch(() => {});
      }
    } catch {
      setError('saveError');
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  return { rows, groups: activeEpisodes(rows), busy, dismiss, error, retry: () => setRefresh((n) => n + 1) };
}
