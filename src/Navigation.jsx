import React, { useLayoutEffect, useState, useRef } from 'react';
const pages = {
  analyzer: 'Analyzer',
  'batch-review': 'Batch review',
  'model-report': 'Model report',
  'case-study': 'Case study',
  'pair-test': 'Pair test',
  passages: 'Passages',
};
const ids = Object.keys(pages);
function current() {
  const hash = location.hash.slice(1);
  return ids.includes(hash) ? hash : ids[0];
}
export default function Navigation() {
  const [active, setActive] = useState(current);
  const previous = useRef(null);
  const slider = useRef(null);
  const transitions = useRef([]);
  useLayoutEffect(() => {
    const follow = () => setActive(current());
    window.addEventListener('hashchange', follow);
    return () => window.removeEventListener('hashchange', follow);
  }, []);
  useLayoutEffect(() => {
    const line = slider.current;
    const nav = line.parentElement;
    const tab = nav.querySelector('[aria-current]');
    function position() {
      line.style.width = tab.offsetWidth + 'px';
      line.style.transform =
        'translate3d(' + tab.offsetLeft + 'px,' + (tab.offsetTop + tab.offsetHeight - 3) + 'px,0)';
    }
    position();
    const observer = new ResizeObserver(position);
    observer.observe(nav);
    for (const button of nav.querySelectorAll('button')) observer.observe(button);
    const before = previous.current;
    previous.current = active;
    document.title = 'ToneLens | ' + pages[active];
    transitions.current.forEach((animation) => animation.cancel());
    transitions.current = [];
    for (const id of ids) document.getElementById(id).hidden = id !== active;
    if (before && before !== active) {
      window.scrollTo({ top: 0, behavior: 'instant' });
      const next = document.getElementById(active);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches && next.animate) {
        const direction = ids.indexOf(active) > ids.indexOf(before) ? 1 : -1;
        const options = { duration: 255, easing: 'cubic-bezier(.22,.75,.23,1)' };
        transitions.current.push(next.animate([{ opacity: 0.7 }, { opacity: 1 }], options));
        for (const element of next.querySelectorAll('.intro h1,.intro p,.intro .eyebrow')) {
          transitions.current.push(
            element.animate(
              [{ transform: 'translateX(' + direction * 14 + 'px)' }, { transform: 'translateX(0)' }],
              options,
            ),
          );
        }
      }
      if (document.activeElement === document.body) tab.focus({ preventScroll: true });
    }
    return () => observer.disconnect();
  }, [active]);
  function go(id) {
    if (location.hash !== '#' + id) history.pushState(null, '', '#' + id);
    setActive(id);
  }
  return (
    <>
      {ids.map((id, i) => (
        <button
          key={id}
          data-page={id}
          aria-controls={id}
          aria-current={id === active ? 'page' : undefined}
          className={id === active ? 'active' : ''}
          onClick={() => go(id)}
          onKeyDown={(e) => {
            const target = {
              ArrowLeft: (i + ids.length - 1) % ids.length,
              ArrowRight: (i + 1) % ids.length,
              Home: 0,
              End: ids.length - 1,
            }[e.key];
            if (typeof target === 'number') {
              e.preventDefault();
              e.currentTarget.parentElement.children[target].focus();
              go(ids[target]);
            }
          }}
        >
          {pages[id]}
        </button>
      ))}
      <span ref={slider} aria-hidden="true" className="nav-line" />
    </>
  );
}
