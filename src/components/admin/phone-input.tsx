'use client';
import { useState } from 'react';
import { formatPhone, maskPhone } from '@/lib/format';

export function PhoneInput({ id, name, required, defaultValue }: { id: string; name: string; required?: boolean; defaultValue?: string | null }) {
  const [v, setV] = useState(defaultValue ? formatPhone(defaultValue) : '');
  return <input id={id} name={name} type="tel" inputMode="tel" required={required} className="field" value={v}
    onChange={(e) => setV(maskPhone(e.target.value))} placeholder="(11) 90000-0000" />;
}
