"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import DeckGL from "@deck.gl/react";
import {
  OrthographicView,
  type OrthographicViewState,
  type Layer,
} from "@deck.gl/core";
import { BitmapLayer, IconLayer } from "@deck.gl/layers";
import { HeatmapLayer } from "@deck.gl/aggregation-layers";
import { TripsLayer } from "@deck.gl/geo-layers";

import type {
  MapConfig,
  EventCategory,
  HeatmapMode,
  EventType,
} from "@/lib/types";
import {
  HUMAN_PATH,
  BOT_PATH,
  EVENT_COLOR,
  EVENT_ICON,
  darken,
  type RGB,
} from "@/lib/colors";

const ICON_MAPPING = {
  chest: { x: 0, y: 0, width: 256, height: 256, mask: true },
  skull: { x: 256, y: 0, width: 256, height: 256, mask: true },
  cross: { x: 512, y: 0, width: 256, height: 256, mask: true },
} as const;

export interface ScenefPlayer {
  id: string;
  bot: boolean;
  matchId: string;
  path: [number, number][]; // pixel coords
  timestamps: number[]; // normalised 0..1
}

export interface SceneEvent {
  type: string;
  category: EventCategory;
  t: number;
  bot: boolean;
  position: [number, number]; // pixel coords
  matchId: string;
}

interface Props {
  config: MapConfig;
  players: ScenefPlayer[];
  events: SceneEvent[];
  heatmapPoints: [number, number][];
  heatmapMode: HeatmapMode;
  showPaths: boolean;
  showEvents: boolean;
  enabledCategories: Set<EventCategory>;
  time: number;
  resetSignal: number;
}

const view = new OrthographicView({ id: "ortho", flipY: true });

function fitViewState(
  w: number,
  h: number,
  cfg: MapConfig,
): OrthographicViewState {
  const pad = 40;
  const zoom = Math.log2(
    Math.min((w - pad) / cfg.imgW, (h - pad) / cfg.imgH) || 0.25,
  );
  return { target: [cfg.imgW / 2, cfg.imgH / 2, 0], zoom };
}

export default function MapView({
  config,
  players,
  events,
  heatmapPoints,
  heatmapMode,
  showPaths,
  showEvents,
  enabledCategories,
  time,
  resetSignal,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [viewState, setViewState] = useState<OrthographicViewState>({
    target: [config.imgW / 2, config.imgH / 2, 0],
    zoom: -2,
  });

  // Fit the map to the container on mount, resize, map change, or reset click.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const apply = () =>
      setViewState(fitViewState(el.clientWidth, el.clientHeight, config));
    apply();
    const ro = new ResizeObserver(apply);
    ro.observe(el);
    return () => ro.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config.image, resetSignal]);

  const visibleEvents = useMemo(
    () =>
      events.filter(
        (e) => enabledCategories.has(e.category) && e.t <= time + 1e-6,
      ),
    [events, enabledCategories, time],
  );

  const layers = useMemo(() => {
    const ls: Layer[] = [
      new BitmapLayer({
        id: "minimap",
        image: config.image,
        bounds: [0, config.imgH, config.imgW, 0],
        opacity: heatmapMode === "off" ? 1 : 0.55,
      }),
    ];

    if (heatmapMode !== "off" && heatmapPoints.length) {
      ls.push(
        new HeatmapLayer<[number, number]>({
          id: `heat-${heatmapMode}`,
          data: heatmapPoints,
          getPosition: (d) => d as unknown as [number, number],
          getWeight: 1,
          radiusPixels: heatmapMode === "traffic" ? 28 : 45,
          intensity: 1,
          threshold: 0.04,
          aggregation: "SUM",
        }),
      );
    }

    if (showPaths && players.length) {
      ls.push(
        new TripsLayer<ScenefPlayer>({
          id: "paths",
          data: players,
          getPath: (p) => p.path as unknown as number[],
          getTimestamps: (p) => p.timestamps,
          getColor: (p) => (p.bot ? BOT_PATH : HUMAN_PATH),
          opacity: 0.85,
          widthMinPixels: 1.5,
          widthMaxPixels: 4,
          jointRounded: true,
          capRounded: true,
          fadeTrail: false,
          trailLength: 1.2,
          currentTime: time,
        }),
      );
    }

    if (showEvents && visibleEvents.length) {
      const sized = (e: SceneEvent) =>
        e.category === "loot" ? 16 : e.category === "storm" ? 22 : 20;
      const common = {
        data: visibleEvents,
        iconMapping: ICON_MAPPING,
        getIcon: (e: SceneEvent) => EVENT_ICON[e.type as EventType],
        getPosition: (e: SceneEvent) => e.position,
        getSize: sized,
        sizeUnits: "pixels" as const,
        sizeMinPixels: 12,
        sizeMaxPixels: 34,
      };
      // Solid colour fill, then a darker outline/detail pass on top.
      ls.push(
        new IconLayer<SceneEvent>({
          ...common,
          id: "events-fill",
          iconAtlas: "/icons/markers_fill.png",
          getColor: (e) => EVENT_COLOR[e.type as EventType] as RGB,
        }),
      );
      ls.push(
        new IconLayer<SceneEvent>({
          ...common,
          id: "events",
          iconAtlas: "/icons/markers_line.png",
          getColor: (e) => darken(EVENT_COLOR[e.type as EventType]) as RGB,
          pickable: true,
        }),
      );
    }

    return ls;
  }, [
    config,
    heatmapMode,
    heatmapPoints,
    showPaths,
    players,
    showEvents,
    visibleEvents,
    time,
  ]);

  return (
    <div ref={containerRef} className="relative h-full w-full bg-[#0a0e16]">
      <DeckGL
        views={view}
        viewState={viewState}
        controller={{ doubleClickZoom: false }}
        onViewStateChange={(e) =>
          setViewState(e.viewState as OrthographicViewState)
        }
        layers={layers}
        getCursor={() => "default"}
        getTooltip={({ object }) => {
          if (!object) return null;
          const e = object as SceneEvent;
          if (!e.category) return null;
          return {
            html: `<div style="font-size:12px"><b>${e.type}</b><br/>${
              e.bot ? "Bot" : "Human"
            } · t=${(e.t * 100).toFixed(0)}%</div>`,
            style: {
              background: "rgba(15,23,42,0.95)",
              color: "#e2e8f0",
              padding: "6px 8px",
              borderRadius: "6px",
            },
          };
        }}
      />
    </div>
  );
}
