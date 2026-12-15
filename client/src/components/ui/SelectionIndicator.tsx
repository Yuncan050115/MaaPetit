import { useEffect, useRef, type RefObject } from 'react';
import clsx from 'clsx';
import { useAppStore } from '@/stores/appStore';
import {
  playSelectionIndicator,
  type SelectionIndicatorPose,
} from '@/utils/interfaceMotion';

interface SelectionIndicatorProps {
  containerRef: RefObject<HTMLElement | null>;
  activeKey: string;
  variant: 'nav' | 'segmented';
  /** 兄弟项布局变化可能移动当前项但不会改变其尺寸，用它触发重新测量。 */
  layoutKey?: string;
}

export function SelectionIndicator({
  containerRef,
  activeKey,
  variant,
  layoutKey,
}: SelectionIndicatorProps) {
  const indicatorRef = useRef<HTMLDivElement>(null);
  const previousPoseRef = useRef<SelectionIndicatorPose | null>(null);
  const previousKeyRef = useRef(activeKey);
  const interfaceMotionEnabled = useAppStore((state) => state.interfaceMotionEnabled);

  useEffect(() => {
    const container = containerRef.current;
    const indicator = indicatorRef.current;
    if (!container || !indicator) return;

    let currentAnimation: Animation | null = null;
    let disposed = false;

    // 寻找 container 内部（含自身）实际承担滚动的容器，监听其 scroll 事件。
    // 如果 SelectionIndicator 挂在不滚动的外层（如 DesktopSidebar 的 <aside>），
    // 而实际滚动发生在内部 overflow-y-auto 的 <nav> 上，必须监听这个内部容器，
    // 否则 active 项滚动后 indicator 位置不会更新。
    const findScrollContainers = (root: HTMLElement): HTMLElement[] => {
      const results: HTMLElement[] = [];
      const style = window.getComputedStyle(root);
      if (
        (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
        root.scrollHeight > root.clientHeight
      ) {
        results.push(root);
      }
      root.querySelectorAll<HTMLElement>('*').forEach((el) => {
        const s = window.getComputedStyle(el);
        if (
          (s.overflowY === 'auto' || s.overflowY === 'scroll') &&
          el.scrollHeight > el.clientHeight
        ) {
          results.push(el);
        }
      });
      return results;
    };
    const scrollContainers = findScrollContainers(container);
    const scrollHandler = () => update();
    scrollContainers.forEach((el) => el.addEventListener('scroll', scrollHandler, { passive: true }));

    const findActive = () => Array.from(
      container.querySelectorAll<HTMLElement>('[data-selection-key]'),
    ).find((element) => element.dataset.selectionKey === activeKey);

    const update = () => {
      if (disposed) return;
      const active = findActive();
      if (!active) {
        indicator.style.opacity = '0';
        previousPoseRef.current = null;
        previousKeyRef.current = activeKey;
        return;
      }

      const containerRect = container.getBoundingClientRect();
      const activeRect = active.getBoundingClientRect();
      const next = {
        x: activeRect.left - containerRect.left + container.scrollLeft,
        y: activeRect.top - containerRect.top + container.scrollTop,
        width: activeRect.width,
        height: activeRect.height,
      };
      if (next.width <= 0 || next.height <= 0) {
        indicator.style.opacity = '0';
        previousPoseRef.current = null;
        previousKeyRef.current = activeKey;
        return;
      }

      const previous = previousPoseRef.current;
      const selectionChanged = previousKeyRef.current !== activeKey;
      previousPoseRef.current = next;
      previousKeyRef.current = activeKey;

      indicator.style.width = `${next.width}px`;
      indicator.style.height = `${next.height}px`;
      indicator.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
      indicator.style.opacity = '1';

      if (selectionChanged && previous) {
        currentAnimation = playSelectionIndicator(
          indicator,
          previous,
          next,
          interfaceMotionEnabled,
        );
      }
    };

    update();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update);
    observer?.observe(container);
    const active = findActive();
    if (active) observer?.observe(active);

    return () => {
      disposed = true;
      scrollContainers.forEach((el) =>
        el.removeEventListener('scroll', scrollHandler),
      );
      observer?.disconnect();
      currentAnimation?.cancel();
    };
  }, [activeKey, containerRef, interfaceMotionEnabled, layoutKey]);

  return (
    <div
      ref={indicatorRef}
      aria-hidden="true"
      data-selection-indicator={variant}
      data-active-selection={activeKey}
      className={clsx('mp-selection-indicator', `mp-selection-indicator-${variant}`)}
      style={{ opacity: 0 }}
    />
  );
}
