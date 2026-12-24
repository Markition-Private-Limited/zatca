import { useEffect, useId, useRef, useState } from 'react';
import { IconChevronDown, IconCheck } from './icons.jsx';

// options: strings, or { value, label } objects
export default function Dropdown({ options, value, onChange, label, icon, placeholder }) {
  const items = options.map((o) => (typeof o === 'string' ? { value: o, label: o } : o));
  const selected = items.findIndex((o) => o.value === value);
  const id = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => !ref.current.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', onPointer);
    return () => document.removeEventListener('pointerdown', onPointer);
  }, [open]);

  const show = () => {
    setActive(Math.max(selected, 0));
    setOpen(true);
  };

  const choose = (option) => {
    onChange(option.value);
    setOpen(false);
  };

  const onKeyDown = (e) => {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        show();
      }
      return;
    }
    if (e.key === 'Escape' || e.key === 'Tab') return setOpen(false);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i + step + items.length) % items.length);
    }
    if (e.key === 'Enter' || e.key === ' ') {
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
        aria-activedescendant={open ? `${id}${active}` : undefined}
        onClick={() => (open ? setOpen(false) : show())}
        onKeyDown={onKeyDown}
      >
        {icon}
        <span>{items[selected]?.label ?? placeholder}</span>
        <IconChevronDown className="period-chevron" />
      </button>

      {open && (
        <ul className="period-list" id={`${id}list`} role="listbox">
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
