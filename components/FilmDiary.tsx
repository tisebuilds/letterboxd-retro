"use client";

import { useCallback, useEffect, useState } from "react";
import type { Film } from "@/types/film";
import { FilmCardView } from "@/components/FilmCardView";
import { HomePolaroidGrid } from "@/components/HomePolaroidGrid";
import { ViewSwitcher, type DiaryView } from "@/components/ViewSwitcher";

function viewFromHash(): DiaryView {
  if (typeof window === "undefined") return "gallery";
  return window.location.hash === "#card" ? "card" : "gallery";
}

export function FilmDiary({ films }: { films: Film[] }) {
  const [view, setView] = useState<DiaryView>("gallery");

  useEffect(() => {
    setView(viewFromHash());
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const changeView = useCallback((next: DiaryView) => {
    setView(next);
    const url =
      next === "card"
        ? `${window.location.pathname}${window.location.search}#card`
        : `${window.location.pathname}${window.location.search}`;
    window.history.replaceState(null, "", url);
  }, []);

  return (
    <>
      <ViewSwitcher view={view} onChange={changeView} />
      <div hidden={view !== "gallery"} aria-hidden={view !== "gallery"}>
        <HomePolaroidGrid films={films} keyboardEnabled={view === "gallery"} />
      </div>
      {view === "card" ? <FilmCardView films={films} /> : null}
    </>
  );
}
