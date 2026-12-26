import { useEffect, useRef, type CSSProperties, type ReactElement } from 'react';
import { mount } from './mount.ts';
import type { MountOptions, OakViewer } from './types.ts';

export interface OakDiagramProps extends MountOptions {
  /** The diagram, as .oak text. */
  text: string;
  className?: string;
  style?: CSSProperties;
}

/** Shows .oak text. A new text redraws it in place; a new option starts it again. */
export function OakDiagram({ text, className, style, theme, background, page, lang, animated, controls, interactive }: OakDiagramProps): ReactElement {
  const place = useRef<HTMLDivElement>(null);
  const viewer = useRef<OakViewer>(undefined);
  const latest = useRef(text);

  useEffect(() => {
    latest.current = text;
    void viewer.current?.update(text);
  }, [text]);

  useEffect(() => {
    if (!place.current) return undefined;
    const made = mount(place.current, latest.current, { theme, background, page, lang, animated, controls, interactive });
    viewer.current = made;
    return () => {
      viewer.current = undefined;
      made.destroy();
    };
  }, [theme, background, page, lang, animated, controls, interactive]);

  return <div ref={place} className={className} style={style} />;
}
