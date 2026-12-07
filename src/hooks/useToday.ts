import { useEffect, useState } from 'react';
import { dailyDateKey, msUntilNextReset } from '../lib/dates';

const MAX_WAIT_MS = 60_000;

export function useToday(): string {
  const [today, setToday] = useState(() => dailyDateKey());

  useEffect(() => {
    let timer = 0;
    const check = () => setToday(dailyDateKey());
    const schedule = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        check();
        schedule();
      }, Math.min(msUntilNextReset() + 250, MAX_WAIT_MS));
    };
    const wake = () => {
      if (document.visibilityState === 'visible') {
        check();
        schedule();
      }
    };
    schedule();
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('pageshow', wake);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('focus', wake);
      window.removeEventListener('pageshow', wake);
    };
  }, []);

  return today;
}
