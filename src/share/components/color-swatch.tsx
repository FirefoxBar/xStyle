import { ColorPicker } from '@douyinfe/semi-ui';
import { useRef, useState } from 'react';

export function normalizeColor(value: string) {
  if (/^#[\da-f]{3,4}$/i.test(value)) return value.replace(/[\da-f]/gi, '$&$&');
  if (/^#(?:[\da-f]{6}|[\da-f]{8})$/i.test(value)) return value;
  return '#000000';
}

function swatchTrigger(color: string, label?: string) {
  return (
    <button
      type="button"
      aria-label={label ?? color}
      className="color-swatch-trigger"
      style={{ backgroundColor: color }}
      onMouseDown={event => event.stopPropagation()}
    />
  );
}

export function ColorSwatch({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (hex: string) => void;
  label?: string;
}) {
  const color = normalizeColor(value);
  return (
    <ColorPicker
      usePopover
      alpha
      value={ColorPicker.colorStringToValue(color)}
      onChange={next => onChange(next.hex)}
      popoverProps={{ trigger: 'click', position: 'bottomLeft' }}
    >
      {swatchTrigger(color, label)}
    </ColorPicker>
  );
}

export function DeferredColorSwatch({
  value,
  onCommit,
  label,
}: {
  value: string;
  onCommit: (hex: string) => void;
  label?: string;
}) {
  const [color, setColor] = useState(() =>
    ColorPicker.colorStringToValue(normalizeColor(value)),
  );
  const latest = useRef(color);
  return (
    <ColorPicker
      usePopover
      alpha
      value={color}
      onChange={next => {
        latest.current = next;
        setColor(next);
      }}
      popoverProps={{
        trigger: 'click',
        position: 'bottomLeft',
        onVisibleChange: visible => {
          if (!visible) onCommit(latest.current.hex);
        },
      }}
    >
      {swatchTrigger(color.hex, label ?? value)}
    </ColorPicker>
  );
}
