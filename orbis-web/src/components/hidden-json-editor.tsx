"use client";

import React, { useState } from "react";
import { CodeEditor } from "@/components/code-editor";

export function HiddenJsonEditor({
  name,
  label,
  defaultValue,
  placeholder,
  heightClassName,
}: {
  name: string;
  label: string;
  defaultValue: string;
  placeholder?: string;
  heightClassName?: string;
}) {
  const [value, setValue] = useState(defaultValue);

  return (
    <div>
      <input type="hidden" name={name} value={value} />
      <CodeEditor
        label={label}
        value={value}
        onChange={setValue}
        placeholder={placeholder}
        className={heightClassName}
      />
    </div>
  );
}
