"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Film } from "@/types/film";
import { FilmCardView, type FilmCardHandle } from "@/components/FilmCardView";
import { FilmTicketView } from "@/components/FilmTicketView";
import {
  HomePolaroidGrid,
  type PolaroidGridHandle,
} from "@/components/HomePolaroidGrid";
import { SharedZoomFlyer } from "@/components/SharedZoomFlyer";
import { ViewSwitcher, type DiaryView } from "@/components/ViewSwitcher";
import { SHOW_TICKET_VIEW } from "@/lib/viewFlags";
import {
  prefersReducedMotion,
  waitFrames,
  type ZoomRect,
} from "@/lib/sharedZoom";

type GridPhase = "live" | "fading" | "parked" | "returning" | "crossfade-out";
type CardPhase = "idle" | "entering" | "leaving" | "crossfade";
type TicketPhase = "live" | "fading" | "parked";

type Flight = {
  image: string | null;
  title: string;
  from: ZoomRect;
  to: ZoomRect;
  duration: number;
  pickup: boolean;
  settle: boolean;
  startFlipped: boolean;
  done: "card" | "gallery";
};

function ticketRequested() {
  if (typeof window === "undefined") return false;
  const params = new URLSearchParams(window.location.search);
  const viewParam = params.get("view")?.toLowerCase();
  return (
    window.location.hash === "#ticket" ||
    viewParam === "ticket" ||
    params.has("ticket")
  );
}

function viewFromLocation(): DiaryView {
  if (typeof window === "undefined") return "gallery";
  if (ticketRequested()) return SHOW_TICKET_VIEW ? "ticket" : "gallery";
  if (window.location.hash === "#card") return "card";
  const viewParam = new URLSearchParams(window.location.search).get("view")?.toLowerCase();
  if (viewParam === "card") return "card";
  return "gallery";
}

function writeHash(view: DiaryView) {
  const hash = view === "card" ? "#card" : view === "ticket" ? "#ticket" : "";
  const params = new URLSearchParams(window.location.search);
  if (!SHOW_TICKET_VIEW && (params.get("view")?.toLowerCase() === "ticket" || params.has("ticket"))) {
    params.delete("view");
    params.delete("ticket");
  }
  const search = params.toString();
  const url = `${window.location.pathname}${search ? `?${search}` : ""}${hash}`;
  window.history.replaceState(null, "", url);
}

export function FilmDiary({ films }: { films: Film[] }) {
  const [view, setView] = useState<DiaryView>("gallery");
  const [cardIndex, setCardIndex] = useState(0);
  const [cardMounted, setCardMounted] = useState(false);
  const [ticketMounted, setTicketMounted] = useState(false);
  const [gridPhase, setGridPhase] = useState<GridPhase>("live");
  const [cardPhase, setCardPhase] = useState<CardPhase>("idle");
  const [ticketPhase, setTicketPhase] = useState<TicketPhase>("parked");
  const [hiddenFilmIndex, setHiddenFilmIndex] = useState<number | null>(null);
  const [flight, setFlight] = useState<Flight | null>(null);
  const [busy, setBusy] = useState(false);

  const gridRef = useRef<PolaroidGridHandle>(null);
  const cardRef = useRef<FilmCardHandle>(null);
  const busyRef = useRef(false);
  const viewRef = useRef(view);
  const cardIndexRef = useRef(cardIndex);
  const flightWait = useRef<(() => void) | null>(null);
  viewRef.current = view;
  cardIndexRef.current = cardIndex;

  const lock = useCallback(() => {
    busyRef.current = true;
    setBusy(true);
  }, []);

  const unlock = useCallback(() => {
    busyRef.current = false;
    setBusy(false);
  }, []);

  const waitForFlight = useCallback(() => {
    return new Promise<void>((resolve) => {
      flightWait.current = resolve;
    });
  }, []);

  const finishFlight = useCallback(() => {
    const resolve = flightWait.current;
    flightWait.current = null;
    resolve?.();
  }, []);

  useEffect(() => {
    const initial = viewFromLocation();
    setView(initial);
    setCardMounted(initial === "card");
    setTicketMounted(initial === "ticket");
    setGridPhase(initial === "gallery" ? "live" : "parked");
    setTicketPhase(initial === "ticket" ? "live" : "parked");
    if (!SHOW_TICKET_VIEW && ticketRequested()) writeHash("gallery");
    const onHash = () => {
      if (busyRef.current) return;
      const next = viewFromLocation();
      if (!SHOW_TICKET_VIEW && ticketRequested()) writeHash("gallery");
      setView(next);
      setCardMounted(next === "card");
      setTicketMounted(next === "ticket");
      setGridPhase(next === "gallery" ? "live" : "parked");
      setTicketPhase(next === "ticket" ? "live" : "parked");
      setCardPhase("idle");
      setHiddenFilmIndex(null);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const settleCard = useCallback(() => {
    setView("card");
    setCardMounted(true);
    setTicketMounted(false);
    setTicketPhase("parked");
    setGridPhase("parked");
    setCardPhase("idle");
    setHiddenFilmIndex(null);
    writeHash("card");
  }, []);

  const settleGallery = useCallback(() => {
    setView("gallery");
    setCardMounted(false);
    setTicketMounted(false);
    setTicketPhase("parked");
    setGridPhase("live");
    setCardPhase("idle");
    setHiddenFilmIndex(null);
    writeHash("gallery");
  }, []);

  const openCard = useCallback(
    async (index: number, sourceRect: ZoomRect | null) => {
      if (busyRef.current || !films[index]) return;
      lock();
      setCardIndex(index);
      cardIndexRef.current = index;

      const film = films[index]!;
      const reduced = prefersReducedMotion();
      let from = sourceRect;

      setGridPhase("live");
      await waitFrames(1);
      await gridRef.current?.revealFilm(index, false);
      await waitFrames(1);
      from = gridRef.current?.getFilmRect(index) ?? from;

      setCardMounted(true);
      setView("card");
      writeHash("card");

      if (reduced || !from) {
        setCardPhase("crossfade");
        setGridPhase("crossfade-out");
        await new Promise((resolve) => window.setTimeout(resolve, 200));
        settleCard();
        unlock();
        return;
      }

      setHiddenFilmIndex(index);
      setGridPhase("fading");
      setCardPhase("entering");
      await waitFrames(2);

      const to = cardRef.current?.getPosterRect() ?? null;
      if (!to) {
        settleCard();
        unlock();
        return;
      }

      setFlight({
        image: film.image,
        title: film.filmTitle,
        from,
        to,
        duration: 350,
        pickup: true,
        settle: false,
        startFlipped: false,
        done: "card",
      });
      await waitForFlight();
      settleCard();
      await waitFrames(2);
      setFlight(null);
      unlock();
    },
    [films, lock, settleCard, unlock, waitForFlight]
  );

  const closeCardToGrid = useCallback(async () => {
    if (busyRef.current) return;
    lock();

    cardRef.current?.settleMotion();
    await waitFrames(1);
    const index = cardRef.current?.getIndex() ?? cardIndexRef.current;
    const flipped = cardRef.current?.isFlipped() ?? false;
    const from = cardRef.current?.getPosterRect() ?? null;
    setCardIndex(index);
    cardIndexRef.current = index;

    const reduced = prefersReducedMotion();
    setGridPhase("parked");
    await waitFrames(1);
    await gridRef.current?.revealFilm(index, true);
    await waitFrames(1);
    const to = gridRef.current?.getFilmRect(index) ?? null;

    if (reduced || !from || !to) {
      setCardPhase("crossfade");
      setGridPhase("live");
      await new Promise((resolve) => window.setTimeout(resolve, 200));
      settleGallery();
      unlock();
      return;
    }

    setHiddenFilmIndex(index);
    setGridPhase("returning");
    setCardPhase("leaving");
    setFlight({
      image: films[index]?.image ?? null,
      title: films[index]?.filmTitle ?? "",
      from,
      to,
      duration: 250,
      pickup: false,
      settle: true,
      startFlipped: flipped,
      done: "gallery",
    });
    await waitForFlight();
    setHiddenFilmIndex(null);
    setGridPhase("live");
    await waitFrames(2);
    settleGallery();
    setFlight(null);
    unlock();
  }, [films, lock, settleGallery, unlock, waitForFlight]);

  const changeView = useCallback(
    (requested: DiaryView) => {
      const next = !SHOW_TICKET_VIEW && requested === "ticket" ? "gallery" : requested;
      if (busyRef.current || next === viewRef.current) return;
      const current = viewRef.current;

      if (next === "card" && current === "gallery") {
        void openCard(cardIndexRef.current, null);
        return;
      }
      if (next === "gallery" && current === "card") {
        void closeCardToGrid();
        return;
      }

      setView(next);
      writeHash(next);
      setCardPhase("idle");
      setHiddenFilmIndex(null);
      setFlight(null);
      if (next === "gallery") {
        setCardMounted(false);
        setTicketMounted(false);
        setGridPhase("live");
        setTicketPhase("parked");
      } else if (next === "ticket") {
        setCardMounted(false);
        setTicketMounted(true);
        setGridPhase("parked");
        setTicketPhase("live");
      } else {
        setCardMounted(true);
        setTicketMounted(false);
        setGridPhase("parked");
        setTicketPhase("parked");
      }
    },
    [closeCardToGrid, openCard]
  );

  const openGridFilm = useCallback(
    (index: number) => {
      void openCard(index, gridRef.current?.getFilmRect(index) ?? null);
    },
    [openCard]
  );

  const gridInteractive = view === "gallery" && !busy && gridPhase === "live";

  return (
    <>
      <ViewSwitcher view={view} onChange={changeView} />
      <div
        className={`diary-grid-layer is-${gridPhase}`}
        aria-hidden={gridPhase !== "live"}
      >
        <HomePolaroidGrid
          ref={gridRef}
          films={films}
          keyboardEnabled={gridInteractive}
          hiddenFilmIndex={hiddenFilmIndex}
          onOpenFilm={gridInteractive ? openGridFilm : undefined}
        />
      </div>
      {ticketMounted ? (
        <div className={`diary-ticket-layer is-${ticketPhase}`}>
          <FilmTicketView
            films={films}
            interactive={ticketPhase === "live" && !busy}
          />
        </div>
      ) : null}
      {cardMounted ? (
        <FilmCardView
          ref={cardRef}
          films={films}
          initialIndex={cardIndex}
          phase={cardPhase}
          interactive={cardPhase === "idle" && view === "card" && !busy}
          onIndexChange={setCardIndex}
        />
      ) : null}
      {flight ? (
        <SharedZoomFlyer
          image={flight.image}
          title={flight.title}
          from={flight.from}
          to={flight.to}
          duration={flight.duration}
          pickup={flight.pickup}
          settle={flight.settle}
          startFlipped={flight.startFlipped}
          onDone={finishFlight}
        />
      ) : null}
    </>
  );
}
