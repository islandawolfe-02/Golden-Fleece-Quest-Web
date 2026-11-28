// PROBE: must FAIL lint with react-hooks/exhaustive-deps (title is used but not listed).
import { useEffect } from 'react';

export function Title({ title }: { title: string }) {
  useEffect(() => {
    document.title = title;
  }, []);
  return null;
}
