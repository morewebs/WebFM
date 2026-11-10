import {
  buildPageCss,
  customFontFaceCss,
  evaluateInteractionConditions,
  type InteractionConditionContext,
  normalizeConditionPath,
  PageView,
  pageTransitionCss,
} from "@webfm/render";
import type { InteractionCondition } from "@webfm/model";
import { type ReactElement, useEffect, useRef, useState } from "react";
import { activePageOf, useProjectStore } from "../../state/project-store";
import { CodeComponentMount } from "../code/code-registry";
import { useUIStore } from "../ui-store";
import "./Preview.css";

interface InspectHover {
  id: string;
  name: string;
  rect: { left: number; top: number; width: number; height: number };
}

/**
 * Full-screen published-view overlay. It renders the active page through the
 * shared renderer in publish mode at the selected breakpoint width and never
 * mutates the project.
 */
export function Preview(): ReactElement {
  const setPreviewOpen = useUIStore((state) => state.setPreviewOpen);
  const liveProject = useProjectStore((state) => state.project);
  const snapshotPreview = useProjectStore((state) => state.snapshotPreview);
  const closeSnapshotPreview = useProjectStore((state) => state.closeSnapshotPreview);
  const project = snapshotPreview ?? liveProject;
  const activePageId = useProjectStore((state) => state.activePageId);
  const activeBreakpointId = useProjectStore((state) => state.activeBreakpointId);
  const cmsItemId = useUIStore((state) => state.cmsItemId);
  const [breakpointId, setBreakpointId] = useState(activeBreakpointId);
  const [inspect, setInspect] = useState(false);
  const [inspectHover, setInspectHover] = useState<InspectHover | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  const closePreview = (): void => {
    closeSnapshotPreview();
    setPreviewOpen(false);
  };

  // Replicates the published scroll runtime inside the preview: the canvas
  // carries `.wfm-js`, and the stage is the scroll root. Reveal state is
  // deliberately not reset when the project identity changes (autosave) or the
  // breakpoint changes; IntersectionObserver recomputes on layout changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-observe only when the page changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = stageRef.current;
    const elements = Array.from(canvas.querySelectorAll<HTMLElement>("[data-wfm-scroll]"));

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver === "function") {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            entry.target.classList.add("wfm-revealed");
            observer?.unobserve(entry.target);
          }
        },
        { threshold: 0.01, root: stage, rootMargin: "0px" },
      );
      for (const element of elements) observer.observe(element);
    } else {
      for (const element of elements) element.classList.add("wfm-revealed");
    }

    return () => {
      observer?.disconnect();
    };
  }, [activePageId]);

  // Mirrors the published parallax speed hook inside the preview stage.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read the stage only when the page or breakpoint changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const elements = Array.from(
      canvas.querySelectorAll<HTMLElement>("[data-wfm-scroll-speed]"),
    );
    if (
      elements.length === 0 ||
      (typeof window.matchMedia === "function" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches)
    ) {
      return;
    }

    let frame = 0;
    const update = (): void => {
      frame = 0;
      const stageRect = stage.getBoundingClientRect();
      const center = stageRect.top + stage.clientHeight / 2;
      for (const element of elements) {
        const speed = Number(element.getAttribute("data-wfm-scroll-speed")) || 0;
        if (speed === 0) continue;
        const rect = element.getBoundingClientRect();
        const offset = (center - (rect.top + rect.height / 2)) * speed;
        element.style.setProperty("--wfm-parallax", `${offset.toFixed(2)}px`);
      }
    };
    const schedule = (): void => {
      if (frame !== 0) return;
      frame = window.requestAnimationFrame(update);
    };
    stage.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    schedule();
    return () => {
      stage.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [activePageId, breakpointId]);

  // Mirrors the published condition runtime inside the preview canvas.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-apply only when the page or breakpoint changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const visitedKey = "wfm:visited";
    const formKey = "wfm:form-submitted";
    const linkKey = "wfm:link-clicked";
    const here = normalizeConditionPath(window.location.pathname);

    const readVisited = (): string[] => {
      try {
        const raw = window.localStorage.getItem(visitedKey);
        const parsed = raw ? (JSON.parse(raw) as unknown) : [];
        return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === "string") : [];
      } catch {
        return [];
      }
    };
    const visit = (): string[] => {
      const visited = readVisited();
      if (!visited.includes(here)) visited.push(here);
      try {
        window.localStorage.setItem(visitedKey, JSON.stringify(visited));
      } catch {
        // Storage may be unavailable; the in-memory list still applies.
      }
      return visited;
    };
    visit();

    const apply = (): void => {
      const context: InteractionConditionContext = {
        search: window.location.search.replace(/^\?/, ""),
        cookie: document.cookie,
        visitedPaths: visit(),
        formSubmitted: window.sessionStorage.getItem(formKey) === "1",
        linkClicked: window.sessionStorage.getItem(linkKey) === "1",
      };
      const elements = Array.from(
        canvas.querySelectorAll<HTMLElement>("[data-wfm-conditions]"),
      );
      for (const element of elements) {
        let map: Partial<Record<string, InteractionCondition[]>>;
        try {
          map = JSON.parse(
            element.getAttribute("data-wfm-conditions") ?? "{}",
          ) as Partial<Record<string, InteractionCondition[]>>;
        } catch {
          continue;
        }
        for (const [trigger, conditions] of Object.entries(map)) {
          if (!Array.isArray(conditions)) continue;
          element.classList.toggle(
            `wfm-${trigger}-met`,
            evaluateInteractionConditions(conditions, context),
          );
        }
      }
    };

    const markForm = (): void => {
      try {
        window.sessionStorage.setItem(formKey, "1");
      } catch {
        // Storage may be unavailable; apply() still sees the session flag.
      }
      apply();
    };
    const markLink = (event: Event): void => {
      const target = event.target;
      if (!target || !(target instanceof Element)) return;
      if (!target.closest("a[href]")) return;
      try {
        window.sessionStorage.setItem(linkKey, "1");
      } catch {
        // Storage may be unavailable.
      }
      apply();
    };

    document.addEventListener("submit", markForm, true);
    document.addEventListener("click", markLink, true);
    apply();
    return () => {
      document.removeEventListener("submit", markForm, true);
      document.removeEventListener("click", markLink, true);
    };
  }, [activePageId, breakpointId]);

  // Mirrors the published Press/Drag runtime inside the preview canvas.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-bind only when the page or breakpoint changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const elements = Array.from(
      canvas.querySelectorAll<HTMLElement>("[data-wfm-press], [data-wfm-drag]"),
    );
    const cleanups: Array<() => void> = [];
    for (const element of elements) {
      let down = false;
      let startX = 0;
      let startY = 0;
      let dragging = false;
      const onDown = (event: PointerEvent): void => {
        down = true;
        startX = event.clientX;
        startY = event.clientY;
        dragging = false;
        if (element.hasAttribute("data-wfm-press")) element.classList.add("wfm-pressed");
      };
      const onMove = (event: PointerEvent): void => {
        if (!down || !element.hasAttribute("data-wfm-drag")) return;
        const dx = event.clientX - startX;
        const dy = event.clientY - startY;
        if (!dragging && dx * dx + dy * dy >= 16) {
          dragging = true;
          element.classList.add("wfm-dragging");
        }
      };
      const onUp = (): void => {
        down = false;
        dragging = false;
        element.classList.remove("wfm-pressed", "wfm-dragging");
      };
      element.addEventListener("pointerdown", onDown);
      element.addEventListener("pointermove", onMove);
      element.addEventListener("pointerup", onUp);
      element.addEventListener("pointercancel", onUp);
      element.addEventListener("pointerleave", onUp);
      cleanups.push(() => {
        element.removeEventListener("pointerdown", onDown);
        element.removeEventListener("pointermove", onMove);
        element.removeEventListener("pointerup", onUp);
        element.removeEventListener("pointercancel", onUp);
        element.removeEventListener("pointerleave", onUp);
        element.classList.remove("wfm-pressed", "wfm-dragging");
      });
    }
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [activePageId, breakpointId]);

  // Mirrors the published Set variant runtime inside the preview canvas.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-bind only when the page or breakpoint changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = stageRef.current;

    const parseSpec = (
      element: Element,
    ): { target?: string | null; variant?: string | null; trigger?: string; duration?: number } | null => {
      const raw = element.getAttribute("data-wfm-set-variant");
      if (!raw) return null;
      try {
        return JSON.parse(raw) as {
          target?: string | null;
          variant?: string | null;
          trigger?: string;
          duration?: number;
        };
      } catch {
        return null;
      }
    };
    const allowed = (element: Element, trigger: string): boolean => {
      const raw = element.getAttribute("data-wfm-conditions");
      if (!raw) return true;
      let map: Record<string, unknown>;
      try {
        map = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return true;
      }
      if (!map || !map[trigger]) return true;
      return element.classList.contains(`wfm-${trigger}-met`);
    };
    const findTarget = (id: string | null | undefined): HTMLElement | null =>
      id ? canvas.querySelector<HTMLElement>(`[data-wfm-variant-target="${id}"]`) : null;
    const activeVariant = (target: HTMLElement): string | null =>
      target
        .querySelector('[data-wfm-variant-active="true"]')
        ?.getAttribute("data-wfm-variant") ?? null;
    const activate = (
      target: HTMLElement | null,
      variantId: string | null | undefined,
      duration: number,
    ): void => {
      if (!target || !variantId) return;
      target.style.setProperty("--wfm-variant-duration", `${duration || 300}ms`);
      for (const variant of Array.from(
        target.querySelectorAll<HTMLElement>("[data-wfm-variant]"),
      )) {
        variant.setAttribute(
          "data-wfm-variant-active",
          variant.getAttribute("data-wfm-variant") === variantId ? "true" : "false",
        );
      }
    };

    const cleanups: Array<() => void> = [];
    const sources = Array.from(
      canvas.querySelectorAll<HTMLElement>("[data-wfm-set-variant]"),
    );
    for (const element of sources) {
      const spec = parseSpec(element);
      if (!spec?.target || !spec.variant) continue;
      const target = findTarget(spec.target);
      if (!target) continue;
      const duration = Number(spec.duration) || 300;
      if (spec.trigger === "appear") {
        if (allowed(element, "appear")) activate(target, spec.variant, duration);
        continue;
      }
      if (spec.trigger === "hover") {
        let previous: string | null = null;
        const enter = (): void => {
          if (!allowed(element, "hover")) return;
          previous = activeVariant(target);
          activate(target, spec.variant, duration);
        };
        const leave = (): void => {
          if (!allowed(element, "hover")) return;
          if (previous) activate(target, previous, duration);
        };
        element.addEventListener("pointerenter", enter);
        element.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          element.removeEventListener("pointerenter", enter);
          element.removeEventListener("pointerleave", leave);
        });
        continue;
      }
      if (spec.trigger === "press") {
        let previous: string | null = null;
        const down = (): void => {
          if (!allowed(element, "press")) return;
          previous = activeVariant(target);
          activate(target, spec.variant, duration);
        };
        const up = (): void => {
          if (!allowed(element, "press")) return;
          if (previous) activate(target, previous, duration);
        };
        element.addEventListener("pointerdown", down);
        element.addEventListener("pointerup", up);
        element.addEventListener("pointerleave", up);
        cleanups.push(() => {
          element.removeEventListener("pointerdown", down);
          element.removeEventListener("pointerup", up);
          element.removeEventListener("pointerleave", up);
        });
        continue;
      }
      if (spec.trigger === "scroll") {
        if (typeof IntersectionObserver !== "function") {
          if (allowed(element, "scroll")) activate(target, spec.variant, duration);
          continue;
        }
        let previous: string | null = null;
        const observer = new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              if (entry.isIntersecting) {
                if (!allowed(element, "scroll")) continue;
                if (previous === null) previous = activeVariant(target);
                activate(target, spec.variant, duration);
              } else if (previous) {
                activate(target, previous, duration);
              }
            }
          },
          { threshold: 0.01, root: stageRef.current },
        );
        observer.observe(element);
        cleanups.push(() => observer.disconnect());
        continue;
      }
      const click = (event: Event): void => {
        if (!allowed(element, "tap")) return;
        event.preventDefault();
        activate(target, spec.variant, duration);
      };
      element.addEventListener("click", click);
      cleanups.push(() => element.removeEventListener("click", click));
    }
    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [activePageId, breakpointId]);

  // Mirrors the published overlay runtime inside the preview canvas.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-bind only when the page or breakpoint changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const stage = stageRef.current;

    const parseSpec = (
      element: Element,
      attribute: string,
    ): { target?: string | null; trigger?: string } | null => {
      const raw = element.getAttribute(attribute);
      if (!raw) return null;
      try {
        return JSON.parse(raw) as { target?: string | null; trigger?: string };
      } catch {
        return null;
      }
    };
    const allowed = (element: Element, trigger: string): boolean => {
      const raw = element.getAttribute("data-wfm-conditions");
      if (!raw) return true;
      let map: Record<string, unknown>;
      try {
        map = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return true;
      }
      if (!map || !map[trigger]) return true;
      return element.classList.contains(`wfm-${trigger}-met`);
    };
    const findOverlay = (id: string | null | undefined): HTMLElement | null =>
      id ? canvas.querySelector<HTMLElement>(`[data-wfm-overlay="${id}"]`) : null;
    const anyOpen = (): HTMLElement | null =>
      canvas.querySelector<HTMLElement>(".wfm-overlay-open");
    let lastFocused: Element | null = null;
    let scrollLock: { top: number; left: number; overflow: string } | null = null;
    const lockScroll = (): void => {
      if (scrollLock) return;
      scrollLock = {
        top: stage?.scrollTop ?? 0,
        left: stage?.scrollLeft ?? 0,
        overflow: stage?.style.overflow ?? "",
      };
      if (stage) stage.style.overflow = "hidden";
      document.documentElement.classList.add("wfm-overlay-locked");
    };
    const unlockScroll = (): void => {
      if (!scrollLock) return;
      const saved = scrollLock;
      scrollLock = null;
      if (stage) {
        stage.style.overflow = saved.overflow;
        stage.scrollTop = saved.top;
        stage.scrollLeft = saved.left;
      }
      document.documentElement.classList.remove("wfm-overlay-locked");
    };
    const timers: number[] = [];
    const focusables = (overlay: HTMLElement): HTMLElement[] =>
      Array.from(
        overlay.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        ),
      );
    const openOverlay = (overlay: HTMLElement | null): void => {
      if (!overlay) return;
      lastFocused = document.activeElement;
      overlay.classList.remove("wfm-overlay-closing");
      overlay.classList.add("wfm-overlay-open");
      overlay.setAttribute("aria-hidden", "false");
      lockScroll();
      const first = focusables(overlay)[0] ?? overlay;
      first.focus();
    };
    const finishClose = (overlay: HTMLElement): void => {
      overlay.classList.remove("wfm-overlay-open", "wfm-overlay-closing");
      overlay.setAttribute("aria-hidden", "true");
      if (!anyOpen()) unlockScroll();
      if (lastFocused instanceof HTMLElement) lastFocused.focus();
      lastFocused = null;
    };
    const closeOverlay = (overlay: HTMLElement | null): void => {
      if (!overlay || overlay.classList.contains("wfm-overlay-closing")) return;
      overlay.classList.add("wfm-overlay-closing");
      let ms = 0;
      const content = overlay.querySelector(".wfm-overlay__content");
      if (content instanceof HTMLElement) {
        const style = window.getComputedStyle(content);
        if (style.animationName && style.animationName !== "none") {
          ms = (Number.parseFloat(style.animationDuration) || 0) * 1000;
        }
      }
      if (ms > 0) {
        timers.push(window.setTimeout(() => finishClose(overlay), ms));
      } else {
        finishClose(overlay);
      }
    };
    const nearestOverlay = (element: Element | null): HTMLElement | null => {
      let current: Element | null = element;
      while (current) {
        if (current instanceof HTMLElement && current.hasAttribute("data-wfm-overlay")) {
          return current;
        }
        current = current.parentElement;
      }
      return null;
    };

    const cleanups: Array<() => void> = [];
    const shows = Array.from(
      canvas.querySelectorAll<HTMLElement>("[data-wfm-show-overlay]"),
    );
    for (const element of shows) {
      const spec = parseSpec(element, "data-wfm-show-overlay");
      if (!spec?.target) continue;
      const overlay = findOverlay(spec.target);
      if (!overlay) continue;
      if (spec.trigger === "appear") {
        if (allowed(element, "appear")) openOverlay(overlay);
        continue;
      }
      if (spec.trigger === "hover") {
        const enter = (): void => {
          if (allowed(element, "hover")) openOverlay(overlay);
        };
        const leave = (): void => {
          if (allowed(element, "hover")) closeOverlay(overlay);
        };
        element.addEventListener("pointerenter", enter);
        element.addEventListener("pointerleave", leave);
        cleanups.push(() => {
          element.removeEventListener("pointerenter", enter);
          element.removeEventListener("pointerleave", leave);
        });
        continue;
      }
      if (spec.trigger === "press") {
        const down = (): void => {
          if (allowed(element, "press")) openOverlay(overlay);
        };
        const up = (): void => {
          if (allowed(element, "press")) closeOverlay(overlay);
        };
        element.addEventListener("pointerdown", down);
        element.addEventListener("pointerup", up);
        element.addEventListener("pointerleave", up);
        cleanups.push(() => {
          element.removeEventListener("pointerdown", down);
          element.removeEventListener("pointerup", up);
          element.removeEventListener("pointerleave", up);
        });
        continue;
      }
      const click = (event: Event): void => {
        if (!allowed(element, "tap")) return;
        event.preventDefault();
        openOverlay(overlay);
      };
      element.addEventListener("click", click);
      cleanups.push(() => element.removeEventListener("click", click));
    }

    const onClick = (event: Event): void => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const closer = target.closest("[data-wfm-close-overlay]");
      if (closer) {
        const spec = parseSpec(closer, "data-wfm-close-overlay");
        if (spec && allowed(closer, spec.trigger || "tap")) {
          closeOverlay(spec.target ? findOverlay(spec.target) : nearestOverlay(closer));
        }
        return;
      }
      const backdrop = target.closest("[data-wfm-overlay-dismiss]");
      if (backdrop) closeOverlay(nearestOverlay(backdrop));
    };
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      const overlay = anyOpen();
      if (!overlay) return;
      if (overlay.getAttribute("data-wfm-overlay-escape") === "false") return;
      event.stopImmediatePropagation();
      event.preventDefault();
      closeOverlay(overlay);
    };
    const onTab = (event: KeyboardEvent): void => {
      if (event.key !== "Tab") return;
      const overlay = anyOpen();
      if (!overlay) return;
      const items = focusables(overlay);
      if (items.length === 0) {
        event.preventDefault();
        return;
      }
      const first = items[0]!;
      const last = items[items.length - 1]!;
      const active = document.activeElement;
      if (!overlay.contains(active) || active === overlay) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
        return;
      }
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    canvas.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKey, true);
    document.addEventListener("keydown", onTab, true);
    return () => {
      canvas.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKey, true);
      document.removeEventListener("keydown", onTab, true);
      for (const cleanup of cleanups) cleanup();
      for (const timer of timers) window.clearTimeout(timer);
      for (const overlay of Array.from(
        canvas.querySelectorAll<HTMLElement>(".wfm-overlay-open"),
      )) {
        overlay.classList.remove("wfm-overlay-open", "wfm-overlay-closing");
      }
      unlockScroll();
    };
  }, [activePageId, breakpointId]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      closePreview();
    };
    document.addEventListener("keydown", handleKey, true);
    return () => document.removeEventListener("keydown", handleKey, true);
  }, [setPreviewOpen, closeSnapshotPreview]);

  const handleInspectMove = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (!inspect) return;
    const canvas = canvasRef.current;
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>(
      "[data-node-id]",
    );
    if (!canvas || !target) {
      setInspectHover(null);
      return;
    }
    const rect = target.getBoundingClientRect();
    const canvasRect = canvas.getBoundingClientRect();
    setInspectHover({
      id: target.dataset.nodeId ?? "",
      name: target.dataset.nodeName || target.dataset.nodeId || "Layer",
      rect: {
        left: rect.left - canvasRect.left,
        top: rect.top - canvasRect.top,
        width: rect.width,
        height: rect.height,
      },
    });
  };

  const handleInspectClick = (): void => {
    if (!inspect || !inspectHover) return;
    // A snapshot preview must not change the live document's selection.
    if (!snapshotPreview) useProjectStore.getState().select(inspectHover.id);
    closePreview();
  };

  useEffect(() => {
    setInspectHover(null);
  }, [inspect, activePageId, breakpointId]);

  const page = activePageOf(project, activePageId);
  const breakpoint =
    project?.breakpoints.find((entry) => entry.id === breakpointId) ??
    project?.breakpoints[0] ??
    null;
  // Publish CSS uses viewport media queries; preview runs inside a container so
  // the selected breakpoint is judged against the page width, not the window.
  const css =
    project && page && breakpoint
      ? buildPageCss(project, page, {
          breakpointId: breakpoint.id,
          mode: "publish",
        }).replace(/@media \((max|min)-width:/g, "@container ($1-width:")
      : "";
  const fontFaceCss = project
    ? customFontFaceCss(
        project,
        (assetId) => project.assets.find((asset) => asset.id === assetId)?.url ?? null,
      )
    : "";
  const transitionCss = page ? pageTransitionCss(page) : "";

  return (
    <div className="wfm-preview" role="dialog" aria-modal="true" aria-label="Preview">
      <header className="wfm-preview__bar">
        <span className="wfm-preview__name">{project?.name ?? "Preview"}</span>
        {snapshotPreview ? (
          <span className="wfm-preview__snapshot">v{snapshotPreview.version} · read-only</span>
        ) : null}
        <span className="wfm-preview__spacer" />
        <button
          type="button"
          className={`wfm-preview__inspect${inspect ? " is-active" : ""}`}
          aria-pressed={inspect}
          onClick={() => setInspect((value) => !value)}
        >
          Inspect
        </button>
        {project && project.breakpoints.length > 0 ? (
          <select
            className="wfm-select wfm-preview__breakpoint"
            value={breakpoint?.id ?? ""}
            onChange={(event) => setBreakpointId(event.target.value)}
            aria-label="Preview breakpoint"
          >
            {project.breakpoints.map((entry) => (
              <option key={entry.id} value={entry.id}>
                {`${entry.name} · ${entry.width}`}
              </option>
            ))}
          </select>
        ) : null}
        <button
          type="button"
          className="wfm-dialog__button wfm-preview__close"
          onClick={closePreview}
        >
          Close
        </button>
      </header>

      {fontFaceCss || css || transitionCss ? (
        <style>{`${fontFaceCss || ""}\n${css}\n${transitionCss}`}</style>
      ) : null}

      {project && page && breakpoint ? (
        <div className="wfm-preview__stage" ref={stageRef}>
          <div
            className="wfm-preview__canvas wfm-js"
            ref={canvasRef}
            style={{ width: breakpoint.width }}
            onPointerMove={handleInspectMove}
            onPointerLeave={() => setInspectHover(null)}
            onClick={handleInspectClick}
          >
            <PageView
              project={project}
              page={page}
              options={{
                breakpointId: breakpoint.id,
                mode: "publish",
                inspect,
                cmsItemId,
                renderCodeComponent: (node, renderProject, renderBreakpointId) => (
                  <CodeComponentMount
                    node={node}
                    project={renderProject}
                    breakpointId={renderBreakpointId}
                  />
                ),
              }}
            />
            {inspectHover ? (
              <div
                className="wfm-preview__inspect-box"
                style={{
                  left: inspectHover.rect.left,
                  top: inspectHover.rect.top,
                  width: inspectHover.rect.width,
                  height: inspectHover.rect.height,
                }}
              >
                <span className="wfm-preview__inspect-label">{inspectHover.name}</span>
              </div>
            ) : null}
          </div>
        </div>
      ) : (
        <div className="wfm-preview__empty">No page to preview.</div>
      )}
    </div>
  );
}
