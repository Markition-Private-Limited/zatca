import { useEffect, useId, useRef, useState } from 'react';
import { useText } from '../context/LanguageContext.jsx';
import { IconChevronDown, IconCheck } from './icons.jsx';

// options: strings, or { value, label, short } objects. `short`, if given, is what the closed dropdown shows.
// onSearch(text): adds a search box on top of the list. The caller answers by giving new options, so a long list
//   can be searched on the server. onSearch('') is called again when the list closes.
// current: the chosen option, shown when a search has taken it out of `options`.
// onChange(value, option)
export default function Dropdown({ options, value, onChange, label, icon, placeholder, onSearch, current }) {
  const t = useText();
  const items = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const selected = items.findIndex((o) => o.value === value);
  const shown = items[selected] ?? (current?.value === value ? current : null);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [query, setQuery] = useState('');
  const ref = useRef(null);
  const triggerRef = useRef(null);
  const queryRef = useRef('');
  queryRef.current = query;

  const close = (refocus) => {
    setOpen(false);
    if (onSearch && queryRef.current) {
      setQuery('');
      onSearch('');
    }
    if (refocus) triggerRef.current?.focus();
  };

  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => !ref.current.contains(e.target) && close(false);
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const show = () => {
    setActive(Math.max(selected, 0));
    setOpen(true);
  };

  const choose = (option) => {
    onChange(option.value, option);
    close(true);
  };

  const onKeyDown = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      return close(true);
    }
    if (e.key === 'Tab') return close(false);
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && items.length) {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + items.length) % items.length);
    }
    // a space is a letter in the search box
    if (e.key === 'Enter' || (e.key === ' ' && e.target.tagName !== 'INPUT')) {
      e.preventDefault();
      if (items[active]) choose(items[active]);
    }
  };

  return (
    <div className="period" ref={ref}>
      <button
        type="button"
        role="combobox"
        className="period-trigger"
        aria-label={label}
        aria-haspopup="listbox"
        aria-controls={`${id}list`}
        aria-expanded={open}
        aria-activedescendant={open && items[active] ? `${id}${active}` : undefined}
        ref={triggerRef}
        onClick={() => (open ? close(false) : show())}
        onKeyDown={onKeyDown}
      >
        {icon}
        <span>{shown ? shown.short ?? shown.label : placeholder}</span>
        <IconChevronDown className="period-chevron" />
      </button>

      {open && (
        <ul className="period-list" id={`${id}list`} role="listbox">
          {onSearch && (
            <li className="period-search" role="presentation">
              <input
                type="search"
                autoFocus
                aria-label={t('Search', 'بحث')}
                placeholder={t('Search…', 'بحث…')}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                  onSearch(e.target.value);
                }}
                onKeyDown={onKeyDown}
              />
            </li>
          )}
          {items.length === 0 && <li className="period-empty" role="presentation">{t('No results', 'لا توجد نتائج')}</li>}
          {items.map((option, i) => (
            <li
              key={option.value}
              id={`${id}${i}`}
              role="option"
              aria-selected={option.value === value}
              className={i === active ? 'active' : ''}
              onPointerEnter={() => setActive(i)}
              onClick={() => choose(option)}
            >
              {option.label}
              {option.value === value && <IconCheck />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
