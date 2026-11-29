import { QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createQueryClient } from './game/queryClient';
import { MotionRoot } from './motion/MotionRoot';
import './styles/index.css';

const rootElement = document.getElementById('root');
if (rootElement === null) {
  // Fail loudly: without #root there is nothing to draw into.
  throw new Error('index.html is missing <div id="root">');
}

createRoot(rootElement).render(
  <StrictMode>
    <QueryClientProvider client={createQueryClient()}>
      <MotionRoot>
        <App />
      </MotionRoot>
    </QueryClientProvider>
  </StrictMode>,
);
