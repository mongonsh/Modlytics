import './index.css';

import { navigateTo } from '@devvit/web/client';
import { context, requestExpandedMode } from '@devvit/web/client';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

export const Splash = () => {
  return (
    <div className="relative flex min-h-screen flex-col justify-center bg-slate-950 px-6 text-white">
      <div className="mx-auto w-full max-w-[520px]">
        <div className="mb-6 grid grid-cols-3 gap-2">
          <div className="h-2 rounded-sm bg-emerald-400" />
          <div className="h-2 rounded-sm bg-blue-500" />
          <div className="h-2 rounded-sm bg-amber-300" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-normal text-slate-400">
          r/{context.subredditName ?? 'subreddit'} operations
        </p>
        <h1 className="mt-2 text-4xl font-bold tracking-normal text-white">Modlytics</h1>
        <p className="mt-3 text-base leading-6 text-slate-300">
          Burnout risk, queue pressure, workload balance, forecasts, and advisor
          actions for moderator teams.
        </p>
        <div className="mt-5 grid grid-cols-3 gap-2 text-center text-xs">
          <div className="rounded-md border border-slate-700 bg-slate-900 p-3">
            <div className="text-slate-400">Risk</div>
            <div className="mt-1 text-lg font-bold">Live</div>
          </div>
          <div className="rounded-md border border-slate-700 bg-slate-900 p-3">
            <div className="text-slate-400">Forecast</div>
            <div className="mt-1 text-lg font-bold">6h</div>
          </div>
          <div className="rounded-md border border-slate-700 bg-slate-900 p-3">
            <div className="text-slate-400">Advisor</div>
            <div className="mt-1 text-lg font-bold">AI</div>
          </div>
        </div>
        <button
          className="mt-6 flex h-11 w-full cursor-pointer items-center justify-center rounded-md bg-white px-4 text-sm font-semibold text-slate-950 transition-colors hover:bg-slate-200"
          onClick={(e) => requestExpandedMode(e.nativeEvent, 'game')}
        >
          Open Operations Console
        </button>
      </div>
      <footer className="absolute bottom-4 left-1/2 flex -translate-x-1/2 gap-3 text-[0.8em] text-slate-400">
        <button
          className="cursor-pointer transition-colors hover:text-white"
          onClick={() => navigateTo('https://developers.reddit.com/docs')}
        >
          Docs
        </button>
        <span className="text-slate-700">|</span>
        <button
          className="cursor-pointer transition-colors hover:text-white"
          onClick={() => navigateTo('https://www.reddit.com/r/Devvit')}
        >
          r/Devvit
        </button>
        <span className="text-slate-700">|</span>
        <button
          className="cursor-pointer transition-colors hover:text-white"
          onClick={() => navigateTo('https://discord.com/invite/R7yu2wh9Qz')}
        >
          Discord
        </button>
      </footer>
    </div>
  );
};

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Splash />
  </StrictMode>
);
