"use client";

import { useCallback, useEffect, useState } from "react";
import type { Film } from "@/types/film";
import { FilmCardView } from "@/components/FilmCardView";
import { FilmTicketView } from "@/components/FilmTicketView";
import { HomePolaroidGrid } from "@/components/HomePolaroidGrid";
import { ViewSwitcher, type DiaryView } from "@/components/ViewSwitcher";

function viewFromHash(): DiaryView {
  if (typeof window === "undefined") return "gallery";
  if (window.location.hash === "#card") return "card";
  if (window.location.hash === "#ticket") return "ticket";
  return "gallery";
}

export function FilmDiary({ films }: { films: Film[] }) {
  const [view, setView] = useState<DiaryView>("gallery");
  const [cardIndex, setCardIndex] = useState(0);

  useEffect(() => {
    setView(viewFromHash());
    const onHash = () => setView(viewFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const changeView = useCallback((next: DiaryView) => {
    setView(next);
    if (next === "card") setCardIndex(0);
    const hash = next === "card" ? "#card" : next === "ticket" ? "#ticket" : "";
    const url = `${window.location.pathname}${window.location.search}${hash}`;
    window.history.replaceState(null, "", url);
  }, []);

  const openFilmInCard = useCallback((index: number) => {
    setCardIndex(index);
    setView("card");
    const url = `${window.location.pathname}${window.location.search}#card`;
    window.history.replaceState(null, "", url);
  }, []);

  return (
    <>
      <ViewSwitcher view={view} onChange={changeView} />
      {view === "ticket" ? (
        <FilmTicketView films={films} onOpenFilm={openFilmInCard} />
      ) : null}
      <div hidden={view !== "gallery"} aria-hidden={view !== "gallery"}>
        <HomePolaroidGrid films={films} keyboardEnabled={view === "gallery"} />
      </div>
      {view === "card" ? (
        <FilmCardView films={films} initialIndex={cardIndex} />
      ) : null}
    </>
  );
}
