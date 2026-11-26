"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import * as Select from "@radix-ui/react-select";
import { IconCheck, IconChevronDown, IconChevronUp } from "@tabler/icons-react";

function SelectMenu({ children }: { children: ReactNode }) {
  return <Select.Portal>
    <Select.Content data-slot="select-content" position="popper" sideOffset={5} collisionPadding={8}>
      <Select.ScrollUpButton data-slot="select-scroll"><IconChevronUp size={16} aria-hidden="true" /></Select.ScrollUpButton>
      <Select.Viewport data-slot="select-viewport">{children}</Select.Viewport>
      <Select.ScrollDownButton data-slot="select-scroll"><IconChevronDown size={16} aria-hidden="true" /></Select.ScrollDownButton>
    </Select.Content>
  </Select.Portal>;
}

// Adapted from shadcn/ui's Radix Select. See LICENSE.shadcn.md.
export function SelectField({ label, placeholder = "Pilih opsi", onValueChange, children, ...props }: Select.SelectProps & { label: string; placeholder?: string }) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [invalid, setInvalid] = useState(false);
  return <div className="crm-field" onInvalid={(event) => {
    event.preventDefault();
    setInvalid(true);
    trigger.current?.focus();
  }}>
    <label htmlFor={id}>{label}</label>
    <Select.Root {...props} onValueChange={(value) => { setInvalid(false); onValueChange?.(value); }}>
      <Select.Trigger ref={trigger} id={id} data-slot="select-trigger" aria-invalid={invalid || undefined} aria-describedby={invalid ? `${id}-error` : undefined}>
        <Select.Value placeholder={placeholder} />
        <Select.Icon asChild><IconChevronDown size={16} aria-hidden="true" /></Select.Icon>
      </Select.Trigger>
      <SelectMenu>{children}</SelectMenu>
    </Select.Root>
    {invalid && <small id={`${id}-error`} className="select-error" role="alert">{placeholder} untuk melanjutkan.</small>}
  </div>;
}

export function InlineSelect({ label, children, ...props }: Select.SelectProps & { label: string }) {
  return <Select.Root {...props}>
    <Select.Trigger data-slot="select-trigger" aria-label={label}>
      <Select.Value />
      <Select.Icon asChild><IconChevronDown size={14} aria-hidden="true" /></Select.Icon>
    </Select.Trigger>
    <SelectMenu>{children}</SelectMenu>
  </Select.Root>;
}

export function SelectGroup({ label, children }: { label: string; children: ReactNode }) {
  return <Select.Group><Select.Label data-slot="select-label">{label}</Select.Label>{children}</Select.Group>;
}

export function SelectOption({ value, tone, children }: { value: string; tone?: string; children: ReactNode }) {
  return <Select.Item data-slot="select-item" value={value}>
    <Select.ItemText>{tone !== undefined ? <span className="select-item-tone" data-tone={tone}><span className="status-dot" aria-hidden="true" />{children}</span> : children}</Select.ItemText>
    <Select.ItemIndicator><IconCheck size={15} aria-hidden="true" /></Select.ItemIndicator>
  </Select.Item>;
}
