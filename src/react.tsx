import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { mount } from './mount.ts';
import type { MountOptions, OakViewer } from './types.ts';

export interface OakDiagramProps extends MountOptions {
  /** The diagram, as .oak text. */
  text: string;
  className?: string;
  style?: CSSProperties;
}

/** Shows .oak text. A new text or a new page redraws it in place; a new option starts it again. A new function takes the place of the one before. */
export function OakDiagram({ text, className, style, theme, background, page, lang, animated, controls, interactive, onTap, onScenario, onBody }: OakDiagramProps): ReactElement {
  const place = useRef<HTMLDivElement>(null);
  const viewer = useRef<OakViewer>(undefined);
  const latest = useRef({ text, page });
  const told = useRef<Pick<MountOptions, 'onTap' | 'onScenario' | 'onBody'>>({});

  useEffect(() => {
    told.current = { onTap, onScenario, onBody };
  }, [onTap, onScenario, onBody]);

  useEffect(() => {
    latest.current = { text, page };
    void viewer.current?.update(text);
    void viewer.current?.showPage(page);
  }, [text, page]);

  useEffect(() => {
    if (!place.current) return undefined;
    const made = mount(place.current, latest.current.text, {
      theme,
      background,
      page: latest.current.page,
      lang,
      animated,
      controls,
      interactive,
      onTap: (id) => told.current.onTap?.(id),
      onScenario: (result) => told.current.onScenario?.(result),
      onBody: (body) => told.current.onBody?.(body),
    });
    viewer.current = made;
    return () => {
      viewer.current = undefined;
      made.destroy();
    };
  }, [theme, background, lang, animated, controls, interactive]);

  return <div ref={place} className={className} style={style} />;
}
