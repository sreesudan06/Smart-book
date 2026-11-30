import React, { useEffect, useRef, useState } from 'react';
import { searchPlaces } from '../lib/geo';

/**
 * Text input with live place suggestions (OpenStreetMap / Photon).
 *
 * Props:
 *   id, placeholder
 *   value         – current text
 *   onTextChange  – (text) => void, called on typing
 *   onSelect      – ({ address, lat, lng }) => void, called when a suggestion is chosen
 *   near          – optional { lat, lng } to rank nearby places first
 */
export default function PlaceInput({ id, placeholder, value, onTextChange, onSelect, near }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [status, setStatus] = useState('idle'); // idle | loading | error | empty
  const typedRef = useRef(false); // only search for text the user typed
  const boxRef = useRef(null);

  // Debounced search; aborts the previous request when the text changes
  useEffect(() => {
    if (!typedRef.current) return;
    const q = (value || '').trim();
    if (q.length < 2) {
      setSuggestions([]);
      setStatus('idle');
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setStatus('loading');
      try {
        const results = await searchPlaces(q, { near, signal: ctrl.signal });
        setSuggestions(results);
        setActive(-1);
        setStatus(results.length ? 'idle' : 'empty');
        setOpen(true);
      } catch (e) {
        if (e.name !== 'AbortError') {
          setSuggestions([]);
          setStatus('error');
          setOpen(true);
        }
      }
    }, 250);
    return () => { clearTimeout(t); ctrl.abort(); };
    // `near` only affects ranking, don't re-search when GPS updates
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  // Close when clicking outside
  useEffect(() => {
    function onDown(e) {
      if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false);
    }
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  function choose(place) {
    typedRef.current = false;
    setOpen(false);
    setSuggestions([]);
    onSelect({ address: place.address, lat: place.lat, lng: place.lng });
  }

  function handleKeyDown(e) {
    if (!open || suggestions.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(i => (i + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(i => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault(); // don't submit the form
      choose(suggestions[active]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  }

  const listId = `${id}-suggestions`;
  const showList = open && (suggestions.length > 0 || status === 'empty' || status === 'error');

  return (
    <div className="place-input" ref={boxRef}>
      <input
        id={id}
        type="text"
        className="search-form__input"
        placeholder={placeholder}
        value={value}
        onChange={(e) => {
          typedRef.current = true;
          onTextChange(e.target.value);
        }}
        onFocus={() => suggestions.length && setOpen(true)}
        onKeyDown={handleKeyDown}
        autoComplete="off"
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
      />
      {status === 'loading' && <span className="place-input__spinner" aria-hidden="true" />}

      {showList && (
        <ul className="place-input__list" id={listId} role="listbox">
          {suggestions.map((s, i) => (
            <li
              key={s.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`place-input__item${i === active ? ' place-input__item--active' : ''}`}
              style={{ '--i': i }}
              onMouseDown={(e) => { e.preventDefault(); choose(s); }}
              onMouseEnter={() => setActive(i)}
            >
              <span className="place-input__title">{s.title}</span>
              {s.subtitle && <span className="place-input__subtitle">{s.subtitle}</span>}
            </li>
          ))}
          {status === 'empty' && <li className="place-input__empty">No places found</li>}
          {status === 'error' && (
            <li className="place-input__empty">Couldn&apos;t load suggestions. Check your connection.</li>
          )}
          <li className="place-input__credit">© OpenStreetMap contributors</li>
        </ul>
      )}
    </div>
  );
}
