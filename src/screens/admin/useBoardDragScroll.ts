/**
 * Scrolling the session screen while a court board tile is being dragged.
 *
 * Courts further down the list are off screen when a drag begins, so the list
 * has to move during the drag, in two ways: holding the tile near the top or
 * bottom edge scrolls by itself, and a second finger pans the list.
 *
 * The native scroll is switched off for the length of a drag and every move
 * goes through `moveBy`, so there is one position and nothing to fight it.
 * `scrollDelta` is how far the list has moved since the drag began: the tile
 * adds it to stay under the finger, and the drop adds it to the hit test,
 * because the tile rectangles were measured before anything scrolled.
 */
import { createRef, useEffect, useMemo, useState } from 'react';
import type {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  ScrollView,
  View,
} from 'react-native';
import { Gesture, type GestureType } from 'react-native-gesture-handler';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';

import { edgeScrollSpeed } from '@/features/matchmaking/boardLayout';

/** What the board needs from the screen's scroll view during a drag. */
export interface BoardDragScroll {
  scrollDelta: SharedValue<number>;
  scrollGestureRef: React.RefObject<GestureType | undefined>;
  begin: () => void;
  /** The dragging finger's window Y, which drives the edge scroll. */
  updateFinger: (y: number) => void;
  end: () => void;
}

/** Plain mutable state, because a scroll position must not cause a render. */
class DragScroller {
  readonly scrollRef = createRef<ScrollView>();
  readonly hostRef = createRef<View>();
  readonly gestureRef: { current: GestureType | undefined } = { current: undefined };

  private position = 0;
  private startPosition = 0;
  private viewportHeight = 0;
  private contentHeight = 0;
  private top = 0;
  private bottom = 0;
  private speed = 0;
  private isActive = false;
  private frame: number | null = null;
  private lastFrameAt: number | null = null;

  constructor(
    private readonly scrollDelta: SharedValue<number>,
    private readonly onDraggingChange: (isDragging: boolean) => void,
  ) {}

  readonly moveBy = (distance: number): void => {
    const limit = Math.max(0, this.contentHeight - this.viewportHeight);
    const next = Math.min(limit, Math.max(0, this.position + distance));
    if (next === this.position) return;

    this.position = next;
    this.scrollRef.current?.scrollTo({ y: next, animated: false });
    this.scrollDelta.value = next - this.startPosition;
  };

  readonly begin = (): void => {
    this.isActive = true;
    this.speed = 0;
    this.startPosition = this.position;
    this.scrollDelta.value = 0;
    this.hostRef.current?.measureInWindow((_x, y, _width, height) => {
      this.top = y;
      this.bottom = y + height;
    });
    this.onDraggingChange(true);
    this.stopLoop();
    this.frame = requestAnimationFrame(this.tick);
  };

  readonly updateFinger = (y: number): void => {
    this.speed = edgeScrollSpeed(y, this.top, this.bottom);
  };

  readonly end = (): void => {
    this.isActive = false;
    this.speed = 0;
    this.stopLoop();
    this.scrollDelta.value = 0;
    this.onDraggingChange(false);
  };

  readonly stopLoop = (): void => {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
    this.lastFrameAt = null;
  };

  readonly onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>): void => {
    if (!this.isActive) this.position = event.nativeEvent.contentOffset.y;
  };

  readonly onLayout = (event: LayoutChangeEvent): void => {
    this.viewportHeight = event.nativeEvent.layout.height;
  };

  readonly onContentSizeChange = (_width: number, height: number): void => {
    this.contentHeight = height;
  };

  private readonly tick = (time: number): void => {
    if (!this.isActive) return;
    const elapsedMs = this.lastFrameAt === null ? 0 : time - this.lastFrameAt;
    this.lastFrameAt = time;
    if (this.speed !== 0) this.moveBy((this.speed * elapsedMs) / 1000);
    this.frame = requestAnimationFrame(this.tick);
  };
}

export function useBoardDragScroll() {
  const scrollDelta = useSharedValue(0);
  const [isDragging, setIsDragging] = useState(false);
  const [scroller] = useState(() => new DragScroller(scrollDelta, setIsDragging));

  useEffect(() => scroller.stopLoop, [scroller]);

  // Only enabled during a drag, so it can never compete with a normal scroll.
  // The first finger is already down by then and belongs to the tile, which
  // leaves this gesture with the second finger alone.
  const secondFingerGesture = useMemo(
    () =>
      Gesture.Pan()
        .withRef(scroller.gestureRef)
        .enabled(isDragging)
        .minDistance(2)
        .onChange((event) => scroller.moveBy(-event.changeY))
        .runOnJS(true),
    [isDragging, scroller],
  );

  const controller = useMemo<BoardDragScroll>(
    () => ({
      scrollDelta,
      scrollGestureRef: scroller.gestureRef,
      begin: scroller.begin,
      updateFinger: scroller.updateFinger,
      end: scroller.end,
    }),
    [scrollDelta, scroller],
  );

  return {
    controller,
    secondFingerGesture,
    host: scroller.hostRef,
    list: scroller.scrollRef,
    scrollViewProps: {
      onScroll: scroller.onScroll,
      onLayout: scroller.onLayout,
      onContentSizeChange: scroller.onContentSizeChange,
      scrollEventThrottle: 16,
      scrollEnabled: !isDragging,
    },
  };
}
