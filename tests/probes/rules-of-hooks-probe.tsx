// PROBE: must FAIL lint with react-hooks/rules-of-hooks (a hook called inside an if).
import { useState } from 'react';

export function Bad({ show }: { show: boolean }) {
  if (show) {
    const [text] = useState('hi');
    return <p>{text}</p>;
  }
  return null;
}
